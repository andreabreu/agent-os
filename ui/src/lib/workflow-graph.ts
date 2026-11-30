import type { Edge, Node } from "@xyflow/react";
import {
  WORKFLOW_END_DESTINATION,
  WORKFLOW_SPEC_VERSION,
  isExecutableWorkflowSpec,
  validateWorkflowGraph,
  workflowSpecSchema,
  type WorkflowFormQuestion,
  type WorkflowLayout,
  type WorkflowSpec,
  type WorkflowStepType,
} from "@paperclipai/shared";
import { resolveWorkflowLayout } from "./workflow-layout";

export const TRIGGER_NODE_ID = "trigger";
export const END_NODE_ID = "end";
export const TRIGGER_HANDLE_ID = "start";

export interface EditorStepOutcome {
  key: string;
  to: string | null;
}

export interface EditorStepLimits {
  maxAttempts?: number;
  maxReviewRounds?: number;
  timeoutSec?: number;
}

export interface EditorWorkflowStep {
  key: string;
  name: string;
  type: WorkflowStepType;
  owner: {
    kind: "agent" | "user" | "role";
    ref: string;
  };
  inputs: string[];
  outcomes: EditorStepOutcome[];
  limits: EditorStepLimits;
  outputs: string[];
  externalEffect: boolean;
  reminderAfterSec?: number;
  commentRequiredOn?: string[];
  questions?: WorkflowFormQuestion[];
}

export interface EditorWorkflowSpec {
  specVersion: 1;
  start: string | null;
  steps: EditorWorkflowStep[];
}

export interface EditorValidationIssue {
  id: string;
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
  stepKey?: string;
  outcomeKey?: string;
}

export interface EditorValidationResult {
  issues: EditorValidationIssue[];
  issuesByNode: Map<string, EditorValidationIssue[]>;
  issuesByEdge: Map<string, EditorValidationIssue[]>;
  canPublish: boolean;
}

export interface WorkflowNodeData extends Record<string, unknown> {
  kind: "trigger" | "step" | "end";
  step?: EditorWorkflowStep;
  ownerLabel?: string;
  ownerMissing?: boolean;
  issueCount?: number;
  simulationVisits?: number[];
  triggerKinds?: string[];
}

export type WorkflowFlowNode = Node<WorkflowNodeData>;
export type WorkflowFlowEdge = Edge<{
  outcomeKey?: string;
  issueCount?: number;
  simulated?: boolean;
}>;

export function createEmptyEditorSpec(): EditorWorkflowSpec {
  return {
    specVersion: WORKFLOW_SPEC_VERSION,
    start: null,
    steps: [],
  };
}

export function createDefaultStep(
  type: WorkflowStepType,
  existingKeys: Iterable<string>,
): EditorWorkflowStep {
  const taken = new Set(existingKeys);
  const baseKey =
    type === "agent_task"
      ? "agent_step"
      : type === "approval_gate"
        ? "approval"
        : type === "human_task"
          ? "human_step"
          : "form_step";
  let index = 1;
  let key = baseKey;
  while (taken.has(key)) {
    index += 1;
    key = `${baseKey}_${index}`;
  }

  if (type === "agent_task") {
    return {
      key,
      name: "Agent step",
      type,
      owner: { kind: "agent", ref: "" },
      inputs: [],
      outcomes: [{ key: "done", to: null }],
      limits: {},
      outputs: [],
      externalEffect: false,
    };
  }
  if (type === "approval_gate") {
    return {
      key,
      name: "Approval gate",
      type,
      owner: { kind: "role", ref: "owner" },
      inputs: [],
      outcomes: [
        { key: "approved", to: null },
        { key: "changes_requested", to: null },
      ],
      limits: { maxReviewRounds: 3 },
      outputs: [],
      externalEffect: false,
      commentRequiredOn: ["changes_requested"],
    };
  }
  if (type === "human_task") {
    return {
      key,
      name: "Human step",
      type,
      owner: { kind: "user", ref: "" },
      inputs: [],
      outcomes: [{ key: "done", to: null }],
      limits: {},
      outputs: [],
      externalEffect: false,
    };
  }
  return {
    key,
    name: "Form step",
    type,
    owner: { kind: "role", ref: "owner" },
    inputs: [],
    outcomes: [{ key: "submitted", to: null }],
    limits: {},
    outputs: [`${key}_answers`],
    externalEffect: false,
    questions: [
      { id: "summary", label: "Summary", kind: "text", required: true },
    ],
  };
}

