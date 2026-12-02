import type {
  WorkflowDraft,
  WorkflowLayout,
  WorkflowSimulation,
  WorkflowSimulationScript,
  WorkflowSpec,
  WorkflowTriggerKind,
  WorkflowTriggersResponse,
  PutWorkflowTriggers,
} from "@paperclipai/shared";
import { api } from "./client";

export interface WorkflowSummary {
  id: string;
  companyId: string;
  name: string;
  status: string;
  latestVersionId: string | null;
  latestVersionNumber: number;
  activeRunCount: number;
  triggerKinds: WorkflowTriggerKind[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowDetailRecord {
  id: string;
  companyId: string;
  name: string;
  prompt: string;
  status: string;
  latestVersionId: string | null;
  latestVersionNumber: number;
  createdByAgentId: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowVersionMetadata {
  id: string;
  companyId: string;
  workflowId: string;
  version: number;
  specHash: string;
  publishedByAgentId: string | null;
  publishedByUserId: string | null;
  createdAt: string;
  draftKept?: boolean;
}

export interface WorkflowVersionDetail extends WorkflowVersionMetadata {
  spec: WorkflowSpec;
  layout: WorkflowLayout | null;
}

export const workflowsApi = {
  list: (companyId: string, opts: { limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.limit !== undefined) params.set("limit", String(opts.limit));
    if (opts.offset !== undefined) params.set("offset", String(opts.offset));
    const qs = params.toString();
    return api.get<WorkflowSummary[]>(`/companies/${companyId}/workflows${qs ? `?${qs}` : ""}`);
  },
  get: (workflowId: string) => api.get<WorkflowDetailRecord>(`/workflows/${workflowId}`),
  create: (companyId: string, body: { name: string; prompt: string }) =>
    api.post<WorkflowDetailRecord>(`/companies/${companyId}/workflows`, body),
  update: (workflowId: string, body: { name?: string; prompt?: string }) =>
    api.patch<WorkflowDetailRecord>(`/workflows/${workflowId}`, body),
  archive: (workflowId: string) => api.post<WorkflowDetailRecord>(`/workflows/${workflowId}/archive`, {}),
  listVersions: (workflowId: string, opts: { limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.limit !== undefined) params.set("limit", String(opts.limit));
    if (opts.offset !== undefined) params.set("offset", String(opts.offset));
    const qs = params.toString();
    return api.get<WorkflowVersionMetadata[]>(`/workflows/${workflowId}/versions${qs ? `?${qs}` : ""}`);
  },
  getVersion: (workflowId: string, version: number) =>
    api.get<WorkflowVersionDetail>(`/workflows/${workflowId}/versions/${version}`),
  publishVersion: (
    workflowId: string,
    body: { spec: WorkflowSpec; layout?: WorkflowLayout; fromDraftRevision?: number },
  ) => api.post<WorkflowVersionMetadata>(`/workflows/${workflowId}/versions`, body),
  getDraft: (workflowId: string) =>
    api.get<{ draft: WorkflowDraft | null }>(`/workflows/${workflowId}/draft`),
  saveDraft: (
    workflowId: string,
    body: {
      spec: unknown;
      layout: WorkflowLayout;
      expectedRevision: number;
      baseVersionId?: string | null;
    },
  ) => api.put<WorkflowDraft>(`/workflows/${workflowId}/draft`, body),
  discardDraft: (workflowId: string, expectedRevision?: number) =>
    api.delete<void>(
      `/workflows/${workflowId}/draft`,
      expectedRevision !== undefined ? { expectedRevision } : undefined,
    ),
  getTriggers: (workflowId: string) =>
    api.get<WorkflowTriggersResponse>(`/workflows/${workflowId}/triggers`),
  saveTriggers: (workflowId: string, body: PutWorkflowTriggers) =>
    api.put<WorkflowTriggersResponse>(`/workflows/${workflowId}/triggers`, body),
  simulate: (
    workflowId: string,
    body: { spec?: unknown; versionNumber?: number; script: WorkflowSimulationScript },
  ) => api.post<WorkflowSimulation>(`/workflows/${workflowId}/simulate`, body),
};
