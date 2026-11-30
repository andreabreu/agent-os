import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitBranch, Play, Plus, Archive, Clock, Webhook, Code2 } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import { workflowsApi, type WorkflowSummary } from "@/api/workflows";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function TriggerBadge({ kind }: { kind: "schedule" | "webhook" | "api" }) {
  const Icon = kind === "schedule" ? Clock : kind === "webhook" ? Webhook : Code2;
  const label = kind === "schedule" ? "Schedule" : kind === "webhook" ? "Webhook" : "API";
  return (
    <Badge variant="outline" className="gap-1 font-normal">
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </Badge>
  );
}

export function Workflows() {
  const { selectedCompanyId, selectedCompany } = useCompany();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const prefix = selectedCompany?.issuePrefix ?? "";
  const href = (path: string) => (prefix ? `/${prefix}${path}` : path);

  const { data: workflows, isLoading, error } = useQuery({
    queryKey: queryKeys.workflows.list(selectedCompanyId ?? ""),
    queryFn: () => workflowsApi.list(selectedCompanyId!),
    enabled: Boolean(selectedCompanyId),
  });

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; prompt: string }) =>
      workflowsApi.create(selectedCompanyId!, payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.list(selectedCompanyId!) });
      setCreateOpen(false);
      setName("");
      setPrompt("");
      setCreateError(null);
      navigate(href(`/workflows/${created.id}`));
    },
    onError: (err) => {
      setCreateError(err instanceof Error ? err.message : "Could not create workflow");
    },
  });

  if (!selectedCompanyId) {
    return (
      <div className="px-6 py-12 text-center text-sm text-muted-foreground">
        Select a company to view workflows.
      </div>
    );
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setCreateError("Workflow name is required.");
      return;
    }
    setCreateError(null);
    createMutation.mutate({
      name: trimmedName,
      prompt: prompt.trim() || `Workflow instructions for ${trimmedName}.`,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-foreground">Workflows</h1>
          <p className="text-sm text-muted-foreground">
            Versioned agent and human-in-the-loop processes for this company.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={href("/workflow-runs")}>
              <Play className="h-3.5 w-3.5" aria-hidden />
              All runs
            </Link>
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Create workflow
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error instanceof Error ? error.message : "Failed to load workflows."}
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-md border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Loading workflows…
        </div>
      ) : workflows && workflows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card px-6 py-14 text-center">
          <GitBranch className="h-8 w-8 text-muted-foreground" aria-hidden />
          <div className="space-y-1">
            <h2 className="text-base font-medium text-foreground">No workflows yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              A workflow connects agent steps, approval gates, forms, and human tasks into a
              versioned process with guaranteed transitions.
            </p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Create your first workflow
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {(workflows ?? []).map((workflow: WorkflowSummary) => (
            <Link
              key={workflow.id}
              to={href(`/workflows/${workflow.id}`)}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-accent/40"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {workflow.name}
                  </span>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {workflow.latestVersionNumber > 0
                      ? `v${workflow.latestVersionNumber}`
                      : "Unpublished"}
                  </Badge>
                  {workflow.status === "archived" ? (
                    <Badge variant="outline" className="gap-1 text-muted-foreground">
                      <Archive className="h-3 w-3" aria-hidden />
                      Archived
                    </Badge>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {workflow.triggerKinds.length > 0 ? (
                    workflow.triggerKinds.map((kind) => <TriggerBadge key={kind} kind={kind} />)
                  ) : (
                    <span>Manual trigger</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  {workflow.activeRunCount}{" "}
                  {workflow.activeRunCount === 1 ? "active run" : "active runs"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Create workflow</DialogTitle>
              <DialogDescription>
                Give the workflow a name and optional guide for agents. You can design steps and
                publish versions next.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-foreground">Name</span>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Publication review"
                  maxLength={200}
                  autoFocus
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-foreground">Guide prompt (optional)</span>
                <Textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder="High-level guidance for agents participating in this workflow"
                  className="min-h-24"
                />
              </label>
              {createError ? <p className="text-xs text-destructive">{createError}</p> : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating…" : "Create workflow"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
