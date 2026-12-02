import express from "express";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  activityLog,
  agentWakeupRequests,
  agents,
  caseAccessSources,
  caseEvents,
  caseHandoffs,
  caseIssueLinks,
  cases,
  companies,
  createDb,
  issues,
  workflowDrafts,
  workflowRunEvents,
  workflowRunSteps,
  workflowRuns,
  workflowVersions,
  workflows,
} from "@paperclipai/db";
import {
  WORKFLOW_ARCHIVED_CODE,
  WORKFLOW_DRAFT_CONFLICT_CODE,
} from "@paperclipai/shared";
import { startEmbeddedPostgresTestDatabase } from "./helpers/embedded-postgres.js";
import { errorHandler } from "../middleware/error-handler.js";
import { workflowRoutes } from "../routes/workflows.js";
import { workflowVersionRoutes } from "../routes/workflow-versions.js";
import { workflowDraftRoutes } from "../routes/workflow-drafts.js";
import { workflowRunRoutes } from "../routes/workflow-runs.js";
import { instanceSettingsService } from "../services/instance-settings.js";

const board = { type: "board" as const, source: "local_implicit" as const };

describe("workflow UI API additions (PR 3a)", () => {
  let temporary: Awaited<ReturnType<typeof startEmbeddedPostgresTestDatabase>>;
  let db: ReturnType<typeof createDb>;

  beforeAll(async () => {
    temporary = await startEmbeddedPostgresTestDatabase("workflow-ui-api-");
    db = createDb(temporary.connectionString);
  });

  afterAll(async () => {
    await temporary?.cleanup();
  });

  afterEach(async () => {
    await db.delete(activityLog);
    await db.delete(workflowRunEvents);
    await db.delete(workflowRunSteps);
    await db.delete(workflowRuns);
    await db.delete(workflowDrafts);
    await db.delete(caseHandoffs);
    await db.delete(caseEvents);
    await db.delete(caseAccessSources);
    await db.delete(caseIssueLinks);
    await db.delete(cases);
    await db.delete(agentWakeupRequests);
    await db.delete(issues);
    await db.delete(workflowVersions);
    await db.delete(workflows);
    await db.delete(agents);
    await db.delete(companies);
  });

  function createApp() {
    const app = express();
    app.use(express.json({ limit: "2mb" }));
    app.use((req, _res, next) => {
      req.actor = board;
      next();
    });
    app.use("/api", workflowRoutes(db));
    app.use("/api", workflowVersionRoutes(db));
    app.use("/api", workflowDraftRoutes(db));
    app.use("/api", workflowRunRoutes(db));
    app.use(errorHandler);
    return app;
  }

  async function seedCompanyAndAgent() {
    await instanceSettingsService(db).updateExperimental({
      enableCases: true,
      enableWorkflowVersions: true,
    });
    const [company] = await db
      .insert(companies)
      .values({ name: "Workflow UI Co", issuePrefix: "WUI" })
      .returning();
    const [agent] = await db
      .insert(agents)
      .values({
        companyId: company!.id,
        name: "Researcher",
        role: "researcher",
        adapterType: "process",
      })
      .returning();
    return { company: company!, agent: agent! };
  }

  function validSpec(agentId: string) {
    return {
      specVersion: 1,
      start: "research",
      steps: [
        {
          key: "research",
          name: "Pesquisa",
          type: "agent_task",
          owner: { kind: "agent", ref: agentId },
          outcomes: [{ key: "done", to: "end" }],
        },
      ],
    };
  }

  it("handles draft lifecycle, optimistic concurrency, size/layout limits, and archived lock", async () => {
    const { company, agent } = await seedCompanyAndAgent();
    const app = createApp();

    const created = await request(app)
      .post(`/api/companies/${company.id}/workflows`)
      .send({ name: "Publicação", prompt: "Prompt inicial" })
      .expect(201);
    const workflowId = created.body.id as string;

    const empty = await request(app).get(`/api/workflows/${workflowId}/draft`).expect(200);
    expect(empty.body).toEqual({ draft: null });

    const layout = {
      layoutVersion: 1,
      nodes: {
        trigger: { x: 0, y: 0 },
        research: { x: 240, y: 0 },
        end: { x: 480, y: 0 },
      },
    };

    const saved1 = await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: { incomplete: true }, layout, expectedRevision: 0 })
      .expect(200);
    expect(saved1.body.revision).toBe(1);

    const conflictRes = await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: { other: true }, layout, expectedRevision: 0 })
      .expect(409);
    expect(conflictRes.body.details.code).toBe(WORKFLOW_DRAFT_CONFLICT_CODE);
    expect(conflictRes.body.details.currentRevision).toBe(1);

    await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({
        spec: { huge: "x".repeat(260 * 1024) },
        layout,
        expectedRevision: 1,
      })
      .expect(413);

    await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({
        spec: validSpec(agent.id),
        layout: { layoutVersion: 1, nodes: { trigger: { x: 999_999, y: 0 } } },
        expectedRevision: 1,
      })
      .expect(422);

    await request(app)
      .delete(`/api/workflows/${workflowId}/draft`)
      .send({ expectedRevision: 99 })
      .expect(409);

    await request(app)
      .delete(`/api/workflows/${workflowId}/draft`)
      .send({ expectedRevision: 1 })
      .expect(204);

    const afterDelete = await request(app).get(`/api/workflows/${workflowId}/draft`).expect(200);
    expect(afterDelete.body.draft).toBeNull();

    await request(app).post(`/api/workflows/${workflowId}/archive`).expect(200);
    const archivedSave = await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: validSpec(agent.id), layout, expectedRevision: 0 })
      .expect(409);
    expect(archivedSave.body.details.code).toBe(WORKFLOW_ARCHIVED_CODE);

    const logs = await db
      .select({ action: activityLog.action })
      .from(activityLog)
      .where(eq(activityLog.entityId, workflowId));
    expect(logs.map((row) => row.action)).toEqual(
      expect.arrayContaining(["workflow.draft_saved", "workflow.draft_discarded"]),
    );
  });

  it("publishes with pruned layout, clears matching draft or flags draftKept, and supports newCase run start + enriched lists", async () => {
    const { company, agent } = await seedCompanyAndAgent();
    const app = createApp();

    const created = await request(app)
      .post(`/api/companies/${company.id}/workflows`)
      .send({ name: "Fluxo Editorial", prompt: "Manual do fluxo" })
      .expect(201);
    const workflowId = created.body.id as string;

    const layoutWithOrphan = {
      layoutVersion: 1,
      nodes: {
        trigger: { x: 0, y: 0 },
        research: { x: 240, y: 20 },
        removed_step: { x: 360, y: 20 },
        end: { x: 520, y: 0 },
      },
    };

    await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: validSpec(agent.id), layout: layoutWithOrphan, expectedRevision: 0 })
      .expect(200);

    const v1 = await request(app)
      .post(`/api/workflows/${workflowId}/versions`)
      .send({ spec: validSpec(agent.id), layout: layoutWithOrphan, fromDraftRevision: 1 })
      .expect(201);
    expect(v1.body.version).toBe(1);
    expect(v1.body.draftKept).toBeUndefined();

    const draftAfterV1 = await request(app).get(`/api/workflows/${workflowId}/draft`).expect(200);
    expect(draftAfterV1.body.draft).toBeNull();

    const v1Read = await request(app).get(`/api/workflows/${workflowId}/versions/1`).expect(200);
    expect(Object.keys(v1Read.body.layout.nodes).sort()).toEqual(["end", "research", "trigger"]);

    await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: validSpec(agent.id), layout: layoutWithOrphan, expectedRevision: 0 })
      .expect(200);
    await request(app)
      .put(`/api/workflows/${workflowId}/draft`)
      .send({ spec: validSpec(agent.id), layout: layoutWithOrphan, expectedRevision: 1 })
      .expect(200);

    const v2 = await request(app)
      .post(`/api/workflows/${workflowId}/versions`)
      .send({ spec: validSpec(agent.id), fromDraftRevision: 1 })
      .expect(201);
    expect(v2.body.version).toBe(2);
    expect(v2.body.draftKept).toBe(true);

    const draftAfterV2 = await request(app).get(`/api/workflows/${workflowId}/draft`).expect(200);
    expect(draftAfterV2.body.draft.revision).toBe(2);

    const run = await request(app)
      .post(`/api/companies/${company.id}/workflow-runs`)
      .send({ workflowId, newCase: { title: "Artigo de lançamento" } })
      .expect(201);
    expect(run.body.version).toBe(2);
    expect(run.body.versionSpec.start).toBe("research");
    expect(run.body.versionLayout).toBeNull();
    expect(run.body.caseId).toBeTruthy();

    const wfList = await request(app)
      .get(`/api/companies/${company.id}/workflows`)
      .expect(200);
    expect(wfList.body).toHaveLength(1);
    expect(wfList.body[0].activeRunCount).toBe(1);
    expect(wfList.body[0].latestVersionNumber).toBe(2);
    expect(wfList.body[0].triggerKinds).toEqual([]);

    const runList = await request(app)
      .get(`/api/companies/${company.id}/workflow-runs`)
      .query({ workflowId, status: "running" })
      .expect(200);
    expect(runList.body).toHaveLength(1);
    expect(runList.body[0].caseTitle).toBe("Artigo de lançamento");
    expect(runList.body[0].currentStepName).toBe("Pesquisa");
    expect(runList.body[0].statusSince).toBeTruthy();
  });
});
