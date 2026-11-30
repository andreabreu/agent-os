import { describe, expect, it } from "vitest";
import {
  WORKFLOW_LAYOUT_MAX_NODES,
  pruneWorkflowLayoutNodes,
  workflowLayoutSchema,
} from "./workflow-layout.js";

describe("workflowLayoutSchema", () => {
  it("accepts a valid layout with trigger, steps, end, and viewport", () => {
    const parsed = workflowLayoutSchema.parse({
      layoutVersion: 1,
      nodes: {
        trigger: { x: 0, y: 0 },
        research: { x: 240, y: 0 },
        end: { x: 480, y: 0 },
      },
      viewport: { x: 10, y: -20, zoom: 1.25 },
    });
    expect(parsed.layoutVersion).toBe(1);
    expect(parsed.nodes.research).toEqual({ x: 240, y: 0 });
  });

  it("rejects out-of-range or non-finite coordinates", () => {
    expect(
      workflowLayoutSchema.safeParse({
        layoutVersion: 1,
        nodes: { trigger: { x: 100_001, y: 0 } },
      }).success,
    ).toBe(false);
    expect(
      workflowLayoutSchema.safeParse({
        layoutVersion: 1,
        nodes: { trigger: { x: Number.NaN, y: 0 } },
      }).success,
    ).toBe(false);
  });

  it("rejects more than 500 nodes", () => {
    const nodes: Record<string, { x: number; y: number }> = {};
    for (let i = 0; i <= WORKFLOW_LAYOUT_MAX_NODES; i += 1) {
      nodes[`step_${i}`] = { x: i, y: 0 };
    }
    expect(
      workflowLayoutSchema.safeParse({
        layoutVersion: 1,
        nodes,
      }).success,
    ).toBe(false);
  });

  it("prunes unknown step keys while keeping trigger and end", () => {
    const pruned = pruneWorkflowLayoutNodes(
      {
        layoutVersion: 1,
        nodes: {
          trigger: { x: 0, y: 0 },
          research: { x: 200, y: 0 },
          orphan: { x: 400, y: 0 },
          end: { x: 600, y: 0 },
        },
      },
      ["research"],
    );
    expect(Object.keys(pruned.nodes)).toEqual(["trigger", "research", "end"]);
  });
});
