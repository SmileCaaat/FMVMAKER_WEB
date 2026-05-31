import type { FmvProject, FmvProjectNode, InventoryItem } from '../types/project';
import { getBlocksForContext, getFlowTarget } from './projectSync';

export type PlayerPhase = 'main' | 'idle' | 'ended';

export interface RuntimeContextNode {
  node: FmvProjectNode;
  blocks: {
    videoBlocks: FmvProjectNode[];
    imageBlocks: FmvProjectNode[];
    textBlocks: FmvProjectNode[];
  };
}

export function resolveEntryNodeId(project: FmvProject): string | null {
  if (project.entryNodeId) return project.entryNodeId;
  const start = project.nodes.find((n) => n.type === 'Start');
  if (!start) return null;
  return getFlowTarget(start.id, project.edges);
}

export function getNodeById(project: FmvProject, id: string | null): FmvProjectNode | null {
  if (!id) return null;
  return project.nodes.find((n) => n.id === id) ?? null;
}

export function buildContextNode(
  project: FmvProject,
  node: FmvProjectNode,
): RuntimeContextNode {
  const blocks = getBlocksForContext(node.id, project.nodes, project.edges);
  return {
    node,
    blocks: {
      videoBlocks: blocks.filter((b) => b.type === 'VideoBlock'),
      imageBlocks: blocks.filter((b) => b.type === 'ImageBlock'),
      textBlocks: blocks.filter((b) => b.type === 'TextBlock'),
    },
  };
}

export function hasIdleLoop(node: FmvProjectNode): boolean {
  const d = node.data as { idleLoopVideo?: string };
  return Boolean(d.idleLoopVideo?.trim());
}

export function getMainVideo(node: FmvProjectNode): string {
  return (node.data as { video?: string }).video ?? '';
}

export function getIdleVideo(node: FmvProjectNode): string {
  return (node.data as { idleLoopVideo?: string }).idleLoopVideo ?? '';
}

export function isLoopingMain(node: FmvProjectNode): boolean {
  if (hasIdleLoop(node)) return false;
  return Boolean((node.data as { isLooping?: boolean }).isLooping);
}

export function shouldShowChoicesOnStart(node: FmvProjectNode, phase: PlayerPhase): boolean {
  if (node.type !== 'VideoContext') return false;
  if (phase === 'idle') return true;
  if (phase === 'main' && isLoopingMain(node)) return true;
  return false;
}

export function shouldShowChoicesOnEnd(node: FmvProjectNode, phase: PlayerPhase): boolean {
  if (node.type !== 'VideoContext') return false;
  if (phase === 'idle') return false;
  if (phase === 'main' && !hasIdleLoop(node) && !isLoopingMain(node)) return true;
  return false;
}

export function resolveNextAfterVideo(
  project: FmvProject,
  node: FmvProjectNode,
): string | null {
  if (node.type === 'End') return null;
  if (node.type === 'Video') {
    const next = (node.data as { nextNodeId?: string }).nextNodeId;
    if (next) return next;
    return getFlowTarget(node.id, project.edges);
  }
  if (node.type === 'VideoContext') {
    return getFlowTarget(node.id, project.edges);
  }
  return getFlowTarget(node.id, project.edges);
}

export function canShowVideoBlock(
  block: FmvProjectNode,
  inventory: Set<string>,
  ownedItems: Map<string, InventoryItem & { wasUsed?: boolean }>,
): boolean {
  const d = block.data as {
    neededItem?: string;
    destinationNodeId?: string;
  };
  if (!d.destinationNodeId) return false;

  if (d.neededItem) {
    if (!inventory.has(d.neededItem)) return false;
    const item = ownedItems.get(d.neededItem);
    if (item && !item.multiUse && item.wasUsed) return false;
  }

  const giving = (block.data as { givingItem?: string }).givingItem;
  if (giving && inventory.has(giving)) {
    const g = ownedItems.get(giving);
    if (g && !g.multiUse) return false;
  }

  return true;
}

export function applyBlockClick(
  block: FmvProjectNode,
  inventory: Set<string>,
  ownedItems: Map<string, InventoryItem & { wasUsed?: boolean }>,
): string | null {
  const d = block.data as {
    destinationNodeId?: string;
    neededItem?: string;
    givingItem?: string;
  };
  if (!d.destinationNodeId) return null;

  if (d.neededItem && inventory.has(d.neededItem)) {
    const item = ownedItems.get(d.neededItem);
    if (item && (item.multiUse || !item.wasUsed)) {
      item.wasUsed = true;
    }
  }

  return d.destinationNodeId;
}

export function filterOverlayBlocks(
  blocks: FmvProjectNode[],
  phase: PlayerPhase,
  kind: 'ImageBlock' | 'TextBlock',
): FmvProjectNode[] {
  return blocks.filter((b) => {
    if (b.type !== kind) return false;
    const timing = (b.data as { showTiming?: string }).showTiming ?? 'onStart';
    if (timing === 'always') return true;
    if (timing === 'onStart' && phase === 'main') return true;
    if (timing === 'onIdle' && phase === 'idle') return true;
    return false;
  });
}
