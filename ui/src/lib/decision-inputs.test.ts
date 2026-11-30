import { describe, expect, it } from "vitest";
import { isInputRequiredForOption, unmetRequiredInputs } from "./decision-inputs";

const sampleDecision = {
  inputs: [
    { id: "comment", label: "Comment", required: false },
    { id: "ticket", label: "Ticket", required: true },
  ],
  options: [
    { id: "approve", requiredInputIds: [] },
    { id: "request_changes", requiredInputIds: ["comment"] },
  ],
};

describe("unmetRequiredInputs", () => {
  it("enforces globally required inputs regardless of selected option", () => {
    expect(unmetRequiredInputs(sampleDecision, "approve", {}).map((f) => f.id)).toEqual(["ticket"]);
    expect(unmetRequiredInputs(sampleDecision, "approve", { ticket: "  " }).map((f) => f.id)).toEqual(["ticket"]);
    expect(unmetRequiredInputs(sampleDecision, "approve", { ticket: "PAP-1" })).toEqual([]);
  });

  it("enforces option.requiredInputIds only when that option is selected", () => {
    expect(
      unmetRequiredInputs(sampleDecision, "request_changes", { ticket: "PAP-1" }).map((f) => f.id),
    ).toEqual(["comment"]);
    expect(
      unmetRequiredInputs(sampleDecision, "request_changes", { ticket: "PAP-1", comment: "Fix intro" }),
    ).toEqual([]);
  });

  it("identifies global vs option-level requirement for label hints", () => {
    expect(isInputRequiredForOption(sampleDecision.inputs[1]!, sampleDecision, "approve")).toBe("global");
    expect(isInputRequiredForOption(sampleDecision.inputs[0]!, sampleDecision, "approve")).toBe(false);
    expect(isInputRequiredForOption(sampleDecision.inputs[0]!, sampleDecision, "request_changes")).toBe("option");
  });
});