export function specToEditorSpec(raw: unknown): EditorWorkflowSpec {
  if (!raw || typeof raw !== "object") return createEmptyEditorSpec();
  const record = raw as Record<string, unknown>;
  const rawSteps = Array.isArray(record.steps) ? record.steps : [];
  const steps: EditorWorkflowStep[] = rawSteps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => {
      const type =
        item.type === "agent_task" ||
        item.type === "approval_gate" ||
        item.type === "human_task" ||
        item.type === "input_form"
          ? item.type
          : "agent_task";
      const ownerRaw =
        item.owner && typeof item.owner === "object"
          ? (item.owner as Record<string, unknown>)
          : {};
      const ownerKind =
        ownerRaw.kind === "agent" || ownerRaw.kind === "user" || ownerRaw.kind === "role"
          ? ownerRaw.kind
          : "agent";
      const rawOutcomes = Array.isArray(item.outcomes) ? item.outcomes : [];
      const outcomes: EditorStepOutcome[] = rawOutcomes
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === "object"))
        .map((o) => ({
          key: typeof o.key === "string" ? o.key : "done",
          to: typeof o.to === "string" && o.to.length > 0 ? o.to : null,
        }));
      const limitsRaw =
        item.limits && typeof item.limits === "object"
          ? (item.limits as Record<string, unknown>)
          : {};
      return {
        key: typeof item.key === "string" && item.key.length > 0 ? item.key : `step_${idx + 1}`,
        name: typeof item.name === "string" ? item.name : `Step ${idx + 1}`,
        type,
        owner: {
          kind: ownerKind,
          ref: typeof ownerRaw.ref === "string" ? ownerRaw.ref : "",
        },
        inputs: Array.isArray(item.inputs)
          ? item.inputs.filter((v): v is string => typeof v === "string")
          : [],
        outcomes,
        limits: {
          ...(typeof limitsRaw.maxAttempts === "number" ? { maxAttempts: limitsRaw.maxAttempts } : {}),
          ...(typeof limitsRaw.maxReviewRounds === "number" ? { maxReviewRounds: limitsRaw.maxReviewRounds } : {}),
          ...(typeof limitsRaw.timeoutSec === "number" ? { timeoutSec: limitsRaw.timeoutSec } : {}),
        },
        outputs: Array.isArray(item.outputs)
          ? item.outputs.filter((v): v is string => typeof v === "string")
          : [],
        externalEffect: item.externalEffect === true,
        ...(typeof item.reminderAfterSec === "number" ? { reminderAfterSec: item.reminderAfterSec } : {}),
        ...(Array.isArray(item.commentRequiredOn)
          ? { commentRequiredOn: item.commentRequiredOn.filter((v): v is string => typeof v === "string") }
          : {}),
        ...(Array.isArray(item.questions) ? { questions: item.questions as WorkflowFormQuestion[] } : {}),
      };
    });

  return {
    specVersion: WORKFLOW_SPEC_VERSION,
    start: typeof record.start === "string" && record.start.length > 0 ? record.start : null,
    steps,
  };
}

export function editorSpecToPublishCandidate(spec: EditorWorkflowSpec): Record<string, unknown> {
  return {
    specVersion: WORKFLOW_SPEC_VERSION,
    start: spec.start ?? "",
    steps: spec.steps.map((step) => {
      const cleaned: Record<string, unknown> = {
        key: step.key,
        name: step.name,
        type: step.type,
        owner: step.owner,
        inputs: step.inputs,
        outcomes: step.outcomes
          .filter((outcome) => Boolean(outcome.to))
          .map((outcome) => ({ key: outcome.key, to: outcome.to })),
        limits: step.limits,
        outputs: step.outputs,
        externalEffect: step.externalEffect,
      };
      if (step.reminderAfterSec !== undefined) cleaned.reminderAfterSec = step.reminderAfterSec;
      if (step.commentRequiredOn && step.commentRequiredOn.length > 0) {
        cleaned.commentRequiredOn = step.commentRequiredOn;
      }
      if (step.questions && step.questions.length > 0) {
        cleaned.questions = step.questions;
      }
      return cleaned;
    }),
  };
}

