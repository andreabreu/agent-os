import { Router, type Request } from "express";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { workflows, type Db } from "@paperclipai/db";
import { deleteWorkflowDraftSchema } from "@paperclipai/shared";
import { badRequest, notFound } from "../errors.js";
import { assertCompanyAccess, hasCompanyAccess } from "./authz.js";
import { requireWorkflowVersionsEnabled } from "../services/workflow-versions.js";
import { workflowDraftService } from "../services/workflow-drafts.js";

const putDraftEnvelopeSchema = z
  .object({
    spec: z.unknown(),
    layout: z.unknown(),
    expectedRevision: z.number().int().min(0),
    baseVersionId: z.string().guid().nullable().optional(),
  })
  .strict();

export function workflowDraftRoutes(db: Db) {
  const router = Router();
  const service = workflowDraftService(db);

  async function workflowCompany(req: Request) {
    await requireWorkflowVersionsEnabled(db);
    const workflowId = z.string().guid().parse(req.params.id);
    const [row] = await db
      .select({ companyId: workflows.companyId })
      .from(workflows)
      .where(eq(workflows.id, workflowId));
    if (!row || !hasCompanyAccess(req, row.companyId)) throw notFound("Workflow not found");
    assertCompanyAccess(req, row.companyId);
    return { workflowId, companyId: row.companyId };
  }

  router.get("/workflows/:id/draft", async (req, res) => {
    const { workflowId, companyId } = await workflowCompany(req);
    const draft = await service.get(companyId, workflowId);
    res.json({ draft });
  });

  router.put("/workflows/:id/draft", async (req, res) => {
    const { workflowId, companyId } = await workflowCompany(req);
    const parsed = putDraftEnvelopeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw badRequest("Invalid workflow draft payload", { issues: parsed.error.issues });
    }
    const draft = await service.save(companyId, workflowId, req.actor, parsed.data);
    res.json(draft);
  });

  router.delete("/workflows/:id/draft", async (req, res) => {
    const { workflowId, companyId } = await workflowCompany(req);
    const body = req.body && typeof req.body === "object" && Object.keys(req.body).length > 0
      ? deleteWorkflowDraftSchema.parse(req.body)
      : {};
    await service.discard(companyId, workflowId, req.actor, body);
    res.status(204).end();
  });

  return router;
}
