import { describe, expect, it } from "vitest";
import {
  END_NODE_ID,
  TRIGGER_HANDLE_ID,
  TRIGGER_NODE_ID,
  createDefaultStep,
  editorSpecToFlow,
  isValidEditorConnection,
  removeStepFromSpec,
  renameStepKey,
  upstreamStepKeys,
  validateEditorSpec,
  type EditorWorkflowSpec,
} from "./workflow-graph";

function sampleSpec(): EditorWorkflowSpec {
  return {
    specVersion: 1,
    start: "research",
    steps: [
      {
        key: "research",
        name: "Research",
        type: "agent_task",
        owner: { kind: "agent", ref: "agent-1" },
        inputs: [],
        outcomes: [{ key: "done", to: "gate" }],
        limits: {},
        outputs: ["brief"],
        externalEffect: false,
      },
      {
        key: "gate",
        name: "Approval",
        type: "approval_gate",
        owner: { kind: "role", ref: "owner" },
        inputs: ["research"],
        outcomes: [
          { key: "approved", to: "publish" },
          { key: "changes", to: "research" },
        ],
        limits: { maxReviewRounds: 3 },
        outputs: [],
        externalEffect: false,
        commentRequiredOn: ["changes"],
      },
      {
        key: "publish",
        name: "Publish",
        type: "agent_task",
        owner: { kind: "agent", ref: "agent-2" },
        inputs: ["research"],
        outcomes: [{ key: "done", to: "end" }],
        limits: {},
        outputs: [],
        externalEffect: true,
      },
    ],
  };
}

describe("workflow-graph pure helpers", () => {
  it("validates a complete workflow with externalEffect behind a gate cleanly", () => {
    const result = validateEditorSpec(sampleSpec());
    expect(result.canPublish).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("surfaces server graph rules like external_effect_without_gate on the exact node", () => {
    const spec = sampleSpec();
    // Bypass gate: research -> publish directly
    spec.steps[0]!.outcomes = [{ key: "done", to: "publish" }];
    spec.steps = [spec.steps[0]!, spec.steps[2]!];
    const result = validateEditorSpec(spec);
    expect(result.canPublish).toBe(false);
    expect(result.issues.some((i) => i.code === "external_effect_without_gate" && i.nodeId === "publish")).toBe(true);
  });

  it("enforces FR-010 connection rules", () => {
    const existing = [{ source: "research", sourceHandle: "done" }];
    expect(isValidEditorConnection({ source: END_NODE_ID, target: "research", sourceHandle: "x" }, existing)).toBe(false);
    expect(isValidEditorConnection({ source: "research", target: TRIGGER_NODE_ID, sourceHandle: "other" }, existing)).toBe(false);
    expect(isValidEditorConnection({ source: TRIGGER_NODE_ID, target: END_NODE_ID, sourceHandle: TRIGGER_HANDLE_ID }, existing)).toBe(false);
    expect(isValidEditorConnection({ source: "research", target: "publish", sourceHandle: "done" }, existing)).toBe(false);
    expect(isValidEditorConnection({ source: "research", target: "publish", sourceHandle: "alt" }, existing)).toBe(true);
  });

  it("renames step keys across start, outcomes, inputs, and layout", () => {
    const spec = sampleSpec();
    const layout = {
      layoutVersion: 1 as const,
      nodes: { trigger: { x: 0, y: 0 }, research: { x: 200, y: 0 }, end: { x: 600, y: 0 } },
    };
    const renamed = renameStepKey(spec, layout, "research", "discovery");
    expect(renamed.spec.start).toBe("discovery");
    expect(renamed.spec.steps[1]!.inputs).toEqual(["discovery"]);
    expect(renamed.spec.steps[1]!.outcomes[1]!.to).toBe("discovery");
    expect(renamed.layout.nodes.discovery).toEqual({ x: 200, y: 0 });
    expect(renamed.layout.nodes.research).toBeUndefined();
  });

  it("removes a step and clears references cleanly", () => {
    const spec = sampleSpec();
    const layout = { layoutVersion: 1 as const, nodes: { gate: { x: 300, y: 0 } } };
    const removed = removeStepFromSpec(spec, layout, "gate");
    expect(removed.spec.steps.map((s) => s.key)).toEqual(["research", "publish"]);
    expect(removed.spec.steps[0]!.outcomes[0]!.to).toBeNull();
    expect(removed.layout.nodes.gate).toBeUndefined();
  });

  it("computes upstream steps for input selection (FR-008)", () => {
    const spec = sampleSpec();
    expect(upstreamStepKeys(spec, "research")).toEqual([]);
    expect(upstreamStepKeys(spec, "gate")).toEqual(["research"]);
    expect(upstreamStepKeys(spec, "publish")).toEqual(["research", "gate"]);
  });

  it("converts a 30-step workflow in linear O(N) step visits (R12 / SC-006)", () => {
    const steps = Array.from({ length: 30 }, (_, index) => {
      const step = createDefaultStep("agent_task", []);
      step.key = `step_${index + 1}`;
      step.name = `Step ${index + 1}`;
      step.owner = { kind: "agent", ref: "agent-1" };
      step.outcomes = [
        { key: "done", to: index === 29 ? "end" : `step_${index + 2}` },
      ];
      return step;
    });
    const largeSpec: EditorWorkflowSpec = {
      specVersion: 1,
      start: "step_1",
      steps,
    };
    let conversions = 0;
    const flow = editorSpecToFlow(largeSpec, null, {
      onStepConvert: () => {
        conversions += 1;
      },
    });
    expect(conversions).toBe(30);
    expect(flow.nodes).toHaveLength(32); // trigger + 30 steps + end
    expect(flow.edges).toHaveLength(31); // start + 30 outcomes
    expect(validateEditorSpec(largeSpec).canPublish).toBe(true);
  });
});
