import { z } from "zod";

export const WORKFLOW_LAYOUT_VERSION = 1;
export const WORKFLOW_LAYOUT_MAX_NODES = 500;
export const WORKFLOW_LAYOUT_COORD_MIN = -100_000;
export const WORKFLOW_LAYOUT_COORD_MAX = 100_000;

const finiteCoordSchema = z
  .number()
  .finite()
  .min(WORKFLOW_LAYOUT_COORD_MIN)
  .max(WORKFLOW_LAYOUT_COORD_MAX);

export const workflowNodePositionSchema = z
  .object({
    x: finiteCoordSchema,
    y: finiteCoordSchema,
  })
  .strict();

export const workflowViewportSchema = z
  .object({
    x: finiteCoordSchema,
    y: finiteCoordSchema,
    zoom: z.number().finite().positive().max(100),
  })
  .strict();

export const workflowLayoutSchema = z
  .object({
    layoutVersion: z.literal(WORKFLOW_LAYOUT_VERSION),
    nodes: z
      .record(z.string().trim().min(1).max(128), workflowNodePositionSchema)
      .refine((nodes) => Object.keys(nodes).length <= WORKFLOW_LAYOUT_MAX_NODES, {
        message: `Layout supports at most ${WORKFLOW_LAYOUT_MAX_NODES} nodes`,
      }),
    viewport: workflowViewportSchema.optional(),
  })
  .strict();

export type WorkflowNodePosition = z.infer<typeof workflowNodePositionSchema>;
export type WorkflowViewport = z.infer<typeof workflowViewportSchema>;
export type WorkflowLayout = z.infer<typeof workflowLayoutSchema>;

export function pruneWorkflowLayoutNodes(
  layout: WorkflowLayout,
  validStepKeys: Iterable<string>,
): WorkflowLayout {
  const allowed = new Set<string>(["trigger", "end", ...validStepKeys]);
  const nodes: Record<string, WorkflowNodePosition> = {};
  for (const [nodeId, position] of Object.entries(layout.nodes)) {
    if (allowed.has(nodeId)) {
      nodes[nodeId] = position;
    }
  }
  return {
    layoutVersion: layout.layoutVersion,
    nodes,
    ...(layout.viewport ? { viewport: layout.viewport } : {}),
  };
}
