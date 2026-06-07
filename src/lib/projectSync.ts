import type { Edge, Node } from '@xyflow/react';
import type {
  ContextEmbeddedBlock,
  FmvNodeType,
  FmvProject,
  FmvProjectEdge,
  FmvProjectNode,
  VideoContextNodeData,
  ImageContextNodeData,
} from '../types/project';
import { isFlowContextType } from './contextNodeTypes';

const BLOCK_TYPES = new Set<FmvNodeType>([
  'VideoBlock',
  'ImageBlock',
  'TextBlock',
  'HotspotBlock',
  'MediaToggleBlock',
]);

export function projectToFlow(project: FmvProject): { nodes: Node[]; edges: Edge[] } {
  const blockIdsToAbsorb = new Set<string>();
  const contextBlocks = new Map<string, ContextEmbeddedBlock[]>();

  for (const edge of project.edges) {
    if (edge.targetHandle !== 'block-in') continue;
    const blockNode = project.nodes.find((n) => n.id === edge.source);
    const contextNode = project.nodes.find((n) => n.id === edge.target);
    if (!blockNode || !isFlowContextType(contextNode?.type) || !BLOCK_TYPES.has(blockNode.type)) continue;

    blockIdsToAbsorb.add(blockNode.id);
    const list = contextBlocks.get(contextNode.id) ?? [];
    list.push({
      id: blockNode.id,
      type: blockNode.type as ContextEmbeddedBlock['type'],
      data: blockNode.data as ContextEmbeddedBlock['data'],
    });
    contextBlocks.set(contextNode.id, list);
  }

  const nodes: Node[] = project.nodes
    .filter((n) => !blockIdsToAbsorb.has(n.id))
    .map((n) => {
      const data: Record<string, unknown> = { ...n.data, nodeType: n.type, label: getNodeLabel(n) };
      if (isFlowContextType(n.type)) {
        data.blocks = contextBlocks.get(n.id) ?? [];
      }
      return {
        id: n.id,
        type: n.type,
        position: n.position,
        data,
      };
    });

  const edges: Edge[] = project.edges
    .filter((e) => !blockIdsToAbsorb.has(e.source))
    .map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
    }));

  return { nodes, edges };
}

