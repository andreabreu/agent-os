import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useNavigate } from "@/lib/router";
import { workflowsApi, type WorkflowDetailRecord } from "@/api/workflows";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { editorSpecToFlow, specToEditorSpec } from "@/lib/workflow-graph";
import { resolveWorkflowLayout } from "@/lib/workflow-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WorkflowCanvas } from "./WorkflowCanvas";

export function WorkflowVersionViewer({ workflow }: { workflow: WorkflowDetailRecord }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { selectedCompany } = useCompany();
  const prefix = selectedCompany?.issuePrefix ?? "";
  const href = (path: string) => (prefix ? `/${prefix}${path}` : path);

  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number | null>(
    workflow.latestVersionNumber > 0 ? workflow.latestVersionNumber : null,
  );
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: queryKeys.workflows.versions(workflow.id),
    queryFn: () => workflowsApi.listVersions(workflow.id),
  });

  const { data: versionDetail } = useQuery({
    queryKey: queryKeys.workflows.version(workflow.id, selectedVersionNumber ?? 0),
    queryFn: () => workflowsApi.getVersion(workflow.id, selectedVersionNumber!),
    enabled: Boolean(selectedVersionNumber),
  });

  const { data: currentDraft } = useQuery({
    queryKey: queryKeys.workflows.draft(workflow.id),
    queryFn: () => workflowsApi.getDraft(workflow.id),
  });

  const createDraftMutation = useMutation({
    mutationFn: async () => {
      if (!versionDetail) throw new Error("Select a version first.");
      const editorSpec = specToEditorSpec(versionDetail.spec);
      const resolvedLayout = resolveWorkflowLayout(editorSpec, versionDetail.layout);
      return workflowsApi.saveDraft(workflow.id, {
        spec: editorSpec,
        layout: resolvedLayout,
        expectedRevision: currentDraft?.draft?.revision ?? 0,
        baseVersionId: versionDetail.id,
      });
    },
    onSuccess: (saved) => {
      setActionError(null);
      setConfirmReplaceOpen(false);
      queryClient.setQueryData(queryKeys.workflows.draft(workflow.id), { draft: saved });
      navigate(href(`/workflows/${workflow.id}`));
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : "Could not create draft from version.");
    },
  });

  const flow = useMemo(() => {
    if (!versionDetail) return null;
    const editorSpec = specToEditorSpec(versionDetail.spec);
    return editorSpecToFlow(editorSpec, versionDetail.layout);
  }, [versionDetail]);

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
        Loading versions…
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
        No published versions yet. Design and publish version 1 in the Editor tab.
      </div>
    );
  }

  const handleStartDraftFromVersion = () => {
    if (currentDraft?.draft) {
      setConfirmReplaceOpen(true);
    } else {
      createDraftMutation.mutate();
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="w-full shrink-0 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card lg:w-64">
        {versions.map((ver) => {
          const active = ver.version === selectedVersionNumber;
          return (
            <button
              key={ver.id}
              type="button"
              onClick={() => setSelectedVersionNumber(ver.version)}
              className={`flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors ${
                active ? "bg-accent text-accent-foreground" : "hover:bg-accent/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold">v{ver.version}</span>
                {ver.version === workflow.latestVersionNumber ? (
                  <Badge variant="secondary" className="text-xs">
                    Latest
                  </Badge>
                ) : null}
              </div>
              <span className="text-xs text-muted-foreground">
                {new Date(ver.createdAt).toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {actionError ? (
          <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2 text-xs text-destructive">
            {actionError}
          </div>
        ) : null}

        {versionDetail ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono text-sm font-semibold text-foreground">
                  v{versionDetail.version}
                </span>
                <span>· Published {new Date(versionDetail.createdAt).toLocaleString()}</span>
                {versionDetail.publishedByUserId ? (
                  <span>· by {versionDetail.publishedByUserId}</span>
                ) : null}
              </div>
              {workflow.status !== "archived" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={createDraftMutation.isPending}
                  onClick={handleStartDraftFromVersion}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                  Create draft from this version
                </Button>
              ) : null}
            </div>

            <div className="h-128 overflow-hidden rounded-lg border border-border bg-card">
              {flow ? <WorkflowCanvas nodes={flow.nodes} edges={flow.edges} readOnly /> : null}
            </div>
          </>
        ) : null}
      </div>

      <Dialog open={confirmReplaceOpen} onOpenChange={setConfirmReplaceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace existing draft?</DialogTitle>
            <DialogDescription>
              This workflow already has an unpublished draft. Creating a draft from v
              {versionDetail?.version} will replace it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmReplaceOpen(false)}
              disabled={createDraftMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={createDraftMutation.isPending}
              onClick={() => createDraftMutation.mutate()}
            >
              {createDraftMutation.isPending ? "Replacing…" : "Replace draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
