import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Play, X } from "lucide-react";
import type { WorkflowSimulation, WorkflowSimulationScript } from "@paperclipai/shared";
import { workflowsApi } from "@/api/workflows";
import {
  editorSpecToPublishCandidate,
  type EditorWorkflowSpec,
} from "@/lib/workflow-graph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface WorkflowSimulatePanelProps {
  workflowId: string;
  spec: EditorWorkflowSpec;
  versionNumber?: number;
  result: WorkflowSimulation | null;
  onResult: (simulation: WorkflowSimulation | null) => void;
  onClose: () => void;
}

export function WorkflowSimulatePanel({
  workflowId,
  spec,
  versionNumber,
  result,
  onResult,
  onClose,
}: WorkflowSimulatePanelProps) {
  const [scriptText, setScriptText] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const step of spec.steps) {
      initial[step.key] = step.outcomes[0]?.key ?? "";
    }
    return initial;
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const simulateMutation = useMutation({
    mutationFn: () => {
      const script: WorkflowSimulationScript = {};
      for (const step of spec.steps) {
        const raw = scriptText[step.key] ?? step.outcomes[0]?.key ?? "";
        const outcomes = raw
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        if (outcomes.length > 0) {
          script[step.key] = outcomes;
        }
      }
      return workflowsApi.simulate(workflowId, {
        ...(versionNumber !== undefined
          ? { versionNumber }
          : { spec: editorSpecToPublishCandidate(spec) }),
        script,
      });
    },
    onSuccess: (sim) => {
      setErrorMessage(null);
      onResult(sim);
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Simulation failed.");
    },
  });

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Simulate workflow</h2>
        <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Close simulate panel">
          <X className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Enter comma-separated outcomes per step for successive visits (the last outcome repeats).
        No case, decision, or run is created.
      </p>

      <div className="space-y-2.5">
        {spec.steps.map((step) => (
          <label key={step.key} className="flex flex-col gap-1">
            <span className="text-xs font-medium text-foreground">
              {step.name || step.key}{" "}
              <span className="font-mono text-muted-foreground">({step.outcomes.map((o) => o.key).join(", ")})</span>
            </span>
            <Input
              value={scriptText[step.key] ?? step.outcomes[0]?.key ?? ""}
              onChange={(e) =>
                setScriptText((prev) => ({ ...prev, [step.key]: e.target.value }))
              }
              className="h-8 font-mono text-xs"
            />
          </label>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={simulateMutation.isPending || spec.steps.length === 0}
          onClick={() => simulateMutation.mutate()}
        >
          <Play className="h-3.5 w-3.5" aria-hidden />
          {simulateMutation.isPending ? "Simulating…" : "Run simulation"}
        </Button>
        {result ? (
          <Button type="button" size="sm" variant="outline" onClick={() => onResult(null)}>
            Clear highlight
          </Button>
        ) : null}
      </div>

      {errorMessage ? (
        <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-2.5 text-xs text-destructive">
          {errorMessage}
        </div>
      ) : null}

      {result ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
          {result.ok ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Result</span>
                <Badge variant={result.final === "completed" ? "default" : "secondary"}>
                  {result.final === "completed" ? "Completed" : "Escalated"}
                </Badge>
              </div>
              {result.final === "escalated" ? (
                <p className="text-xs text-muted-foreground">{result.reason}</p>
              ) : null}
              <ol className="space-y-1 text-xs">
                {result.path.map((entry, idx) => (
                  <li key={`${entry.stepKey}-${entry.attempt}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-foreground">
                      {idx + 1}. {entry.stepKey} #{entry.attempt}
                    </span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {entry.outcome}
                    </Badge>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="text-xs text-destructive">
              {result.code === "script_incomplete"
                ? `Missing outcome for step "${result.stepKey}".`
                : `Invalid outcome for step "${result.stepKey}". Allowed: ${result.allowed.join(", ")}.`}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
