import { WORKFLOW_LAYOUT_VERSION, type WorkflowLayout, type WorkflowNodePosition } from "@paperclipai/shared";

export interface LayoutableStep {
  key: string;
  outcomes: Array<{ key: string; to: string | null }>;
}

export interface LayoutableSpec {
  start: string | null;
  steps: LayoutableStep[];
}

export const WORKFLOW_LAYOUT_COLUMN_GAP = 320;
export const WORKFLOW_LAYOUT_ROW_GAP = 160;
export const WORKFLOW_LAYOUT_START_X = 40;
export const WORKFLOW_LAYOUT_START_Y = 80;

/**
 * Pure left-to-right layered layout using BFS depth from the trigger node.
 * Revision back-edges are ignored naturally because BFS fixes depth on first visit.
 */
export function computeWorkflowLayout(spec: LayoutableSpec): WorkflowLayout {
  const stepMap = new Map<string, LayoutableStep>();
  for (const step of spec.steps) {
    stepMap.set(step.key, step);
  }

  const depth = new Map<string, number>();
  const queue: string[] = [];
  if (spec.start && stepMap.has(spec.start)) {
    depth.set(spec.start, 1);
    queue.push(spec.start);
  }

  while (queue.length > 0) {
    const currentKey = queue.shift()!;
    const currentDepth = depth.get(currentKey)!;
    const step = stepMap.get(currentKey);
    if (!step) continue;
    for (const outcome of step.outcomes) {
      if (!outcome.to || outcome.to === "end") continue;
      if (!stepMap.has(outcome.to) || depth.has(outcome.to)) continue;
      depth.set(outcome.to, currentDepth + 1);
      queue.push(outcome.to);
    }
  }

  let maxDepth = 0;
  for (const col of depth.values()) {
    if (col > maxDepth) maxDepth = col;
  }

  // Place unreachable steps in a dedicated column before "end" in their declaration order.
  const unreachableColumn = maxDepth + 1;
  let hasUnreachable = false;
  for (const step of spec.steps) {
    if (!depth.has(step.key)) {
      depth.set(step.key, unreachableColumn);
      hasUnreachable = true;
    }
  }

  const columns = new Map<number, string[]>();
  for (const step of spec.steps) {
    const col = depth.get(step.key) ?? 1;
    let bucket = columns.get(col);
    if (!bucket) {
      bucket = [];
      columns.set(col, bucket);
    }
    bucket.push(step.key);
  }

  const endColumn = (hasUnreachable ? unreachableColumn : maxDepth) + 1;
  const nodes: Record<string, WorkflowNodePosition> = {
    trigger: { x: WORKFLOW_LAYOUT_START_X, y: WORKFLOW_LAYOUT_START_Y },
  };

  for (const [col, keys] of columns.entries()) {
    const x = WORKFLOW_LAYOUT_START_X + col * WORKFLOW_LAYOUT_COLUMN_GAP;
    keys.forEach((key, rowIndex) => {
      nodes[key] = {
        x,
        y: WORKFLOW_LAYOUT_START_Y + rowIndex * WORKFLOW_LAYOUT_ROW_GAP,
      };
    });
  }

  nodes.end = {
    x: WORKFLOW_LAYOUT_START_X + Math.max(1, endColumn) * WORKFLOW_LAYOUT_COLUMN_GAP,
    y: WORKFLOW_LAYOUT_START_Y,
  };

  return {
    layoutVersion: WORKFLOW_LAYOUT_VERSION,
    nodes,
  };
}

/**
 * Merges saved node positions with auto-layout fallback for any missing nodes.
 */
export function resolveWorkflowLayout(
  spec: LayoutableSpec,
  savedLayout: WorkflowLayout | null | undefined,
): WorkflowLayout {
  const auto = computeWorkflowLayout(spec);
  if (!savedLayout) return auto;
  const nodes: Record<string, WorkflowNodePosition> = {};
  for (const [nodeId, autoPos] of Object.entries(auto.nodes)) {
    nodes[nodeId] = savedLayout.nodes[nodeId] ?? autoPos;
  }
  return {
    layoutVersion: WORKFLOW_LAYOUT_VERSION,
    nodes,
    ...(savedLayout.viewport ? { viewport: savedLayout.viewport } : {}),
  };
}
