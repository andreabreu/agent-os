import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  WORKFLOW_FORM_QUESTION_KINDS,
  WORKFLOW_STEP_TYPES,
  type Agent,
  type WorkflowFormQuestion,
  type WorkflowStepType,
} from "@paperclipai/shared";
import type { CompanyMember } from "@/api/access";
import {
  upstreamStepKeys,
  type EditorValidationIssue,
  type EditorWorkflowSpec,
  type EditorWorkflowStep,
} from "@/lib/workflow-graph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const STEP_TYPE_LABELS: Record<WorkflowStepType, string> = {
  agent_task: "Agent step",
  approval_gate: "Approval gate",
  human_task: "Human step",
  input_form: "Form step",
};

interface WorkflowStepInspectorProps {
  spec: EditorWorkflowSpec;
  step: EditorWorkflowStep;
  agents: Agent[];
  members: CompanyMember[];
  roles: string[];
  issues: EditorValidationIssue[];
  readOnly: boolean;
  onChange: (updated: EditorWorkflowStep) => void;
  onRenameKey: (oldKey: string, newKey: string) => void;
  onDelete: (stepKey: string) => void;
}

export function WorkflowStepInspector({
  spec,
  step,
  agents,
  members,
  roles,
  issues,
  readOnly,
  onChange,
  onRenameKey,
  onDelete,
}: WorkflowStepInspectorProps) {
  const [keyDraft, setKeyDraft] = useState(step.key);
  const [newOutcomeKey, setNewOutcomeKey] = useState("");
  const [newOutputKey, setNewOutputKey] = useState("");

  // Sync local key input when user selects a different step
  if (keyDraft !== step.key && document.activeElement?.getAttribute("data-step-key-input") !== step.key) {
    setKeyDraft(step.key);
  }

  const upstream = upstreamStepKeys(spec, step.key);
  const allowedOwnerKinds: Array<"agent" | "user" | "role"> =
    step.type === "agent_task"
      ? ["agent"]
      : step.type === "human_task"
        ? ["user"]
        : ["role", "user"];

  const activeAgents = agents.filter((a) => a.status !== "terminated");
  const activeMembers = members.filter((m) => m.status === "active");

  const handleTypeChange = (nextType: WorkflowStepType) => {
    const nextOwnerKind: "agent" | "user" | "role" =
      nextType === "agent_task" ? "agent" : nextType === "human_task" ? "user" : "role";
    const nextOwnerRef =
      nextOwnerKind === "role" ? roles[0] ?? "owner" : "";
    onChange({
      ...step,
      type: nextType,
      owner:
        step.owner.kind === nextOwnerKind
          ? step.owner
          : { kind: nextOwnerKind, ref: nextOwnerRef },
      externalEffect: nextType === "agent_task" ? step.externalEffect : false,
      questions:
        nextType === "input_form"
          ? step.questions?.length
            ? step.questions
            : [{ id: "summary", label: "Summary", kind: "text", required: true }]
          : undefined,
      commentRequiredOn: nextType === "approval_gate" ? step.commentRequiredOn : undefined,
    });
  };

  const addOutcome = () => {
    const cleaned = newOutcomeKey.trim();
    if (!cleaned || step.outcomes.some((o) => o.key === cleaned)) return;
    onChange({ ...step, outcomes: [...step.outcomes, { key: cleaned, to: null }] });
    setNewOutcomeKey("");
  };

  const removeOutcome = (outcomeKey: string) => {
    onChange({
      ...step,
      outcomes: step.outcomes.filter((o) => o.key !== outcomeKey),
      commentRequiredOn: step.commentRequiredOn?.filter((k) => k !== outcomeKey),
    });
  };

  const addOutput = () => {
    const cleaned = newOutputKey.trim();
    if (!cleaned || step.outputs.includes(cleaned)) return;
    onChange({ ...step, outputs: [...step.outputs, cleaned] });
    setNewOutputKey("");
  };

  const toggleInput = (inputStepKey: string) => {
    const exists = step.inputs.includes(inputStepKey);
    onChange({
      ...step,
      inputs: exists
        ? step.inputs.filter((k) => k !== inputStepKey)
        : [...step.inputs, inputStepKey],
    });
  };

  const toggleCommentRequired = (outcomeKey: string) => {
    const current = step.commentRequiredOn ?? [];
    const next = current.includes(outcomeKey)
      ? current.filter((k) => k !== outcomeKey)
      : [...current, outcomeKey];
    onChange({ ...step, commentRequiredOn: next.length > 0 ? next : undefined });
  };

  const updateQuestion = (index: number, patch: Partial<WorkflowFormQuestion>) => {
    const list = [...(step.questions ?? [])];
    const current = list[index];
    if (!current) return;
    const merged: WorkflowFormQuestion = { ...current, ...patch };
    if (merged.kind !== "single_choice" && merged.kind !== "multi_choice") {
      delete merged.options;
    } else if (!merged.options || merged.options.length === 0) {
      merged.options = ["Option 1"];
    }
    list[index] = merged;
    onChange({ ...step, questions: list });
  };

  const addQuestion = () => {
    const list = step.questions ?? [];
    onChange({
      ...step,
      questions: [
        ...list,
        {
          id: `q_${list.length + 1}`,
          label: `Question ${list.length + 1}`,
          kind: "text",
          required: false,
        },
      ],
    });
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Step properties</h2>
        {!readOnly ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(step.key)}
            aria-label="Delete step"
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden />
          </Button>
        ) : null}
      </div>

      {issues.length > 0 ? (
        <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-2.5 text-xs text-destructive">
          {issues.map((issue) => (
            <p key={issue.id}>{issue.message}</p>
          ))}
        </div>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Name</span>
        <Input
          value={step.name}
          disabled={readOnly}
          onChange={(e) => onChange({ ...step, name: e.target.value })}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Key</span>
        <Input
          data-step-key-input={step.key}
          value={keyDraft}
          disabled={readOnly}
          onChange={(e) => setKeyDraft(e.target.value)}
          onBlur={() => {
            if (keyDraft.trim() && keyDraft.trim() !== step.key) {
              onRenameKey(step.key, keyDraft.trim());
            } else {
              setKeyDraft(step.key);
            }
          }}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Step type</span>
        <select
          className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
          value={step.type}
          disabled={readOnly}
          onChange={(e) => handleTypeChange(e.target.value as WorkflowStepType)}
        >
          {WORKFLOW_STEP_TYPES.map((t) => (
            <option key={t} value={t}>
              {STEP_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        <span className="text-xs font-medium text-muted-foreground">Owner</span>
        {allowedOwnerKinds.length > 1 ? (
          <div className="flex gap-1.5">
            {allowedOwnerKinds.map((kind) => (
              <Button
                key={kind}
                type="button"
                size="sm"
                variant={step.owner.kind === kind ? "secondary" : "outline"}
                disabled={readOnly}
                onClick={() =>
                  onChange({
                    ...step,
                    owner: {
                      kind,
                      ref: kind === "role" ? roles[0] ?? "owner" : "",
                    },
                  })
                }
              >
                {kind === "role" ? "Role" : "Person"}
              </Button>
            ))}
          </div>
        ) : null}

        {step.owner.kind === "agent" ? (
          <select
            className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
            value={step.owner.ref}
            disabled={readOnly}
            onChange={(e) => onChange({ ...step, owner: { kind: "agent", ref: e.target.value } })}
          >
            <option value="">Select an agent…</option>
            {activeAgents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        ) : step.owner.kind === "user" ? (
          <select
            className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
            value={step.owner.ref}
            disabled={readOnly}
            onChange={(e) => onChange({ ...step, owner: { kind: "user", ref: e.target.value } })}
          >
            <option value="">Select a person…</option>
            {activeMembers.map((member) => (
              <option key={member.principalId} value={member.principalId}>
                {member.user?.name || member.user?.email || member.principalId}
              </option>
            ))}
          </select>
        ) : (
          <select
            className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
            value={step.owner.ref}
            disabled={readOnly}
            onChange={(e) => onChange({ ...step, owner: { kind: "role", ref: e.target.value } })}
          >
            <option value="">Select a role…</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Outcomes */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-muted-foreground">Outcomes</span>
        <div className="space-y-1.5">
          {step.outcomes.map((outcome) => (
            <div key={outcome.key} className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1 text-xs">
              <span className="font-mono text-foreground">{outcome.key}</span>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">→ {outcome.to ?? "unconnected"}</span>
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => removeOutcome(outcome.key)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Remove outcome ${outcome.key}`}
                  >
                    <Trash2 className="h-3 w-3" aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        {!readOnly ? (
          <div className="flex gap-1.5">
            <Input
              value={newOutcomeKey}
              onChange={(e) => setNewOutcomeKey(e.target.value)}
              placeholder="outcome_key"
              className="h-8 text-xs font-mono"
            />
            <Button type="button" size="sm" variant="outline" onClick={addOutcome}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
        ) : null}
      </div>

      {/* Outputs (agent, human, form) */}
      {step.type !== "approval_gate" ? (
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground">Output documents</span>
          <div className="flex flex-wrap gap-1.5">
            {step.outputs.map((out) => (
              <Badge key={out} variant="secondary" className="gap-1 font-mono text-xs">
                {out}
                {!readOnly ? (
                  <button
                    type="button"
                    onClick={() => onChange({ ...step, outputs: step.outputs.filter((o) => o !== out) })}
                    className="ml-0.5 text-muted-foreground hover:text-destructive"
                  >
                    ×
                  </button>
                ) : null}
              </Badge>
            ))}
          </div>
          {!readOnly ? (
            <div className="flex gap-1.5">
              <Input
                value={newOutputKey}
                onChange={(e) => setNewOutputKey(e.target.value)}
                placeholder="doc_key"
                className="h-8 text-xs font-mono"
              />
              <Button type="button" size="sm" variant="outline" onClick={addOutput}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Upstream inputs */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">Inputs from earlier steps</span>
        {upstream.length === 0 ? (
          <p className="text-xs text-muted-foreground">No earlier steps connected yet.</p>
        ) : (
          <div className="space-y-1">
            {upstream.map((key) => (
              <label key={key} className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={step.inputs.includes(key)}
                  disabled={readOnly}
                  onChange={() => toggleInput(key)}
                />
                <span className="font-mono">{key}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Type-specific limits & governance */}
      {step.type === "agent_task" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Max attempts</span>
            <Input
              type="number"
              min={1}
              max={1000}
              disabled={readOnly}
              value={step.limits.maxAttempts ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  limits: {
                    ...step.limits,
                    maxAttempts: e.target.value ? Number(e.target.value) : undefined,
                  },
                })
              }
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={step.externalEffect}
              disabled={readOnly}
              onChange={(e) => onChange({ ...step, externalEffect: e.target.checked })}
            />
            <span>Has external effect (requires preceding approval gate)</span>
          </label>
        </div>
      ) : null}

      {step.type === "approval_gate" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Max review rounds</span>
            <Input
              type="number"
              min={1}
              max={1000}
              disabled={readOnly}
              value={step.limits.maxReviewRounds ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  limits: {
                    ...step.limits,
                    maxReviewRounds: e.target.value ? Number(e.target.value) : undefined,
                  },
                })
              }
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Timeout (seconds)</span>
            <Input
              type="number"
              min={60}
              disabled={readOnly}
              value={step.limits.timeoutSec ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  limits: {
                    ...step.limits,
                    timeoutSec: e.target.value ? Number(e.target.value) : undefined,
                  },
                })
              }
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Reminder after (seconds)</span>
            <Input
              type="number"
              min={60}
              disabled={readOnly}
              value={step.reminderAfterSec ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  reminderAfterSec: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Require comment on</span>
            {step.outcomes.map((o) => (
              <label key={o.key} className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={step.commentRequiredOn?.includes(o.key) ?? false}
                  disabled={readOnly}
                  onChange={() => toggleCommentRequired(o.key)}
                />
                <span className="font-mono">{o.key}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {step.type === "input_form" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Timeout (seconds)</span>
            <Input
              type="number"
              min={60}
              disabled={readOnly}
              value={step.limits.timeoutSec ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  limits: {
                    ...step.limits,
                    timeoutSec: e.target.value ? Number(e.target.value) : undefined,
                  },
                })
              }
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Reminder after (seconds)</span>
            <Input
              type="number"
              min={60}
              disabled={readOnly}
              value={step.reminderAfterSec ?? ""}
              onChange={(e) =>
                onChange({
                  ...step,
                  reminderAfterSec: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Questions</span>
              {!readOnly ? (
                <Button type="button" size="sm" variant="outline" onClick={addQuestion}>
                  <Plus className="h-3 w-3" aria-hidden />
                  Add
                </Button>
              ) : null}
            </div>
            {(step.questions ?? []).map((q, idx) => (
              <div key={`${q.id}-${idx}`} className="space-y-1.5 rounded border border-border p-2">
                <div className="flex items-center gap-1.5">
                  <Input
                    value={q.id}
                    disabled={readOnly}
                    onChange={(e) => updateQuestion(idx, { id: e.target.value })}
                    placeholder="id"
                    className="h-7 font-mono text-xs"
                  />
                  <select
                    className="h-7 rounded border border-input bg-background px-1.5 text-xs"
                    value={q.kind}
                    disabled={readOnly}
                    onChange={(e) =>
                      updateQuestion(idx, { kind: e.target.value as WorkflowFormQuestion["kind"] })
                    }
                  >
                    {WORKFLOW_FORM_QUESTION_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  value={q.label}
                  disabled={readOnly}
                  onChange={(e) => updateQuestion(idx, { label: e.target.value })}
                  placeholder="Question label"
                  className="h-7 text-xs"
                />
                {q.kind === "single_choice" || q.kind === "multi_choice" ? (
                  <Input
                    value={(q.options ?? []).join(", ")}
                    disabled={readOnly}
                    onChange={(e) =>
                      updateQuestion(idx, {
                        options: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Option 1, Option 2"
                    className="h-7 text-xs"
                  />
                ) : null}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={q.required}
                      disabled={readOnly}
                      onChange={(e) => updateQuestion(idx, { required: e.target.checked })}
                    />
                    Required
                  </label>
                  {!readOnly ? (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        onChange({
                          ...step,
                          questions: (step.questions ?? []).filter((_, i) => i !== idx),
                        })
                      }
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
