import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import {
  routineTriggers,
  routineWorkflowTargets,
  routines,
  workflowRuns,
  workflows,
  type Db,
} from "@paperclipai/db";
import type { z } from "zod";
import {
  WORKFLOW_RUN_ACTIVE_STATUSES,
  WORKFLOW_TRIGGER_KINDS,
  type WorkflowTriggerKind,
  type createWorkflowSchema,
  type updateWorkflowSchema,
} from "@paperclipai/shared";
import { conflict, notFound } from "../errors.js";
import { casesDisabledError } from "./cases-disabled.js";
import { instanceSettingsService } from "./instance-settings.js";
import { authorizeCaseCreation } from "./case-mutation-authorization.js";
import type { AuthorizationActor } from "./authorization.js";
import { persistActivity, publishActivity } from "./activity-log.js";

export async function requireCasesEnabled(db: Db) {
  if (!(await instanceSettingsService(db).getExperimental()).enableCases) throw casesDisabledError();
}

export async function getWorkflow(db: Db, companyId: string, id: string) {
  const [row] = await db.select().from(workflows).where(and(eq(workflows.companyId, companyId), eq(workflows.id, id)));
  if (!row) throw notFound("Workflow not found");
  return row;
}

export async function getWorkflowMetadata(db: Db, companyId: string, id: string) {
  const [row] = await db.select({ id: workflows.id, name: workflows.name }).from(workflows)
    .where(and(eq(workflows.companyId, companyId), eq(workflows.id, id)));
  if (!row) throw notFound("Workflow not found");
  return row;
}

export function workflowService(db: Db) {
  return {
    async list(companyId: string, options: { limit: number; offset: number }) {
      const rows = await db
        .select({
          id: workflows.id,
          companyId: workflows.companyId,
          name: workflows.name,
          status: workflows.status,
          latestVersionId: workflows.latestVersionId,
          latestVersionNumber: workflows.latestVersionNumber,
          createdAt: workflows.createdAt,
          updatedAt: workflows.updatedAt,
        })
        .from(workflows)
        .where(eq(workflows.companyId, companyId))
        .orderBy(asc(workflows.name), asc(workflows.id))
        .limit(options.limit)
        .offset(options.offset);

      if (rows.length === 0) return [];
      const workflowIds = rows.map((row) => row.id);

      const [runCounts, triggerRows] = await Promise.all([
        db
          .select({
            workflowId: workflowRuns.workflowId,
            activeRunCount: sql<number>`count(*)::int`,
          })
          .from(workflowRuns)
          .where(
            and(
              eq(workflowRuns.companyId, companyId),
              inArray(workflowRuns.workflowId, workflowIds),
              inArray(workflowRuns.status, [...WORKFLOW_RUN_ACTIVE_STATUSES]),
            ),
          )
          .groupBy(workflowRuns.workflowId),
        db
          .select({
            workflowId: routineWorkflowTargets.workflowId,
            kind: routineTriggers.kind,
          })
          .from(routineWorkflowTargets)
          .innerJoin(routines, eq(routines.id, routineWorkflowTargets.routineId))
          .innerJoin(routineTriggers, eq(routineTriggers.routineId, routines.id))
          .where(
            and(
              eq(routineWorkflowTargets.companyId, companyId),
              inArray(routineWorkflowTargets.workflowId, workflowIds),
              eq(routines.status, "active"),
              eq(routineTriggers.enabled, true),
              eq(routineTriggers.archived, false),
            ),
          ),
      ]);

      const activeCountByWorkflow = new Map<string, number>(
        runCounts.map((entry) => [entry.workflowId, Number(entry.activeRunCount)]),
      );
      const validKinds = new Set<string>(WORKFLOW_TRIGGER_KINDS);
      const triggersByWorkflow = new Map<string, Set<WorkflowTriggerKind>>();
      for (const entry of triggerRows) {
        if (!validKinds.has(entry.kind)) continue;
        let set = triggersByWorkflow.get(entry.workflowId);
        if (!set) {
          set = new Set<WorkflowTriggerKind>();
          triggersByWorkflow.set(entry.workflowId, set);
        }
        set.add(entry.kind as WorkflowTriggerKind);
      }

      return rows.map((row) => ({
        ...row,
        activeRunCount: activeCountByWorkflow.get(row.id) ?? 0,
        triggerKinds: WORKFLOW_TRIGGER_KINDS.filter((kind) => triggersByWorkflow.get(row.id)?.has(kind)),
      }));
    },
    async read(companyId: string, id: string, expectedSnapshot?: string) {
      const workflow = await getWorkflow(db, companyId, id);
      const snapshot = createHash("sha256").update(JSON.stringify(workflow)).digest("hex");
      if (expectedSnapshot && expectedSnapshot !== snapshot) throw conflict("Workflow changed; restart read_workflow at offset zero without snapshot");
      return { workflow, snapshot };
    },
    async write(companyId: string, actor: AuthorizationActor, input: z.infer<typeof createWorkflowSchema> | z.infer<typeof updateWorkflowSchema>, id?: string) {
      const result = await db.transaction(async transaction => {
        const tx = transaction as unknown as Db;
        await requireCasesEnabled(tx);
        await authorizeCaseCreation(tx, actor, { companyId });
        if (id) await getWorkflow(tx, companyId, id);
        const who = actor.type === "agent" ? { actorType: "agent" as const, actorId: actor.agentId!, agentId: actor.agentId! }
          : { actorType: "user" as const, actorId: actor.userId ?? "board" };
        const [row] = id
          ? await tx.update(workflows).set({ ...input, updatedAt: new Date() })
            .where(and(eq(workflows.id, id), eq(workflows.companyId, companyId))).returning()
          : await tx.insert(workflows).values({ companyId, ...input as z.infer<typeof createWorkflowSchema>,
            createdByAgentId: actor.type === "agent" ? actor.agentId : null,
            createdByUserId: actor.type === "board" ? actor.userId : null }).returning();
        if (!row) throw notFound("Workflow not found");
        const { publication } = await persistActivity(tx, { companyId, ...who, runId: actor.runId ?? null,
          action: id ? "workflow.updated" : "workflow.created", entityType: "workflow", entityId: row.id,
          details: { name: row.name, promptChanged: input.prompt !== undefined } });
        return { row, publication };
      });
      publishActivity(result.publication);
      return result.row;
    },
  };
}
