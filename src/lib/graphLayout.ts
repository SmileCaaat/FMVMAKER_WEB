import type { Node } from '@xyflow/react';
import { createNodeId } from '../types/project';

const NODE_SIZE_ESTIMATE: Record<string, { w: number; h: number }> = {
  Start: { w: 160, h: 72 },
  End: { w: 160, h: 72 },
  Failed: { w: 180, h: 120 },
  Video: { w: 180, h: 140 },
  VideoContext: { w: 240, h: 160 },
  Image: { w: 180, h: 140 },
  ImageContext: { w: 240, h: 160 },
  HotspotBlock: { w: 160, h: 80 },
  VideoBlock: { w: 160, h: 80 },
  ImageBlock: { w: 180, h: 120 },
  TextBlock: { w: 160, h: 80 },
  Comment: { w: 200, h: 120 },
  LiveAnalytics: { w: 200, h: 100 },
};

export const COMMENT_PADDING = { left: 24, top: 36, right: 24, bottom: 24 };

function getNodeSize(node: Node): { w: number; h: number } {
  if (node.type === 'Comment') {
    const w = Number(node.style?.width ?? node.width ?? 200);
    const h = Number(node.style?.height ?? node.height ?? 120);
    return { w, h };
  }
  if (node.measured?.width && node.measured?.height) {
    return { w: node.measured.width, h: node.measured.height };
  }
  return NODE_SIZE_ESTIMATE[node.type ?? 'Video'] ?? { w: 180, h: 80 };
}

export function computeSelectionBounds(nodes: Node[], nodeIds: Set<string>) {
  const targets = nodes.filter((n) => nodeIds.has(n.id) && n.type !== 'Comment');
  if (targets.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of targets) {
    const { w, h } = getNodeSize(node);
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + w);
    maxY = Math.max(maxY, node.position.y + h);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function wrapSelectionWithComment(nodes: Node[], selectedIds: Set<string>): Node[] {
  const bounds = computeSelectionBounds(nodes, selectedIds);
  if (!bounds) return nodes;

  const commentNode: Node = {
    id: createNodeId('Comment'),
    type: 'Comment',
    position: {
      x: bounds.x - COMMENT_PADDING.left,
      y: bounds.y - COMMENT_PADDING.top,
    },
    data: { text: '注释', label: '注释' },
    style: {
      width: bounds.width + COMMENT_PADDING.left + COMMENT_PADDING.right,
      height: bounds.height + COMMENT_PADDING.top + COMMENT_PADDING.bottom,
    },
    zIndex: -1,
    selectable: true,
    draggable: true,
    connectable: false,
  };

  return [commentNode, ...nodes];
}

export function alignNodesTop(nodes: Node[], selectedIds: Set<string>): Node[] {
  const targets = nodes.filter((n) => selectedIds.has(n.id) && n.type !== 'Comment');
  if (targets.length < 2) return nodes;

  const minY = Math.min(...targets.map((n) => n.position.y));
  return nodes.map((n) =>
    selectedIds.has(n.id) && n.type !== 'Comment'
      ? { ...n, position: { ...n.position, y: minY } }
      : n,
  );
}

export function getLayoutTargetIds(nodes: Node[], primaryId: string | null): Set<string> {
  const selected = nodes.filter((n) => n.selected && n.type !== 'Comment');
  if (selected.length > 0) return new Set(selected.map((n) => n.id));
  if (!primaryId) return new Set();
  const node = nodes.find((n) => n.id === primaryId);
  return node && node.type !== 'Comment' ? new Set([node.id]) : new Set();
}
