import type { DecisionInput, DecisionOption } from "@paperclipai/shared";

export interface DecisionInputsSource {
  inputs?: DecisionInput[] | null;
  options: Array<Pick<DecisionOption, "id" | "requiredInputIds">>;
}

/**
 * Returns the list of required inputs that are still blank for the selected
 * option (combining globally required inputs with `option.requiredInputIds`).
 */
export function unmetRequiredInputs(
  decision: DecisionInputsSource,
  optionId: string | null | undefined,
  values: Record<string, string>,
): DecisionInput[] {
  const inputs = decision.inputs ?? [];
  if (inputs.length === 0) return [];
  const option = optionId
    ? decision.options.find((candidate) => candidate.id === optionId)
    : undefined;
  const optionRequiredIds = new Set(option?.requiredInputIds ?? []);
  return inputs.filter((field) => {
    const required = Boolean(field.required) || optionRequiredIds.has(field.id);
    return required && !(values[field.id] ?? "").trim();
  });
}

export function isInputRequiredForOption(
  field: DecisionInput,
  decision: DecisionInputsSource,
  optionId: string | null | undefined,
): "global" | "option" | false {
  if (field.required) return "global";
  if (!optionId) return false;
  const option = decision.options.find((candidate) => candidate.id === optionId);
  return option?.requiredInputIds?.includes(field.id) ? "option" : false;
}
