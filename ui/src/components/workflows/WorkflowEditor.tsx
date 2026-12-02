import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Connection } from "@xyflow/react";
import {
  AlertCircle,
  Bot,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  LayoutGrid,
  Play,
  Redo2,
  RefreshCw,
  Rocket,
  Undo2,
  User,
} from "lucide-react";
import {
  WORKFLOW_DRAFT_CONFLICT_CODE,
  type WorkflowLayout,
  type WorkflowSimulation,
  type WorkflowStepType,
} from "@paperclipai/shared";
import { workflowsApi, type WorkflowDetailRecord } from "@/api/workflows";
import { agentsApi } from "@/api/agents";
import { accessApi } from "@/api/access";
import { ApiError } from "@/api/client";
import { queryKeys } from "@/lib/queryKeys";
import { useSidebar } from "@/context/SidebarContext";
import { computeWorkflowLayout, resolveWorkflowLayout } from "@/lib/workflow-layout";
import {
  TRIGGER_NODE_ID,
  buildStrictSpecOrNull,
  createDefaultStep,
  createEmptyEditorSpec,
  editorSpecToFlow,
  removeStepFromSpec,
  renameStepKey,
  specToEditorSpec,
  validateEditorSpec,
  type EditorWorkflowSpec,
  type EditorWorkflowStep,
  type WorkflowFlowEdge,
} from "@/lib/workflow-graph";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WorkflowCanvas } from "./WorkflowCanvas";
import { WorkflowStepInspector } from "./WorkflowStepInspector";
import { WorkflowSimulatePanel } from "./WorkflowSimulatePanel";

interface EditorSnapshot {
  spec: EditorWorkflowSpec;
  layout: WorkflowLayout;
}

type DraftSaveState = "idle" | "saving" | "saved" | "conflict" | "error";

const PALETTE_ITEMS: Array<{ type: WorkflowStepType; label: string; Icon: typeof Bot }> = [
  { type: "agent_task", label: "Agent", Icon: Bot },
  { type: "approval_gate", label: "Gate", Icon: CheckSquare },
  { type: "human_task", label: "Human", Icon: User },
  { type: "input_form", label: "Form", Icon: ClipboardList },
];

