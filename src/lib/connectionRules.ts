import type { Connection } from '@xyflow/react';
import type { Node } from '@xyflow/react';
import type { FmvNodeType } from '../types/project';

export function isValidConnection(connection: Connection, nodes: Node[]): boolean {
  const source = nodes.find((n) => n.id === connection.source);
  const target = nodes.find((n) => n.id === connection.target);
  if (!source || !target) return false;
  if (source.type === 'Comment' || target.type === 'Comment') return false;

  const sh = connection.sourceHandle;
  const th = connection.targetHandle;

  if (sh === 'block-out' && th === 'block-in') {
    return false;
  }
  if (sh === 'flow-out' && th === 'flow-in') {
    if (source.type === 'Start') {
      return target.type === 'Video' || target.type === 'VideoContext' || target.type === 'Image' || target.type === 'ImageContext';
    }
    if (
      source.type === 'VideoBlock' ||
      source.type === 'ImageBlock' ||
      source.type === 'TextBlock' ||
      source.type === 'HotspotBlock' ||
      source.type === 'MediaToggleBlock'
    ) {
      return false;
    }
    return target.type !== 'Start';
  }
  return false;
}

export function buildFlowConnection(
  fromNodeId: string,
  fromHandleId: string | null | undefined,
  toNodeId: string,
): Connection | null {
  if (fromHandleId === 'flow-out') {
    return {
      source: fromNodeId,
      target: toNodeId,
      sourceHandle: 'flow-out',
      targetHandle: 'flow-in',
    };
  }
  if (fromHandleId === 'flow-in') {
    return {
      source: toNodeId,
      target: fromNodeId,
      sourceHandle: 'flow-out',
      targetHandle: 'flow-in',
    };
  }
  return null;
}

export function getValidTargetNodes(
  nodes: Node[],
  fromNodeId: string,
  fromHandleId: string | null | undefined,
): Node[] {
  return nodes.filter((target) => {
    if (target.id === fromNodeId) return false;
    const connection = buildFlowConnection(fromNodeId, fromHandleId, target.id);
    if (!connection) return false;
    return isValidConnection(connection, nodes);
  });
}

const CREATABLE_TYPES: FmvNodeType[] = [
  'Video',
  'VideoContext',
  'Image',
  'ImageContext',
  'LiveAnalytics',
  'End',
  'Failed',
];

export function getCreatableNodeTypes(
  nodes: Node[],
  fromNodeId: string,
  fromHandleId: string | null | undefined,
): FmvNodeType[] {
  return CREATABLE_TYPES.filter((type) => {
    const synthetic: Node = { id: '__new__', type, position: { x: 0, y: 0 }, data: {} };
    const connection = buildFlowConnection(fromNodeId, fromHandleId, '__new__');
    if (!connection) return false;
    return isValidConnection(connection, [...nodes, synthetic]);
  });
}

export function getNodeDisplayName(node: Node): string {
  const label = node.data?.label as string | undefined;
  const title = node.data?.title as string | undefined;
  return label || title || node.type || node.id;
}

export function edgeExists(edges: { source: string; target: string; sourceHandle?: string | null }[], connection: Connection): boolean {
  return edges.some(
    (e) =>
      e.source === connection.source &&
      e.target === connection.target &&
      (e.sourceHandle ?? 'flow-out') === (connection.sourceHandle ?? 'flow-out'),
  );
}

export const CREATABLE_LABELS: Record<FmvNodeType, string> = {
  Start: 'Start',
  End: 'End',
  Failed: 'Failed',
  Video: 'Video',
  VideoContext: 'Context',
  Image: 'Image',
  ImageContext: 'ImgCtx',
  VideoBlock: 'Block',
  ImageBlock: 'ImgBlk',
  TextBlock: 'Text',
  HotspotBlock: 'Hotspot',
  MediaToggleBlock: 'Toggle',
  Comment: 'Comment',
  LiveAnalytics: '统计',
};
