import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "@/lib/router";
import { workflowRunsApi } from "@/api/workflow-runs";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function WorkflowRunDetail() {
  const { runId } = useParams<{ runId: string }>();
  const { selectedCompany } = useCompany();
  const prefix = selectedCompany?.issuePrefix ?? "";
  const href = (path: string) => (prefix ? `/${prefix}${path}` : path);

  const { data: run, isLoading, error } = useQuery({
    queryKey: queryKeys.workflowRuns.detail(runId ?? ""),
    queryFn: () => workflowRunsApi.get(runId!),
    enabled: Boolean(runId),
  });

  if (isLoading) {
    return (
      <div className="px-6 py-12 text-center text-sm text-muted-foreground">
        Loading workflow run…
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Workflow run not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="space-y-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link to={href("/workflow-runs")}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Workflow runs
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-foreground">
            Run {run.id.slice(0, 8)}
          </h1>
          <Badge variant="secondary">{run.status}</Badge>
          {run.version ? (
            <Badge variant="outline" className="font-mono text-xs">
              v{run.version}
            </Badge>
          ) : null}
        </div>
        {run.statusReason ? (
          <p className="text-sm text-muted-foreground">{run.statusReason}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Link to={href(`/workflows/${run.workflowId}`)} className="underline hover:text-foreground">
            Workflow
          </Link>
          <Link to={href(`/cases/${run.caseId}`)} className="underline hover:text-foreground">
            Case
          </Link>
          {run.currentStepKey ? <span>Current step: {run.currentStepKey}</span> : null}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-medium text-foreground">Steps ({run.steps.length})</h2>
        <ul className="mt-2 divide-y divide-border text-sm">
          {run.steps.map((step) => (
            <li key={step.id} className="flex items-center justify-between py-2">
              <span className="font-medium text-foreground">
                {step.stepKey} <span className="text-xs text-muted-foreground">#{step.attempt}</span>
              </span>
              <Badge variant="outline">{step.status}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
