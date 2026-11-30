import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AlertCircle,
  Bot,
  CheckSquare,
  ClipboardList,
  Flag,
  Play,
  ShieldAlert,
  User,
} from "lucide-react";
import type { WorkflowStepType } from "@paperclipai/shared";
import {
  TRIGGER_HANDLE_ID,
  type WorkflowFlowNode,
} from "@/lib/workflow-graph";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const STEP_TYPE_META: Record<
  WorkflowStepType,
  { label: string; Icon: typeof Bot }
> = {
  agent_task: { label: "Agent", Icon: Bot },
  approval_gate: { label: "Gate", Icon: CheckSquare },
  human_task: { label: "Human", Icon: User },
  input_form: { label: "Form", Icon: ClipboardList },
};

export const TriggerNode = memo(function TriggerNode({
  data,
  selected,
}: NodeProps<WorkflowFlowNode>) {
  const issueCount = data.issueCount ?? 0;
  const triggerKinds = data.triggerKinds ?? [];

  return (
    <div
      className={cn(
        "min-w-44 rounded-lg border bg-card px-3.5 py-2.5 text-card-foreground shadow-sm transition-colors",
        selected ? "border-primary ring-2 ring-ring/40" : "border-border",
        issueCount > 0 && "border-destructive",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Play className="h-3.5 w-3.5 text-primary" aria-hidden />
          <span>Trigger</span>
        </div>
        {issueCount > 0 ? (
          <Badge variant="destructive" className="h-5 px-1.5 text-xs">
            {issueCount}
          </Badge>
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1 text-xs text-muted-foreground">
        <Badge variant="secondary" className="font-normal">
          Manual
        </Badge>
        {triggerKinds.map((kind) => (
          <Badge key={kind} variant="outline" className="font-normal capitalize">
            {kind}
          </Badge>
        ))}
      </div>
      <Handle
        id={TRIGGER_HANDLE_ID}
        type="source"
        position={Position.Right}
        className="h-2.5 w-2.5 border-2 border-background bg-primary"
      />
    </div>
  );
});

export const StepNode = memo(function StepNode({
  data,
  selected,
}: NodeProps<WorkflowFlowNode>) {
  const step = data.step;
  if (!step) return null;

  const { label: typeLabel, Icon } = STEP_TYPE_META[step.type];
  const issueCount = data.issueCount ?? 0;
  const visits = data.simulationVisits ?? [];

  return (
    <div
      className={cn(
        "w-60 rounded-lg border bg-card text-card-foreground shadow-sm transition-colors",
        selected ? "border-primary ring-2 ring-ring/40" : "border-border",
        issueCount > 0 && "border-destructive",
        visits.length > 0 && "ring-2 ring-primary/60",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="h-2.5 w-2.5 border-2 border-background bg-muted-foreground"
      />

      <div className="space-y-1.5 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Icon className="h-3.5 w-3.5" aria-hidden />
            <span>{typeLabel}</span>
          </div>
          <div className="flex items-center gap-1">
            {visits.length > 0 ? (
              <Badge variant="default" className="h-5 px-1.5 font-mono text-xs">
                {visits.map((v) => `#${v}`).join(",")}
              </Badge>
            ) : null}
            {issueCount > 0 ? (
              <Badge variant="destructive" className="h-5 gap-0.5 px-1.5 text-xs">
                <AlertCircle className="h-3 w-3" aria-hidden />
                {issueCount}
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="truncate text-sm font-semibold text-foreground">
          {step.name || step.key}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span
            className={cn(
              "truncate",
              data.ownerMissing ? "font-medium text-destructive" : "text-muted-foreground",
            )}
          >
            {data.ownerLabel || "Unassigned"}
            {data.ownerMissing ? " (unavailable)" : ""}
          </span>
          {step.externalEffect ? (
            <Badge variant="outline" className="gap-1 text-xs font-normal">
              <ShieldAlert className="h-3 w-3" aria-hidden />
              External
            </Badge>
          ) : null}
        </div>
      </div>

      {step.outcomes.length > 0 ? (
        <div className="divide-y divide-border border-t border-border">
          {step.outcomes.map((outcome) => (
            <div
              key={outcome.key}
              className="relative flex items-center justify-end px-3 py-1.5 text-xs text-muted-foreground"
            >
              <span className="truncate font-mono">{outcome.key}</span>
              <Handle
                id={outcome.key}
                type="source"
                position={Position.Right}
                className="h-2.5 w-2.5 border-2 border-background bg-primary"
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
});

export const EndNode = memo(function EndNode({
  selected,
}: NodeProps<WorkflowFlowNode>) {
  return (
    <div
      className={cn(
        "min-w-28 rounded-lg border bg-card px-3.5 py-2.5 text-card-foreground shadow-sm transition-colors",
        selected ? "border-primary ring-2 ring-ring/40" : "border-border",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="h-2.5 w-2.5 border-2 border-background bg-muted-foreground"
      />
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <Flag className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <span>End</span>
      </div>
    </div>
  );
});

export const WORKFLOW_NODE_TYPES = {
  workflowTrigger: TriggerNode,
  workflowStep: StepNode,
  workflowEnd: EndNode,
};