export function flowToProject(
  projectName: string,
  inventory: FmvProject['inventory'],
  variables: FmvProject['variables'],
  nodes: Node[],
  edges: Edge[],
  buttonStylePresets?: FmvProject['buttonStylePresets'],
  buttonClickSound?: string,
  buttonClickSoundVolume?: number,
  transitionMode?: FmvProject['transitionMode'],
  transitionDurationMs?: number,
  internalTransitionMode?: FmvProject['internalTransitionMode'],
  internalTransitionDurationMs?: number,
  liveSession?: FmvProject['liveSession'],
): FmvProject {
  const fmvNodes: FmvProjectNode[] = [];
  const blockInEdgesFromFlow = edges.filter((e) => e.targetHandle === 'block-in');
  const fmvEdges: FmvProjectEdge[] = edges
    .filter((e) => e.targetHandle !== 'block-in')
    .map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
    }));
  const expandedBlockIds = new Set<string>();

  for (const n of nodes) {
    const raw = n.data as (VideoContextNodeData | ImageContextNodeData) & {
      blocks?: ContextEmbeddedBlock[];
      nodeType?: string;
      label?: string;
    };
    const { blocks, nodeType, label, ...rest } = raw;
    void nodeType;
    void label;

    fmvNodes.push({
      id: n.id,
      type: n.type as FmvNodeType,
      position: n.position,
      data: rest,
    });

    if (isFlowContextType(n.type) && blocks?.length) {
      let offsetY = n.position.y + 100;
      for (const block of blocks) {
        expandedBlockIds.add(block.id);
        fmvNodes.push({
          id: block.id,
          type: block.type,
          position: { x: n.position.x + 24, y: offsetY },
          data: block.data,
        });
        fmvEdges.push({
          id: `edge_${block.id}_${n.id}`,
          source: block.id,
          target: n.id,
          sourceHandle: 'block-out',
          targetHandle: 'block-in',
        });
        offsetY += 72;
      }
    }
  }

  for (const edge of blockInEdgesFromFlow) {
    if (expandedBlockIds.has(edge.source)) continue;
    const blockNode = nodes.find((node) => node.id === edge.source);
    if (blockNode && BLOCK_TYPES.has(blockNode.type as FmvNodeType) && !fmvNodes.some((node) => node.id === blockNode.id)) {
      fmvNodes.push({
        id: blockNode.id,
        type: blockNode.type as FmvNodeType,
        position: blockNode.position,
        data: blockNode.data as FmvProjectNode['data'],
      });
    }
    if (!fmvEdges.some((e) => e.id === edge.id)) {
      fmvEdges.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle ?? 'block-out',
        targetHandle: 'block-in',
      });
    }
  }

  const startNode = fmvNodes.find((node) => node.type === 'Start');
  let entryNodeId = (startNode?.data as { entryNodeId?: string }).entryNodeId ?? '';

  if (!entryNodeId && startNode) {
    const startEdge = fmvEdges.find((e) => e.source === startNode.id && e.sourceHandle !== 'block-out');
    entryNodeId = startEdge?.target ?? '';
  }

  syncFlowNextIds(fmvNodes, fmvEdges);
  syncBlockDestinations(fmvNodes, fmvEdges);

  if (startNode) {
    (startNode.data as { entryNodeId?: string }).entryNodeId = entryNodeId;
  }

  const defaultClickSound = buttonClickSound?.trim();

  return {
    version: '0.1.0',
    projectName,
    entryNodeId,
    nodes: fmvNodes,
    edges: fmvEdges,
    inventory,
    variables: variables?.length ? variables : undefined,
    buttonStylePresets,
    transitionMode: transitionMode ?? 'fadeBlack',
    transitionDurationMs: transitionDurationMs ?? 400,
    internalTransitionMode: internalTransitionMode ?? 'crossfade',
    internalTransitionDurationMs: internalTransitionDurationMs ?? 300,
    ...(liveSession ? { liveSession } : {}),
    ...(defaultClickSound
      ? {
          buttonClickSound: defaultClickSound,
          buttonClickSoundVolume: Math.min(1, Math.max(0, buttonClickSoundVolume ?? 1)),
        }
      : {}),
  };
}

function syncFlowNextIds(nodes: FmvProjectNode[], edges: FmvProjectEdge[]) {
  for (const node of nodes) {
    if (node.type !== 'Video' && node.type !== 'Image') continue;
    const out = edges.find((e) => e.source === node.id && e.sourceHandle === 'flow-out');
    (node.data as { nextNodeId?: string }).nextNodeId = out?.target ?? '';
  }
}

function syncBlockDestinations(nodes: FmvProjectNode[], edges: FmvProjectEdge[]) {
  for (const node of nodes) {
    if (node.type !== 'VideoBlock' && node.type !== 'HotspotBlock') continue;
    const data = node.data as { destinationNodeId?: string };
    if (data.destinationNodeId) continue;
    const out = edges.find((e) => e.source === node.id && e.sourceHandle === 'flow-out');
    if (out) data.destinationNodeId = out.target;
  }
}

function getNodeLabel(n: FmvProjectNode): string {
  const d = n.data as Record<string, unknown>;
  if (n.type === 'Comment') {
    const text = typeof d.text === 'string' ? d.text : '';
    return text ? text.slice(0, 20) : '注释';
  }
  if (typeof d.title === 'string' && d.title) return d.title;
  if (typeof d.label === 'string' && d.label) return d.label;
  if (typeof d.decisionText === 'string' && d.decisionText) return d.decisionText;
  if (typeof d.text === 'string' && d.text) return d.text.slice(0, 20);
  return n.type;
}

export function getBlocksForContext(
  contextId: string,
  nodes: FmvProjectNode[],
  edges: FmvProjectEdge[],
): FmvProjectNode[] {
  const blockIds = edges
    .filter((e) => e.target === contextId && e.targetHandle === 'block-in')
    .map((e) => e.source);
  return nodes.filter((n) => blockIds.includes(n.id));
}

export function getFlowTarget(nodeId: string, edges: FmvProjectEdge[]): string | null {
  const edge = edges.find((e) => e.source === nodeId && e.sourceHandle === 'flow-out');
  return edge?.target ?? null;
}