export function edgeIdForOutcome(stepKey: string, outcomeKey: string): string {
  return `edge:${stepKey}:${outcomeKey}`;
}

export function edgeIdForStart(): string {
  return `edge:${TRIGGER_NODE_ID}:${TRIGGER_HANDLE_ID}`;
}

export function validateEditorSpec(
  spec: EditorWorkflowSpec,
  options: { missingOwnerStepKeys?: ReadonlySet<string> } = {},
): EditorValidationResult {
  const issues: EditorValidationIssue[] = [];
  const push = (issue: Omit<EditorValidationIssue, "id">) => {
    issues.push({ ...issue, id: `${issue.code}:${issue.nodeId ?? ""}:${issue.outcomeKey ?? ""}:${issues.length}` });
  };

  if (spec.steps.length === 0) {
    push({
      code: "empty_workflow",
      nodeId: TRIGGER_NODE_ID,
      message: "Add at least one step to the workflow.",
    });
  }

  if (!spec.start) {
    push({
      code: "start_not_connected",
      nodeId: TRIGGER_NODE_ID,
      message: "Connect the trigger to the first step.",
    });
  }

  for (const step of spec.steps) {
    if (!step.owner.ref.trim()) {
      push({
        code: "missing_owner",
        nodeId: step.key,
        stepKey: step.key,
        message: `Step "${step.name || step.key}" needs an owner.`,
      });
    } else if (options.missingOwnerStepKeys?.has(step.key)) {
      push({
        code: "unavailable_owner",
        nodeId: step.key,
        stepKey: step.key,
        message: `Step "${step.name || step.key}" points to an unavailable owner.`,
      });
    }

    if (step.outcomes.length === 0) {
      push({
        code: "missing_outcome",
        nodeId: step.key,
        stepKey: step.key,
        message: `Step "${step.name || step.key}" needs at least one outcome.`,
      });
    }

    for (const outcome of step.outcomes) {
      if (!outcome.to) {
        push({
          code: "unconnected_outcome",
          nodeId: step.key,
          stepKey: step.key,
          outcomeKey: outcome.key,
          message: `Outcome "${outcome.key}" on "${step.name || step.key}" has no destination.`,
        });
      }
    }
  }

  const candidate = editorSpecToPublishCandidate(spec);
  const parsed = workflowSpecSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const zodIssue of parsed.error.issues) {
      const path = zodIssue.path;
      let nodeId: string | undefined;
      let stepKey: string | undefined;
      if (path[0] === "steps" && typeof path[1] === "number") {
        const target = spec.steps[path[1]];
        if (target) {
          nodeId = target.key;
          stepKey = target.key;
        }
      } else if (path[0] === "start") {
        nodeId = TRIGGER_NODE_ID;
      }
      push({
        code: "schema_invalid",
        nodeId,
        stepKey,
        message: zodIssue.message,
      });
    }
  } else {
    const graphIssues = validateWorkflowGraph(parsed.data);
    for (const graphIssue of graphIssues) {
      const edgeId = graphIssue.outcomeKey
        ? edgeIdForOutcome(graphIssue.stepKey, graphIssue.outcomeKey)
        : undefined;
      push({
        code: graphIssue.code,
        nodeId: graphIssue.stepKey,
        edgeId,
        stepKey: graphIssue.stepKey,
        outcomeKey: graphIssue.outcomeKey,
        message: graphIssue.message,
      });
    }
    if (graphIssues.length === 0 && !isExecutableWorkflowSpec(parsed.data)) {
      push({
        code: "workflow_not_executable",
        nodeId: parsed.data.start,
        stepKey: parsed.data.start,
        message: "This workflow cannot be executed by the current engine.",
      });
    }
  }

  const issuesByNode = new Map<string, EditorValidationIssue[]>();
  const issuesByEdge = new Map<string, EditorValidationIssue[]>();
  for (const issue of issues) {
    if (issue.nodeId) {
      let list = issuesByNode.get(issue.nodeId);
      if (!list) {
        list = [];
        issuesByNode.set(issue.nodeId, list);
      }
      list.push(issue);
    }
    if (issue.edgeId) {
      let list = issuesByEdge.get(issue.edgeId);
      if (!list) {
        list = [];
        issuesByEdge.set(issue.edgeId, list);
      }
      list.push(issue);
    }
  }

  return {
    issues,
    issuesByNode,
    issuesByEdge,
    canPublish: issues.length === 0 && parsed.success,
  };
}

