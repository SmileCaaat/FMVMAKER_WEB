import type { Edge, Node } from '@xyflow/react';
import { addEdge } from '@xyflow/react';
import { cloneEmbeddedBlocks } from './contextBlocks';
import { cloneAudioBlocks } from './audioBlocks';
import { edgeExists, isValidConnection } from './connectionRules';
import type { FmvNodeType, VideoContextNodeData, AudioEmbeddedBlock } from '../types/project';
import { createNodeId } from '../types/project';

export interface GraphSnapshot {
  nodes: Node[];
  edges: Edge[];
}

export interface ClipboardPayload {
  nodes: Node[];
  edges: Edge[];
}

function cloneNodeData(node: Node): Record<string, unknown> {
  const data = { ...node.data };
  if (node.type === 'VideoContext') {
    const ctx = data as VideoContextNodeData;
    if (ctx.blocks?.length) {
      (data as VideoContextNodeData).blocks = cloneEmbeddedBlocks(ctx.blocks);
    }
  }
  const audioBlocks = (data as { audioBlocks?: AudioEmbeddedBlock[] }).audioBlocks;
  if (audioBlocks?.length) {
    (data as { audioBlocks?: AudioEmbeddedBlock[] }).audioBlocks = cloneAudioBlocks(audioBlocks);
  }
  return data;
}

export function getSelectedNodes(nodes: Node[]): Node[] {
  const selected = nodes.filter((n) => n.selected);
  if (selected.length > 0) return selected;
  return [];
}

export function getTargetNodes(nodes: Node[], primaryId: string | null): Node[] {
  const selected = getSelectedNodes(nodes);
  if (selected.length > 0) return selected;
  if (!primaryId) return [];
  const node = nodes.find((n) => n.id === primaryId);
  return node ? [node] : [];
}

export function markSelection(nodes: Node[], ids: Set<string>): Node[] {
  return nodes.map((n) => ({ ...n, selected: ids.has(n.id) }));
}

export function selectAllNodes(nodes: Node[]): Node[] {
  return nodes.map((n) => ({ ...n, selected: true }));
}

export function clearSelection(nodes: Node[]): Node[] {
  return nodes.map((n) => ({ ...n, selected: false }));
}

export function disconnectNodes(nodeIds: Set<string>, edges: Edge[]): Edge[] {
  return edges.filter((e) => !nodeIds.has(e.source) && !nodeIds.has(e.target));
}

export function deleteNodes(nodeIds: Set<string>, nodes: Node[], edges: Edge[]): GraphSnapshot {
  return {
    nodes: nodes.filter((n) => !nodeIds.has(n.id)).map((n) => ({ ...n, selected: false })),
    edges: edges.filter((e) => !nodeIds.has(e.source) && !nodeIds.has(e.target)),
  };
}

export function deleteNodesWithReconnect(nodeIds: Set<string>, nodes: Node[], edges: Edge[]): GraphSnapshot {
  let nextEdges = edges.filter((e) => !nodeIds.has(e.source) && !nodeIds.has(e.target));
  const remainingNodes = nodes.filter((n) => !nodeIds.has(n.id));

  for (const nodeId of nodeIds) {
    const incoming = edges.filter((e) => e.target === nodeId && (e.targetHandle ?? 'flow-in') === 'flow-in');
    const outgoing = edges.filter((e) => e.source === nodeId && (e.sourceHandle ?? 'flow-out') === 'flow-out');

    for (const inEdge of incoming) {
      for (const outEdge of outgoing) {
        const connection = {
          source: inEdge.source,
          target: outEdge.target,
          sourceHandle: inEdge.sourceHandle ?? 'flow-out',
          targetHandle: outEdge.targetHandle ?? 'flow-in',
        };
        if (!isValidConnection(connection, remainingNodes)) continue;
        if (edgeExists(nextEdges, connection)) continue;
        nextEdges = addEdge({ ...connection, id: `edge_${crypto.randomUUID().slice(0, 8)}` }, nextEdges);
      }
    }
  }

  return {
    nodes: remainingNodes.map((n) => ({ ...n, selected: false })),
    edges: nextEdges,
  };
}

export function copyNodesToClipboard(targetNodes: Node[], allEdges: Edge[]): ClipboardPayload | null {
  if (targetNodes.length === 0) return null;
  const idSet = new Set(targetNodes.map((n) => n.id));
  const internalEdges = allEdges.filter((e) => idSet.has(e.source) && idSet.has(e.target));
  return {
    nodes: targetNodes.map((n) => ({
      ...n,
      data: cloneNodeData(n),
      selected: false,
    })),
    edges: internalEdges.map((e) => ({ ...e })),
  };
}

export function pasteClipboard(
  clipboard: ClipboardPayload,
  existingNodes: Node[],
  existingEdges: Edge[],
  anchor?: { x: number; y: number },
): GraphSnapshot {
  const idMap = new Map<string, string>();
  for (const node of clipboard.nodes) {
    idMap.set(node.id, createNodeId(node.type as FmvNodeType));
  }

  const minX = Math.min(...clipboard.nodes.map((n) => n.position.x));
  const minY = Math.min(...clipboard.nodes.map((n) => n.position.y));
  const offset = anchor
    ? { x: anchor.x - minX, y: anchor.y - minY }
    : { x: 40, y: 40 };

  const pastedNodes: Node[] = clipboard.nodes.map((node) => {
    const newId = idMap.get(node.id)!;
    return {
      ...node,
      id: newId,
      position: anchor
        ? { x: node.position.x + offset.x, y: node.position.y + offset.y }
        : { x: node.position.x + offset.x, y: node.position.y + offset.y },
      selected: true,
      data: {
        ...cloneNodeData(node),
        label: `${node.data.label ?? node.type} 副本`,
      },
    };
  });

  const pastedEdges = clipboard.edges.map((edge) => ({
    ...edge,
    id: `edge_${crypto.randomUUID().slice(0, 8)}`,
    source: idMap.get(edge.source)!,
    target: idMap.get(edge.target)!,
  }));

  const cleared = clearSelection(existingNodes);
  return {
    nodes: [...cleared.map((n) => ({ ...n, selected: false })), ...pastedNodes],
    edges: [...existingEdges, ...pastedEdges],
  };
}

export function duplicateNodesInPlace(targetNodes: Node[], nodes: Node[], edges: Edge[]): GraphSnapshot {
  const clipboard = copyNodesToClipboard(targetNodes, edges);
  if (!clipboard) return { nodes, edges };
  const anchor = {
    x: Math.min(...targetNodes.map((n) => n.position.x)) + 40,
    y: Math.min(...targetNodes.map((n) => n.position.y)) + 40,
  };
  return pasteClipboard(clipboard, nodes, edges, anchor);
}

export function nodeHasConnections(nodeId: string, edges: Edge[]): boolean {
  return edges.some((e) => e.source === nodeId || e.target === nodeId);
}
