import { useCallback } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  isValidEditorConnection,
  type WorkflowFlowEdge,
  type WorkflowFlowNode,
} from "@/lib/workflow-graph";
import { WORKFLOW_NODE_TYPES } from "./WorkflowNodes";

interface WorkflowCanvasProps {
  nodes: WorkflowFlowNode[];
  edges: WorkflowFlowEdge[];
  readOnly?: boolean;
  onSelectNode?: (nodeId: string | null) => void;
  onConnectEdge?: (connection: Connection) => void;
  onDeleteEdge?: (edge: WorkflowFlowEdge) => void;
  onMoveNode?: (nodeId: string, position: { x: number; y: number }) => void;
}

export function WorkflowCanvas({
  nodes,
  edges,
  readOnly = false,
  onSelectNode,
  onConnectEdge,
  onDeleteEdge,
  onMoveNode,
}: WorkflowCanvasProps) {
  const isValidConnection = useCallback(
    (connection: Connection | Edge) =>
      !readOnly && isValidEditorConnection(connection, edges),
    [edges, readOnly],
  );

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: Node) => {
      if (readOnly || !onMoveNode) return;
      onMoveNode(node.id, {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
      });
    },
    [onMoveNode, readOnly],
  );

  const handleEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      if (readOnly || !onDeleteEdge) return;
      for (const edge of deleted) {
        onDeleteEdge(edge as WorkflowFlowEdge);
      }
    },
    [onDeleteEdge, readOnly],
  );

  return (
    <div className="h-full w-full bg-background">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={WORKFLOW_NODE_TYPES}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        isValidConnection={isValidConnection}
        onConnect={(connection) => {
          if (!readOnly && onConnectEdge) onConnectEdge(connection);
        }}
        onNodeDragStop={handleNodeDragStop}
        onEdgesDelete={handleEdgesDelete}
        onNodeClick={(_event, node) => onSelectNode?.(node.id)}
        onPaneClick={() => onSelectNode?.(null)}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} size={1} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable />
      </ReactFlow>
    </div>
  );
}
