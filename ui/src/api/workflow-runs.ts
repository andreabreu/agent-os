import type {
  WorkflowLayout,
  WorkflowRunEventKind,
  WorkflowRunOrigin,
  WorkflowRunStatus,
  WorkflowRunStepStatus,
  WorkflowSpec,
} from "@paperclipai/shared";
import { api } from "./client";

export interface WorkflowRunStepRecord {
  id: string;
  runId: string;
  companyId: string;
  stepKey: string;
  attempt: number;
  status: WorkflowRunStepStatus;
  assigneeAgentId: string | null;
  assigneeUserId: string | null;
  handoffId: string | null;
  decisionId: string | null;
  interactionId: string | null;
  outcome: string | null;
  summary: string | null;
  outputRevisionIds: Record<string, string> | null;
  openedAt: string;
  completedAt: string | null;
}

export interface WorkflowRunEventRecord {
  id: string;
  runId: string;
  companyId: string;
  eventKey: string;
  kind: WorkflowRunEventKind;
  actorType: string | null;
  actorId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface WorkflowRunListItem {
  id: string;
  companyId: string;
  workflowId: string;
  workflowName: string | null;
  versionId: string;
  version: number | null;
  caseId: string;
  caseTitle: string | null;
  status: WorkflowRunStatus;
  statusReason: string | null;
  currentStepKey: string | null;
  currentStepName: string | null;
  responsibleUserId: string | null;
  origin: WorkflowRunOrigin;
  routineRunId: string | null;
  statusSince: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface WorkflowRunDetail {
  id: string;
  companyId: string;
  workflowId: string;
  versionId: string;
  version: number | null;
  versionSpec: WorkflowSpec | null;
  versionLayout: WorkflowLayout | null;
  caseId: string;
  status: WorkflowRunStatus;
  statusReason: string | null;
  currentStepKey: string | null;
  responsibleUserId: string | null;
  startedByAgentId: string | null;
  startedByUserId: string | null;
  origin: WorkflowRunOrigin;
  routineRunId: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  steps: WorkflowRunStepRecord[];
  events: WorkflowRunEventRecord[];
}

export const workflowRunsApi = {
  list: (
    companyId: string,
    filters: {
      status?: WorkflowRunStatus;
      caseId?: string;
      workflowId?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) => {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.caseId) params.set("caseId", filters.caseId);
    if (filters.workflowId) params.set("workflowId", filters.workflowId);
    if (filters.limit !== undefined) params.set("limit", String(filters.limit));
    if (filters.offset !== undefined) params.set("offset", String(filters.offset));
    const qs = params.toString();
    return api.get<WorkflowRunListItem[]>(
      `/companies/${companyId}/workflow-runs${qs ? `?${qs}` : ""}`,
    );
  },
  get: (runId: string) => api.get<WorkflowRunDetail>(`/workflow-runs/${runId}`),
  start: (
    companyId: string,
    body:
      | { workflowId: string; caseId: string }
      | { workflowId: string; newCase: { title: string } },
  ) => api.post<WorkflowRunDetail>(`/companies/${companyId}/workflow-runs`, body),
  completeStep: (
    runId: string,
    stepKey: string,
    body: { outcome: string; summary?: string; idempotencyKey?: string },
  ) => api.post<WorkflowRunDetail>(`/workflow-runs/${runId}/steps/${stepKey}/complete`, body),
  submitForm: (
    runId: string,
    stepKey: string,
    answers: Record<string, string | number | string[]>,
  ) => api.post<WorkflowRunDetail>(`/workflow-runs/${runId}/steps/${stepKey}/submit-form`, { answers }),
  cancel: (runId: string, reason?: string) =>
    api.post<WorkflowRunDetail>(`/workflow-runs/${runId}/cancel`, reason ? { reason } : {}),
  resume: (runId: string) => api.post<WorkflowRunDetail>(`/workflow-runs/${runId}/resume`, {}),
};