export function isValidEditorConnection(
  connection: {
    source?: string | null;
    target?: string | null;
    sourceHandle?: string | null;
  },
  existingEdges: ReadonlyArray<Pick<WorkflowFlowEdge, "source" | "sourceHandle">>,
): boolean {
  const { source, target, sourceHandle } = connection;
  if (!source || !target) return false;
  if (source === END_NODE_ID) return false;
  if (target === TRIGGER_NODE_ID) return false;
  if (source === TRIGGER_NODE_ID && target === END_NODE_ID) return false;
  if (!sourceHandle) return false;
  const duplicate = existingEdges.some(
    (edge) => edge.source === source && edge.sourceHandle === sourceHandle,
  );
  return !duplicate;
}

export function renameStepKey(
  spec: EditorWorkflowSpec,
  layout: WorkflowLayout,
  oldKey: string,
  newKey: string,
): { spec: EditorWorkflowSpec; layout: WorkflowLayout } {
  const trimmed = newKey.trim();
  if (!trimmed || trimmed === oldKey) return { spec, layout };
  const nextSteps = spec.steps.map((step) => ({
    ...step,
    key: step.key === oldKey ? trimmed : step.key,
    inputs: step.inputs.map((input) => (input === oldKey ? trimmed : input)),
    outcomes: step.outcomes.map((outcome) => ({
      ...outcome,
      to: outcome.to === oldKey ? trimmed : outcome.to,
    })),
  }));
  const nextNodes = { ...layout.nodes };
  if (nextNodes[oldKey]) {
    nextNodes[trimmed] = nextNodes[oldKey]!;
    delete nextNodes[oldKey];
  }
  return {
    spec: {
      ...spec,
      start: spec.start === oldKey ? trimmed : spec.start,
      steps: nextSteps,
    },
    layout: {
      ...layout,
      nodes: nextNodes,
    },
  };
}

export function removeStepFromSpec(
  spec: EditorWorkflowSpec,
  layout: WorkflowLayout,
  stepKey: string,
): { spec: EditorWorkflowSpec; layout: WorkflowLayout } {
  const nextSteps = spec.steps
    .filter((step) => step.key !== stepKey)
    .map((step) => ({
      ...step,
      inputs: step.inputs.filter((input) => input !== stepKey),
      outcomes: step.outcomes.map((outcome) => ({
        ...outcome,
        to: outcome.to === stepKey ? null : outcome.to,
      })),
    }));
  const nextNodes = { ...layout.nodes };
  delete nextNodes[stepKey];
  return {
    spec: {
      ...spec,
      start: spec.start === stepKey ? null : spec.start,
      steps: nextSteps,
    },
    layout: {
      ...layout,
      nodes: nextNodes,
    },
  };
}

/**
 * Returns keys of steps that precede `targetStepKey` on at least one simple path
 * from `start` (stopping traversal at `targetStepKey` so revision back-edges from
 * downstream steps do not leak back as upstream inputs).
 */
export function upstreamStepKeys(spec: EditorWorkflowSpec, targetStepKey: string): string[] {
  const stepMap = new Map(spec.steps.map((step) => [step.key, step]));
  if (!spec.start || !stepMap.has(spec.start) || spec.start === targetStepKey) return [];

  // Forward reachable from start without passing through targetStepKey
  const fromStart = new Set<string>();
  const reverse = new Map<string, string[]>();
  const fQueue = [spec.start];
  while (fQueue.length > 0) {
    const cur = fQueue.shift()!;
    if (cur === targetStepKey || fromStart.has(cur) || !stepMap.has(cur)) continue;
    fromStart.add(cur);
    for (const outcome of stepMap.get(cur)!.outcomes) {
      if (!outcome.to || outcome.to === WORKFLOW_END_DESTINATION) continue;
      let parents = reverse.get(outcome.to);
      if (!parents) {
        parents = [];
        reverse.set(outcome.to, parents);
      }
      parents.push(cur);
      if (outcome.to !== targetStepKey) {
        fQueue.push(outcome.to);
      }
    }
  }

  // Backward reachable from targetStepKey within the pre-target subgraph
  const ancestors = new Set<string>();
  const bQueue = [...(reverse.get(targetStepKey) ?? [])];
  while (bQueue.length > 0) {
    const cur = bQueue.shift()!;
    if (cur === targetStepKey || ancestors.has(cur) || !fromStart.has(cur)) continue;
    ancestors.add(cur);
    for (const parent of reverse.get(cur) ?? []) {
      bQueue.push(parent);
    }
  }

  return spec.steps.filter((step) => ancestors.has(step.key)).map((step) => step.key);
}

