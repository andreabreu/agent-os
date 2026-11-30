import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Archive } from "lucide-react";
import { Link, useParams } from "@/lib/router";
import { workflowsApi } from "@/api/workflows";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WorkflowRuns } from "./WorkflowRuns";

export function WorkflowDetail({ section: sectionProp }: { section?: "editor" | "versions" | "runs" }) {
  const { workflowId } = useParams<{ workflowId: string }>();
  const { selectedCompany } = useCompany();
  const prefix = selectedCompany?.issuePrefix ?? "";
  const href = (path: string) => (prefix ? `/${prefix}${path}` : path);
  const section = sectionProp ?? "editor";

  const { data: workflow, isLoading, error } = useQuery({
    queryKey: queryKeys.workflows.detail(workflowId ?? ""),
    queryFn: () => workflowsApi.get(workflowId!),
    enabled: Boolean(workflowId),
  });

  const { data: versions } = useQuery({
    queryKey: queryKeys.workflows.versions(workflowId ?? ""),
    queryFn: () => workflowsApi.listVersions(workflowId!),
    enabled: Boolean(workflowId) && section === "versions",
  });

  if (isLoading) {
    return (
      <div className="px-6 py-12 text-center text-sm text-muted-foreground">
        Loading workflow…
      </div>
    );
  }

  if (error || !workflow) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Workflow not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="-ml-2">
              <Link to={href("/workflows")}>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                Workflows
              </Link>
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-foreground">{workflow.name}</h1>
            <Badge variant="secondary" className="font-mono text-xs">
              {workflow.latestVersionNumber > 0 ? `v${workflow.latestVersionNumber}` : "Unpublished"}
            </Badge>
            {workflow.status === "archived" ? (
              <Badge variant="outline" className="gap-1 text-muted-foreground">
                <Archive className="h-3 w-3" aria-hidden />
                Archived
              </Badge>
            ) : null}
          </div>
        </div>
      </div>

      <nav className="flex items-center gap-1 border-b border-border pb-2" aria-label="Workflow sections">
        <Button variant={section === "editor" ? "secondary" : "ghost"} size="sm" asChild>
          <Link to={href(`/workflows/${workflow.id}`)}>Editor</Link>
        </Button>
        <Button variant={section === "versions" ? "secondary" : "ghost"} size="sm" asChild>
          <Link to={href(`/workflows/${workflow.id}/versions`)}>Versions</Link>
        </Button>
        <Button variant={section === "runs" ? "secondary" : "ghost"} size="sm" asChild>
          <Link to={href(`/workflows/${workflow.id}/runs`)}>Runs</Link>
        </Button>
      </nav>

      {section === "editor" ? (
        <div className="rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          Visual workflow editor is scheduled for PR 3b. Draft persistence and layout contracts are
          ready on the server.
        </div>
      ) : section === "versions" ? (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {(versions ?? []).length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No published versions yet.
            </div>
          ) : (
            (versions ?? []).map((ver) => (
              <div key={ver.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-mono font-medium text-foreground">v{ver.version}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(ver.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <WorkflowRuns workflowId={workflow.id} />
      )}
    </div>
  );
}
