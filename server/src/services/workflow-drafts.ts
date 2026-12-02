import { and, eq } from "drizzle-orm";
import { workflowDrafts, workflowVersions, workflows, type Db } from "@paperclipai/db";
import {
  WORKFLOW_ARCHIVED_CODE,
  WORKFLOW_DRAFT_CONFLICT_CODE,
  WORKFLOW_DRAFT_MAX_SPEC_BYTES,
  workflowLayoutSchema,
  type WorkflowDraft,
  type WorkflowLayout,
} from "@paperclipai/shared";
import { conflict, notFound, payloadTooLarge, unprocessable } from "../errors.js";
import { authorizeCaseCreation } from "./case-mutation-authorization.js";
import type { AuthorizationActor } from "./authorization.js";
import { persistActivity, publishActivity, type ActivityPublication } from "./activity-log.js";
import { requireWorkflowVersionsEnabled } from "./workflow-versions.js";

function activityActor(actor: AuthorizationActor) {
  return actor.type === "agent"
    ? { actorType: "agent" as const, actorId: actor.agentId!, agentId: actor.agentId! }
    : { actorType: "user" as const, actorId: actor.userId ?? "board" };
}

function serializeDraft(row: typeof workflowDrafts.$inferSelect): WorkflowDraft {
  return {
    workflowId: row.workflowId,
    spec: row.spec,
    layout: row.layout as WorkflowLayout,
    baseVersionId: row.baseVersionId,
    revision: row.revision,
    updatedByUserId: row.updatedByUserId,
    updatedByAgentId: row.updatedByAgentId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function lockWorkflow(tx: Db, companyId: string, workflowId: string) {
  const [row] = await tx
    .select()
    .from(workflows)
    .where(and(eq(workflows.companyId, companyId), eq(workflows.id, workflowId)))
    .for("update");
  if (!row) throw notFound("Workflow not found");
  return row;
}

export function workflowDraftService(db: Db) {
  async function mutate<T>(work: (tx: Db, publications: ActivityPublication[]) => Promise<T>) {
    const publications: ActivityPublication[] = [];
    const result = await db.transaction(async (transaction) => work(transaction as unknown as Db, publications));
    publications.forEach(publishActivity);
    return result;
  }

  return {
    async get(companyId: string, workflowId: string): Promise<WorkflowDraft | null> {
      await requireWorkflowVersionsEnabled(db);
      const [row] = await db
        .select()
        .from(workflowDrafts)
        .where(and(eq(workflowDrafts.companyId, companyId), eq(workflowDrafts.workflowId, workflowId)));
      return row ? serializeDraft(row) : null;
    },

    async save(
      companyId: string,
      workflowId: string,
      actor: AuthorizationActor,
      input: {
        spec: unknown;
        layout: unknown;
        expectedRevision: number;
        baseVersionId?: string | null;
      },
    ): Promise<WorkflowDraft> {
      const serializedSpec = JSON.stringify(input.spec ?? null) ?? "null";
      if (Buffer.byteLength(serializedSpec, "utf8") > WORKFLOW_DRAFT_MAX_SPEC_BYTES) {
        throw payloadTooLarge("Workflow draft spec exceeds 256 KB limit");
      }
      const parsedLayout = workflowLayoutSchema.safeParse(input.layout);
      if (!parsedLayout.success) {
        throw unprocessable("Invalid workflow layout", { issues: parsedLayout.error.issues });
      }
      const layout = parsedLayout.data;

      return mutate(async (tx, publications) => {
        await requireWorkflowVersionsEnabled(tx);
        await authorizeCaseCreation(tx, actor, { companyId });
        const workflow = await lockWorkflow(tx, companyId, workflowId);
        if (workflow.status === "archived") {
          throw conflict("Workflow is archived; its draft cannot be modified", {
            code: WORKFLOW_ARCHIVED_CODE,
          });
        }

        if (input.baseVersionId) {
          const [baseVersion] = await tx
            .select({ id: workflowVersions.id })
            .from(workflowVersions)
            .where(
              and(
                eq(workflowVersions.id, input.baseVersionId),
                eq(workflowVersions.companyId, companyId),
                eq(workflowVersions.workflowId, workflowId),
              ),
            );
          if (!baseVersion) {
            throw notFound("Base workflow version not found");
          }
        }

        const [existing] = await tx
          .select()
          .from(workflowDrafts)
          .where(and(eq(workflowDrafts.companyId, companyId), eq(workflowDrafts.workflowId, workflowId)));

        const currentRevision = existing ? existing.revision : 0;
        if (input.expectedRevision !== currentRevision) {
          throw conflict("Workflow draft changed since it was last read", {
            code: WORKFLOW_DRAFT_CONFLICT_CODE,
            currentRevision,
          });
        }

        const now = new Date();
        const updatedByUserId = actor.type === "board" ? actor.userId ?? null : null;
        const updatedByAgentId = actor.type === "agent" ? actor.agentId ?? null : null;

        const [saved] = existing
          ? await tx
              .update(workflowDrafts)
              .set({
                spec: input.spec ?? {},
                layout,
                baseVersionId:
                  input.baseVersionId !== undefined ? input.baseVersionId : existing.baseVersionId,
                revision: existing.revision + 1,
                updatedByUserId,
                updatedByAgentId,
                updatedAt: now,
              })
              .where(eq(workflowDrafts.id, existing.id))
              .returning()
          : await tx
              .insert(workflowDrafts)
              .values({
                companyId,
                workflowId,
                spec: input.spec ?? {},
                layout,
                baseVersionId: input.baseVersionId ?? null,
                revision: 1,
                updatedByUserId,
                updatedByAgentId,
                createdAt: now,
                updatedAt: now,
              })
              .returning();

        publications.push(
          (
            await persistActivity(tx, {
              companyId,
              ...activityActor(actor),
              runId: actor.runId ?? null,
              action: "workflow.draft_saved",
              entityType: "workflow",
              entityId: workflowId,
              details: { revision: saved!.revision, baseVersionId: saved!.baseVersionId },
            })
          ).publication,
        );

        return serializeDraft(saved!);
      });
    },

    async discard(
      companyId: string,
      workflowId: string,
      actor: AuthorizationActor,
      input: { expectedRevision?: number } = {},
    ): Promise<void> {
      await mutate(async (tx, publications) => {
        await requireWorkflowVersionsEnabled(tx);
        await authorizeCaseCreation(tx, actor, { companyId });
        await lockWorkflow(tx, companyId, workflowId);

        const [existing] = await tx
          .select()
          .from(workflowDrafts)
          .where(and(eq(workflowDrafts.companyId, companyId), eq(workflowDrafts.workflowId, workflowId)));
        if (!existing) return;

        if (input.expectedRevision !== undefined && input.expectedRevision !== existing.revision) {
          throw conflict("Workflow draft changed since it was last read", {
            code: WORKFLOW_DRAFT_CONFLICT_CODE,
            currentRevision: existing.revision,
          });
        }

        await tx.delete(workflowDrafts).where(eq(workflowDrafts.id, existing.id));
        publications.push(
          (
            await persistActivity(tx, {
              companyId,
              ...activityActor(actor),
              runId: actor.runId ?? null,
              action: "workflow.draft_discarded",
              entityType: "workflow",
              entityId: workflowId,
              details: { revision: existing.revision },
            })
          ).publication,
        );
      });
    },
  };
}
