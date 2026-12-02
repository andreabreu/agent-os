import { describe, expect, it } from "vitest";
import {
  WORKFLOW_LAYOUT_COLUMN_GAP,
  WORKFLOW_LAYOUT_START_X,
  computeWorkflowLayout,
  resolveWorkflowLayout,
} from "./workflow-layout";

describe("computeWorkflowLayout", () => {
  it("lays out linear workflows left-to-right from trigger to end", () => {
    const layout = computeWorkflowLayout({
      start: "research",
      steps: [
        { key: "research", outcomes: [{ key: "done", to: "review" }] },
        { key: "review", outcomes: [{ key: "approved", to: "publish" }, { key: "changes", to: "research" }] },
        { key: "publish", outcomes: [{ key: "done", to: "end" }] },
      ],
    });

    expect(layout.nodes.trigger!.x).toBe(WORKFLOW_LAYOUT_START_X);
    expect(layout.nodes.research!.x).toBe(WORKFLOW_LAYOUT_START_X + WORKFLOW_LAYOUT_COLUMN_GAP);
    expect(layout.nodes.review!.x).toBe(WORKFLOW_LAYOUT_START_X + 2 * WORKFLOW_LAYOUT_COLUMN_GAP);
    expect(layout.nodes.publish!.x).toBe(WORKFLOW_LAYOUT_START_X + 3 * WORKFLOW_LAYOUT_COLUMN_GAP);
    expect(layout.nodes.end!.x).toBe(WORKFLOW_LAYOUT_START_X + 4 * WORKFLOW_LAYOUT_COLUMN_GAP);
  });

  it("places unreachable steps cleanly without colliding with trigger or end", () => {
    const layout = computeWorkflowLayout({
      start: "step_a",
      steps: [
        { key: "step_a", outcomes: [{ key: "done", to: "end" }] },
        { key: "orphan", outcomes: [] },
      ],
    });

    expect(layout.nodes.orphan!.x).toBeGreaterThan(layout.nodes.step_a!.x);
    expect(layout.nodes.end!.x).toBeGreaterThan(layout.nodes.orphan!.x);
  });

  it("preserves saved positions and fills missing nodes from auto-layout", () => {
    const resolved = resolveWorkflowLayout(
      {
        start: "a",
        steps: [
          { key: "a", outcomes: [{ key: "done", to: "b" }] },
          { key: "b", outcomes: [{ key: "done", to: "end" }] },
        ],
      },
      {
        layoutVersion: 1,
        nodes: { a: { x: 123, y: 456 } },
      },
    );

    expect(resolved.nodes.a).toEqual({ x: 123, y: 456 });
    expect(resolved.nodes.b).toBeDefined();
    expect(resolved.nodes.trigger).toBeDefined();
    expect(resolved.nodes.end).toBeDefined();
  });
});