export function WorkflowEditor({ workflow }: { workflow: WorkflowDetailRecord }) {
  const queryClient = useQueryClient();
  const { isMobile } = useSidebar();
  const isArchived = workflow.status === "archived";
  const readOnly = isArchived || isMobile;

  const { data: draftData, isLoading: draftLoading } = useQuery({
    queryKey: queryKeys.workflows.draft(workflow.id),
    queryFn: () => workflowsApi.getDraft(workflow.id),
  });

  const { data: latestVersion } = useQuery({
    queryKey: queryKeys.workflows.version(workflow.id, workflow.latestVersionNumber),
    queryFn: () => workflowsApi.getVersion(workflow.id, workflow.latestVersionNumber),
    enabled: workflow.latestVersionNumber > 0,
  });

  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(workflow.companyId),
    queryFn: () => agentsApi.list(workflow.companyId),
  });

  const { data: membersResponse } = useQuery({
    queryKey: ["company-members", workflow.companyId],
    queryFn: () => accessApi.listMembers(workflow.companyId),
  });

  const members = membersResponse?.members ?? [];
  const roles = useMemo(() => {
    const found = new Set<string>();
    for (const member of members) {
      if (member.status === "active" && member.membershipRole) {
        found.add(member.membershipRole);
      }
    }
    return found.size > 0 ? [...found] : ["owner", "admin", "operator"];
  }, [members]);

  const [spec, setSpec] = useState<EditorWorkflowSpec>(() => createEmptyEditorSpec());
  const [layout, setLayout] = useState<WorkflowLayout>(() =>
    computeWorkflowLayout(createEmptyEditorSpec()),
  );
  const [draftRevision, setDraftRevision] = useState<number>(0);
  const [initialized, setInitialized] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [simulateOpen, setSimulateOpen] = useState(false);
  const [simulation, setSimulation] = useState<WorkflowSimulation | null>(null);
  const [saveState, setSaveState] = useState<DraftSaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate initial state from server draft or latest published version
  useEffect(() => {
    if (draftLoading) return;
    if (initialized) return;
    if (workflow.latestVersionNumber > 0 && !draftData?.draft && !latestVersion) return;

    if (draftData?.draft) {
      const nextSpec = specToEditorSpec(draftData.draft.spec);
      setSpec(nextSpec);
      setLayout(resolveWorkflowLayout(nextSpec, draftData.draft.layout));
      setDraftRevision(draftData.draft.revision);
      setSaveState("saved");
    } else if (latestVersion) {
      const nextSpec = specToEditorSpec(latestVersion.spec);
      setSpec(nextSpec);
      setLayout(resolveWorkflowLayout(nextSpec, latestVersion.layout));
      setDraftRevision(0);
      setSaveState("idle");
    } else {
      const empty = createEmptyEditorSpec();
      setSpec(empty);
      setLayout(computeWorkflowLayout(empty));
      setDraftRevision(0);
      setSaveState("idle");
    }
    setInitialized(true);
  }, [draftData, draftLoading, initialized, latestVersion, workflow.latestVersionNumber]);

  const applyEdit = useCallback(
    (nextSpec: EditorWorkflowSpec, nextLayout: WorkflowLayout) => {
      if (readOnly) return;
      setUndoStack((stack) => [...stack.slice(-29), { spec, layout }]);
      setRedoStack([]);
      setSpec(nextSpec);
      setLayout(nextLayout);
      setSimulation(null);
      setPublishError(null);
      dirtyRef.current = true;
    },
    [layout, readOnly, spec],
  );

  // Debounced 3-second autosave
  const saveDraftMutation = useMutation({
    mutationFn: (payload: {
      spec: EditorWorkflowSpec;
      layout: WorkflowLayout;
      expectedRevision: number;
    }) => workflowsApi.saveDraft(workflow.id, payload),
    onSuccess: (saved) => {
      setDraftRevision(saved.revision);
      setSaveState("saved");
      setSaveError(null);
      dirtyRef.current = false;
      queryClient.setQueryData(queryKeys.workflows.draft(workflow.id), { draft: saved });
    },
    onError: (err) => {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        (err.body as { details?: { code?: string } } | null)?.details?.code ===
          WORKFLOW_DRAFT_CONFLICT_CODE
      ) {
        setSaveState("conflict");
        setSaveError("Someone else updated this draft. Reload to get the latest version.");
      } else {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "Could not save draft.");
      }
    },
  });

  useEffect(() => {
    if (!initialized || readOnly || !dirtyRef.current || saveState === "conflict") return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState("saving");
    saveTimerRef.current = setTimeout(() => {
      saveDraftMutation.mutate({
        spec,
        layout,
        expectedRevision: draftRevision,
      });
    }, 3000);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [draftRevision, initialized, layout, readOnly, saveState, spec]);

  const reloadDraft = async () => {
    setSaveError(null);
    const fresh = await workflowsApi.getDraft(workflow.id);
    queryClient.setQueryData(queryKeys.workflows.draft(workflow.id), fresh);
    if (fresh.draft) {
      const nextSpec = specToEditorSpec(fresh.draft.spec);
      setSpec(nextSpec);
      setLayout(resolveWorkflowLayout(nextSpec, fresh.draft.layout));
      setDraftRevision(fresh.draft.revision);
      setSaveState("saved");
    } else {
      setDraftRevision(0);
      setSaveState("idle");
    }
    dirtyRef.current = false;
  };

  // Owner resolution maps (stable O(N) lookups per R12)
  const { ownerLabels, missingOwnerStepKeys } = useMemo(() => {
    const agentById = new Map(agents.map((a) => [a.id, a]));
    const memberById = new Map(members.map((m) => [m.principalId, m]));
    const roleSet = new Set(roles);
    const labels = new Map<string, string>();
    const missing = new Set<string>();

    for (const step of spec.steps) {
      if (!step.owner.ref) {
        labels.set(step.key, "Unassigned");
        continue;
      }
      if (step.owner.kind === "agent") {
        const agent = agentById.get(step.owner.ref);
        if (!agent || agent.status === "terminated") {
          labels.set(step.key, step.owner.ref.slice(0, 8));
          missing.add(step.key);
        } else {
          labels.set(step.key, agent.name);
        }
      } else if (step.owner.kind === "user") {
        const member = memberById.get(step.owner.ref);
        if (!member || member.status !== "active") {
          labels.set(step.key, step.owner.ref);
          missing.add(step.key);
        } else {
          labels.set(step.key, member.user?.name || member.user?.email || member.principalId);
        }
      } else {
        labels.set(step.key, `role:${step.owner.ref}`);
        if (!roleSet.has(step.owner.ref)) {
          missing.add(step.key);
        }
      }
    }
    return { ownerLabels: labels, missingOwnerStepKeys: missing };
  }, [agents, members, roles, spec.steps]);

  const validation = useMemo(
    () => validateEditorSpec(spec, { missingOwnerStepKeys }),
    [missingOwnerStepKeys, spec],
  );

  const { simulationVisitsByStep, simulatedEdgeKeys } = useMemo(() => {
    const visits = new Map<string, number[]>();
    const edges = new Set<string>();
    if (!simulation || !simulation.ok) {
      return { simulationVisitsByStep: visits, simulatedEdgeKeys: edges };
    }
    if (spec.start) edges.add(`${TRIGGER_NODE_ID}->${spec.start}`);
    simulation.path.forEach((entry, idx) => {
      const list = visits.get(entry.stepKey) ?? [];
      list.push(idx + 1);
      visits.set(entry.stepKey, list);
      edges.add(`${entry.stepKey}:${entry.outcome}`);
    });
    return { simulationVisitsByStep: visits, simulatedEdgeKeys: edges };
  }, [simulation, spec.start]);

  const flow = useMemo(
    () =>
      editorSpecToFlow(spec, layout, {
        ownerLabels,
        missingOwnerStepKeys,
        issuesByNode: validation.issuesByNode,
        issuesByEdge: validation.issuesByEdge,
        simulationVisitsByStep,
        simulatedEdgeKeys,
      }),
    [
      layout,
      missingOwnerStepKeys,
      ownerLabels,
      simulatedEdgeKeys,
      simulationVisitsByStep,
      spec,
      validation.issuesByEdge,
      validation.issuesByNode,
    ],
  );

  const publishMutation = useMutation({
    mutationFn: () => {
      const strict = buildStrictSpecOrNull(spec);
      if (!strict) throw new Error("Fix validation problems before publishing.");
      return workflowsApi.publishVersion(workflow.id, {
        spec: strict,
        layout,
        ...(draftRevision > 0 ? { fromDraftRevision: draftRevision } : {}),
      });
    },
    onSuccess: (published) => {
      setPublishError(null);
      setPublishNotice(
        published.draftKept
          ? `Published v${published.version} (newer draft was kept).`
          : `Published v${published.version}.`,
      );
      if (!published.draftKept) {
        setDraftRevision(0);
        setSaveState("idle");
        dirtyRef.current = false;
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.detail(workflow.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.versions(workflow.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.draft(workflow.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.workflows.list(workflow.companyId) });
    },
    onError: (err) => {
      setPublishError(err instanceof Error ? err.message : "Could not publish version.");
    },
  });

  const handleAddStep = (type: WorkflowStepType) => {
    if (readOnly) return;
    const step = createDefaultStep(type, spec.steps.map((s) => s.key));
    const nextSpec: EditorWorkflowSpec = {
      ...spec,
      start: spec.start ?? step.key,
      steps: [...spec.steps, step],
    };
    const nextLayout = resolveWorkflowLayout(nextSpec, layout);
    applyEdit(nextSpec, nextLayout);
    setSelectedNodeId(step.key);
  };

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || !connection.sourceHandle) return;
      if (connection.source === TRIGGER_NODE_ID) {
        applyEdit({ ...spec, start: connection.target }, layout);
        return;
      }
      const nextSteps = spec.steps.map((step) => {
        if (step.key !== connection.source) return step;
        return {
          ...step,
          outcomes: step.outcomes.map((o) =>
            o.key === connection.sourceHandle ? { ...o, to: connection.target } : o,
          ),
        };
      });
      applyEdit({ ...spec, steps: nextSteps }, layout);
    },
    [applyEdit, layout, spec],
  );

  const handleDeleteEdge = useCallback(
    (edge: WorkflowFlowEdge) => {
      if (edge.source === TRIGGER_NODE_ID) {
        applyEdit({ ...spec, start: null }, layout);
        return;
      }
      const outcomeKey = edge.sourceHandle ?? edge.data?.outcomeKey;
      const nextSteps = spec.steps.map((step) => {
        if (step.key !== edge.source) return step;
        return {
          ...step,
          outcomes: step.outcomes.map((o) =>
            o.key === outcomeKey ? { ...o, to: null } : o,
          ),
        };
      });
      applyEdit({ ...spec, steps: nextSteps }, layout);
    },
    [applyEdit, layout, spec],
  );

  const handleMoveNode = useCallback(
    (nodeId: string, position: { x: number; y: number }) => {
      applyEdit(spec, {
        ...layout,
        nodes: { ...layout.nodes, [nodeId]: position },
      });
    },
    [applyEdit, layout, spec],
  );

  const handleUpdateStep = (updated: EditorWorkflowStep) => {
    applyEdit(
      { ...spec, steps: spec.steps.map((s) => (s.key === updated.key ? updated : s)) },
      layout,
    );
  };

  const handleRenameKey = (oldKey: string, newKey: string) => {
    const renamed = renameStepKey(spec, layout, oldKey, newKey);
    applyEdit(renamed.spec, renamed.layout);
    setSelectedNodeId(newKey);
  };

  const handleDeleteStep = (stepKey: string) => {
    const removed = removeStepFromSpec(spec, layout, stepKey);
    applyEdit(removed.spec, removed.layout);
    setSelectedNodeId(null);
  };

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, { spec, layout }]);
    setSpec(prev.spec);
    setLayout(prev.layout);
    dirtyRef.current = true;
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, { spec, layout }]);
    setSpec(next.spec);
    setLayout(next.layout);
    dirtyRef.current = true;
  };

  const selectedStep = selectedNodeId
    ? spec.steps.find((s) => s.key === selectedNodeId) ?? null
    : null;

  return (
    <div className="flex flex-col gap-3">
      {isMobile ? (
        <div
          role="status"
          className="rounded-md border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground"
        >
          Read-only on mobile. Open this workflow on a larger screen to edit nodes and connections.
        </div>
      ) : null}

      {saveState === "conflict" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive"
        >
          <span>{saveError}</span>
          <Button type="button" size="sm" variant="outline" onClick={reloadDraft}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Reload draft
          </Button>
        </div>
      ) : saveError ? (
        <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2 text-xs text-destructive">
          {saveError}
        </div>
      ) : null}

      {publishError ? (
        <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3.5 py-2 text-xs text-destructive">
          {publishError}
        </div>
      ) : null}

      {publishNotice ? (
        <div role="status" className="rounded-md border border-border bg-muted/50 px-3.5 py-2 text-xs text-foreground">
          {publishNotice}
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly ? (
            <>
              <span className="mr-1 text-xs font-medium text-muted-foreground">Add step:</span>
              {PALETTE_ITEMS.map(({ type, label, Icon }) => (
                <Button
                  key={type}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleAddStep(type)}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {label}
                </Button>
              ))}
            </>
          ) : (
            <Badge variant="outline">Read-only</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly ? (
            <>
              <span className="mr-2 text-xs text-muted-foreground">
                {saveState === "saving"
                  ? "Saving…"
                  : saveState === "saved"
                    ? "Draft saved"
                    : saveState === "conflict"
                      ? "Conflict"
                      : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                aria-label="Undo"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                aria-label="Redo"
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyEdit(spec, computeWorkflowLayout(spec))}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
                Auto-layout
              </Button>
            </>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant={simulateOpen ? "secondary" : "outline"}
            onClick={() => setSimulateOpen((open) => !open)}
          >
            <Play className="h-3.5 w-3.5" aria-hidden />
            Simulate
          </Button>

          {!readOnly ? (
            <Button
              type="button"
              size="sm"
              disabled={!validation.canPublish || publishMutation.isPending}
              onClick={() => publishMutation.mutate()}
            >
              <Rocket className="h-3.5 w-3.5" aria-hidden />
              {publishMutation.isPending ? "Publishing…" : "Publish"}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main canvas + right panel */}
      <div className="flex h-140 flex-col overflow-hidden rounded-lg border border-border bg-card lg:flex-row">
        <div className="min-h-0 flex-1">
          <WorkflowCanvas
            nodes={flow.nodes}
            edges={flow.edges}
            readOnly={readOnly}
            onSelectNode={setSelectedNodeId}
            onConnectEdge={handleConnect}
            onDeleteEdge={handleDeleteEdge}
            onMoveNode={handleMoveNode}
          />
        </div>

        <div className="w-full shrink-0 border-t border-border bg-card lg:w-80 lg:border-t-0 lg:border-l">
          {simulateOpen ? (
            <WorkflowSimulatePanel
              workflowId={workflow.id}
              spec={spec}
              result={simulation}
              onResult={setSimulation}
              onClose={() => setSimulateOpen(false)}
            />
          ) : selectedStep ? (
            <WorkflowStepInspector
              spec={spec}
              step={selectedStep}
              agents={agents}
              members={members}
              roles={roles}
              issues={validation.issuesByNode.get(selectedStep.key) ?? []}
              readOnly={readOnly}
              onChange={handleUpdateStep}
              onRenameKey={handleRenameKey}
              onDelete={handleDeleteStep}
            />
          ) : (
            <div className="flex h-full flex-col justify-center gap-2 p-5 text-center text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Select a step to edit</p>
              <p>
                Connect the Trigger output to your first step, then connect every step outcome to
                the next step or End.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible problems list */}
      <div className="rounded-lg border border-border bg-card">
        <button
          type="button"
          className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-foreground"
          onClick={() => setProblemsOpen((open) => !open)}
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle
              className={
                validation.issues.length > 0
                  ? "h-3.5 w-3.5 text-destructive"
                  : "h-3.5 w-3.5 text-muted-foreground"
              }
              aria-hidden
            />
            Problems ({validation.issues.length})
          </span>
          {problemsOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          )}
        </button>
        {problemsOpen ? (
          <div className="border-t border-border px-3.5 py-2">
            {validation.issues.length === 0 ? (
              <p className="text-xs text-muted-foreground">No problems. Ready to publish.</p>
            ) : (
              <ul className="space-y-1">
                {validation.issues.map((issue) => (
                  <li key={issue.id}>
                    <button
                      type="button"
                      className="w-full rounded px-2 py-1 text-left text-xs text-destructive hover:bg-destructive/5"
                      onClick={() => {
                        if (issue.nodeId) setSelectedNodeId(issue.nodeId);
                      }}
                    >
                      {issue.message}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