export interface SpecToFlowOptions {
  ownerLabels?: ReadonlyMap<string, string>;
  missingOwnerStepKeys?: ReadonlySet<string>;
  issuesByNode?: ReadonlyMap<string, EditorValidationIssue[]>;
  issuesByEdge?: ReadonlyMap<string, EditorValidationIssue[]>;
  simulationVisitsByStep?: ReadonlyMap<string, number[]>;
  simulatedEdgeKeys?: ReadonlySet<string>;
  triggerKinds?: string[];
  onStepConvert?: () => void;
}

export function editorSpecToFlow(
  spec: EditorWorkflowSpec,
  savedLayout: WorkflowLayout | null | undefined,
  options: SpecToFlowOptions = {},
): { nodes: WorkflowFlowNode[]; edges: WorkflowFlowEdge[]; layout: WorkflowLayout } {
  const layout = resolveWorkflowLayout(spec, savedLayout);
  const stepMap = new Map(spec.steps.map((step) => [step.key, step]));
  const nodes: WorkflowFlowNode[] = [];
  const edges: WorkflowFlowEdge[] = [];

  nodes.push({
    id: TRIGGER_NODE_ID,
    type: "workflowTrigger",
    position: layout.nodes[TRIGGER_NODE_ID] ?? { x: 40, y: 80 },
    data: {
      kind: "trigger",
      issueCount: options.issuesByNode?.get(TRIGGER_NODE_ID)?.length ?? 0,
      triggerKinds: options.triggerKinds ?? [],
    },
  });

  if (spec.start && stepMap.has(spec.start)) {
    edges.push({
      id: edgeIdForStart(),
      source: TRIGGER_NODE_ID,
      sourceHandle: TRIGGER_HANDLE_ID,
      target: spec.start,
      animated: options.simulatedEdgeKeys?.has(`${TRIGGER_NODE_ID}->${spec.start}`) ?? false,
      data: {
        simulated: options.simulatedEdgeKeys?.has(`${TRIGGER_NODE_ID}->${spec.start}`) ?? false,
      },
    });
  }

  for (const step of spec.steps) {
    options.onStepConvert?.();
    nodes.push({
      id: step.key,
      type: "workflowStep",
      position: layout.nodes[step.key] ?? { x: 360, y: 80 },
      data: {
        kind: "step",
        step,
        ownerLabel: options.ownerLabels?.get(step.key) ?? (step.owner.ref || "Unassigned"),
        ownerMissing: options.missingOwnerStepKeys?.has(step.key) ?? false,
        issueCount: options.issuesByNode?.get(step.key)?.length ?? 0,
        simulationVisits: options.simulationVisitsByStep?.get(step.key),
      },
    });

    for (const outcome of step.outcomes) {
      if (!outcome.to) continue;
      if (outcome.to !== END_NODE_ID && !stepMap.has(outcome.to)) continue;
      const id = edgeIdForOutcome(step.key, outcome.key);
      const simulated = options.simulatedEdgeKeys?.has(`${step.key}:${outcome.key}`) ?? false;
      edges.push({
        id,
        source: step.key,
        sourceHandle: outcome.key,
        target: outcome.to,
        label: outcome.key,
        animated: simulated,
        data: {
          outcomeKey: outcome.key,
          issueCount: options.issuesByEdge?.get(id)?.length ?? 0,
          simulated,
        },
      });
    }
  }

  nodes.push({
    id: END_NODE_ID,
    type: "workflowEnd",
    position: layout.nodes[END_NODE_ID] ?? { x: 680, y: 80 },
    data: {
      kind: "end",
    },
  });

  return { nodes, edges, layout };
}

export function buildStrictSpecOrNull(spec: EditorWorkflowSpec): WorkflowSpec | null {
  const parsed = workflowSpecSchema.safeParse(editorSpecToPublishCandidate(spec));
  return parsed.success ? parsed.data : null;
}
