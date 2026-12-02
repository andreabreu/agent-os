import { z } from "zod";
import { caseWorkflowDocumentTextSchema } from "./case-handoffs.js";
import { ROUTINE_TRIGGER_SIGNING_MODES, type RoutineTriggerSigningMode } from "./constants.js";
import { workflowLayoutSchema, type WorkflowLayout } from "./workflow-layout.js";
import { workflowSpecSchema } from "./workflow-spec.js";

export const WORKFLOW_TRIGGER_KINDS = ["schedule", "webhook", "api"] as const;
export type WorkflowTriggerKind = (typeof WORKFLOW_TRIGGER_KINDS)[number];
export const WORKFLOW_TRIGGERS_STATES = ["none", "active", "suspended"] as const;
export type WorkflowTriggersState = (typeof WORKFLOW_TRIGGERS_STATES)[number];
export const WORKFLOW_DRAFT_MAX_SPEC_BYTES = 256 * 1024;
export const WORKFLOW_DRAFT_CONFLICT_CODE = "workflow_draft_conflict";
export const WORKFLOW_ARCHIVED_CODE = "workflow_archived";

export const createWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(200),
  prompt: caseWorkflowDocumentTextSchema,
}).strict();
export const updateWorkflowSchema = createWorkflowSchema.partial().refine(
  value => value.name !== undefined || value.prompt !== undefined, "Provide name or prompt",
);
export const listWorkflowsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
}).strict();
export const readWorkflowQuerySchema = z.object({
  snapshot: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict();
export const publishWorkflowVersionSchema = z.object({
  spec: workflowSpecSchema,
  layout: workflowLayoutSchema.optional(),
  fromDraftRevision: z.number().int().positive().optional(),
}).strict();
export const putWorkflowDraftSchema = z.object({
  spec: z.unknown(),
  layout: workflowLayoutSchema,
  expectedRevision: z.number().int().min(0),
  baseVersionId: z.string().guid().nullable().optional(),
}).strict();
export const deleteWorkflowDraftSchema = z.object({
  expectedRevision: z.number().int().positive().optional(),
}).strict();
export const putWorkflowTriggersSchema = z.object({
  schedule: z.object({
    enabled: z.boolean(),
    cronExpression: z.string().trim().min(1).max(200).optional(),
    timezone: z.string().trim().min(1).max(100).optional(),
  }).strict().optional(),
  webhook: z.object({
    enabled: z.boolean(),
    signingMode: z.enum(ROUTINE_TRIGGER_SIGNING_MODES).optional(),
    replayWindowSec: z.number().int().min(30).max(86_400).optional(),
  }).strict().optional(),
  api: z.object({
    enabled: z.boolean(),
  }).strict().optional(),
}).strict();
export const listWorkflowVersionsSchema = listWorkflowsSchema;
export const readWorkflowVersionQuerySchema = readWorkflowQuerySchema;
export const simulateWorkflowSchema = z.object({
  spec: z.unknown().optional(),
  versionNumber: z.number().int().positive().optional(),
  script: z.record(z.string(), z.array(z.string().trim().min(1).max(64)).min(1).max(100)),
}).strict();
export const setRoutineWorkflowTargetSchema = z.object({
  workflowId: z.string().guid(),
}).strict();
export const workflowVersionParamsSchema = z.object({
  id: z.string().guid(),
  version: z.coerce.number().int().positive(),
}).strict();

export interface WorkflowDraft {
  workflowId: string;
  spec: unknown;
  layout: WorkflowLayout;
  baseVersionId: string | null;
  revision: number;
  updatedByUserId: string | null;
  updatedByAgentId: string | null;
  updatedAt: string;
}

export interface WorkflowTriggersResponse {
  routineId: string | null;
  state: WorkflowTriggersState;
  suspendedReason?: string;
  schedule: {
    enabled: boolean;
    cronExpression: string | null;
    timezone: string | null;
    triggerId: string;
  } | null;
  webhook: {
    enabled: boolean;
    publicUrl: string | null;
    signingMode: RoutineTriggerSigningMode | null;
    triggerId: string;
  } | null;
  api: {
    enabled: boolean;
    endpoint: string | null;
    triggerId: string;
  } | null;
}

export type PutWorkflowDraft = z.infer<typeof putWorkflowDraftSchema>;
export type DeleteWorkflowDraft = z.infer<typeof deleteWorkflowDraftSchema>;
export type PutWorkflowTriggers = z.infer<typeof putWorkflowTriggersSchema>;
