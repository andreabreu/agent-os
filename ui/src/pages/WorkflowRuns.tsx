import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { WORKFLOW_RUN_STATUSES, type WorkflowRunStatus } from "@paperclipai/shared";
import { ArrowLeft, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { workflowRunsApi, type WorkflowRunListItem } from "@/api/workflow-runs";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const STATUS_LABELS: Record<WorkflowRunStatus, string> = {
  running: "Running",
  waiting_human: "Waiting on person",
  paused: "Paused",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

function formatElapsed(isoDate: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

export function WorkflowRuns({ workflowId }: { workflowId?: string }) {
  const { selectedCompanyId, selectedCompany } = useCompany();
  const [statusFilter, setStatusFilter] = useState<WorkflowRunStatus | "all">("all");
  const prefix = selectedCompany?.issuePrefix ?? "";
  const href = (path: string) => (prefix ? `/${prefix}${path}` : path);

  const filters = {
    ...(workflowId ? { workflowId } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  };

  const { data: runs, isLoading, error } = useQuery({
    queryKey: queryKeys.workflowRuns.list(selectedCompanyId ?? "", filters),
    queryFn: () => workflowRunsApi.list(selectedCompanyId!, filters),
    enabled: Boolean(selectedCompanyId),
  });

  if (!selectedCompanyId) {
    return (
      <div className="px-6 py-12 text-center text-sm text-muted-foreground">
        Select a company to view workflow runs.
      </div>
    );
  }

  return (
    <div className={workflowId ? "flex flex-col gap-4" : "mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6"}>
      {!workflowId ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-foreground">Workflow runs</h1>
            <p className="text-sm text-muted-foreground">
              Track active, waiting, and completed runs across this company.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to={href("/workflows")}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              Workflows
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter runs by status">
        <Button
          type="button"
          size="sm"
          variant={statusFilter === "all" ? "default" : "outline"}
          onClick={() => setStatusFilter("all")}
        >
          All
        </Button>
        {WORKFLOW_RUN_STATUSES.map((status) => (
          <Button
            key={status}
            type="button"
            size="sm"
            variant={statusFilter === status ? "default" : "outline"}
            onClick={() => setStatusFilter(status)}
          >
            {STATUS_LABELS[status]}
          </Button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Failed to load workflow runs."}
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-md border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Loading runs…
        </div>
      ) : runs && runs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
          <Play className="h-6 w-6 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium text-foreground">No workflow runs</p>
          <p className="text-xs text-muted-foreground">
            {statusFilter === "all"
              ? "Start a run from a workflow or a case to track it here."
              : `No runs in status "${STATUS_LABELS[statusFilter]}".`}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {(runs ?? []).map((run: WorkflowRunListItem) => (
            <Link
              key={run.id}
              to={href(`/workflow-runs/${run.id}`)}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-accent/40"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {run.caseTitle || `Case ${run.caseId.slice(0, 8)}`}
                  </span>
                  <Badge variant={run.status === "waiting_human" ? "default" : "secondary"}>
                    {STATUS_LABELS[run.status]}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {!workflowId && run.workflowName ? (
                    <span>
                      {run.workflowName}
                      {run.version ? ` v${run.version}` : ""}
                    </span>
                  ) : run.version ? (
                    <span>v{run.version}</span>
                  ) : null}
                  {run.currentStepName ? <span>· Step: {run.currentStepName}</span> : null}
                  {run.responsibleUserId ? <span>· Owner: {run.responsibleUserId}</span> : null}
                </div>
              </div>
              <div className="text-xs tabular-nums text-muted-foreground">
                {formatElapsed(run.statusSince)}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
