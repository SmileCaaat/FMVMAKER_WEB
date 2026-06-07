import type { ContextEmbeddedBlock, FmvProject, FmvProjectNode, IdleLoopMode, InventoryItem } from '../types/project';
import { getBlocksForContext, getFlowTarget } from './projectSync';
import { isFlowContextType, isImagePageNodeType } from './contextNodeTypes';
import { getBlockVariableConditions, satisfiesVariableConditions } from './variableRuntime';

export type PlayerPhase = 'main' | 'idle' | 'ended';

export type ShowTiming = 'onStart' | 'onIdle' | 'always';

/** 叠加层 / 内嵌音频的显示时机上下文 */
export interface ShowTimingContext {
  phase: PlayerPhase;
  /** 选项按钮 / 热区是否已显示（分支交互阶段） */
  showChoices: boolean;
}

/**
 * onStart：主视频阶段且尚未进入分支 UI
 * onIdle：idle 微动阶段，或主视频结束 / 循环主视频 / ImageContext 已显示分支 UI
 * always：始终显示
 */
export function matchesShowTiming(
  timing: ShowTiming | string | undefined,
  ctx: ShowTimingContext,
): boolean {
  const t = timing ?? 'onStart';
  if (t === 'always') return true;
  const inMainPlayback = ctx.phase === 'main' && !ctx.showChoices;
  const inBranchPhase = ctx.phase === 'idle' || (ctx.phase === 'main' && ctx.showChoices);
  if (t === 'onStart') return inMainPlayback;
  if (t === 'onIdle') return inBranchPhase;
  return false;
}

export interface RuntimeContextNode {
  node: FmvProjectNode;
  blocks: {
    videoBlocks: FmvProjectNode[];
    imageBlocks: FmvProjectNode[];
    textBlocks: FmvProjectNode[];
    hotspotBlocks: FmvProjectNode[];
    mediaToggleBlocks: FmvProjectNode[];
  };
}

export function resolveEntryNodeId(project: FmvProject): string | null {
  if (project.entryNodeId) return project.entryNodeId;
  const start = project.nodes.find((n) => n.type === 'Start');
  if (!start) return null;
  return getFlowTarget(start.id, project.edges);
}

const PREVIEW_BLOCK_TYPES = new Set([
  'VideoBlock',
  'ImageBlock',
  'TextBlock',
  'HotspotBlock',
  'MediaToggleBlock',
]);

/** 编辑器「从当前预览」：将右键节点解析为可播放的起点（子块 → 所属 Context） */
export function resolvePreviewStartNodeId(project: FmvProject, nodeId: string): string | null {
  const node = getNodeById(project, nodeId);
  if (!node) return null;
  if (node.type === 'Comment') return null;

  if (node.type === 'Start') {
    return resolveEntryNodeId(project);
  }

  if (PREVIEW_BLOCK_TYPES.has(node.type)) {
    const parentEdge = project.edges.find((e) => e.source === nodeId && e.targetHandle === 'block-in');
    if (!parentEdge) return null;
    const parent = getNodeById(project, parentEdge.target);
    if (!parent || !isFlowContextType(parent.type)) return null;
    return parent.id;
  }

  return nodeId;
}

export function canPreviewFromNode(project: FmvProject, nodeId: string): boolean {
  return resolvePreviewStartNodeId(project, nodeId) !== null;
}

export function getNodeById(project: FmvProject, id: string | null): FmvProjectNode | null {
  if (!id) return null;
  return project.nodes.find((n) => n.id === id) ?? null;
}

function contextBlocksFromNodeData(node: FmvProjectNode): FmvProjectNode[] {
  const embedded = (node.data as { blocks?: ContextEmbeddedBlock[] }).blocks;
  if (!embedded?.length) return [];
  return embedded.map(
    (block) =>
      ({
        id: block.id,
        type: block.type,
        position: { x: 0, y: 0 },
        data: block.data,
      }) as FmvProjectNode,
  );
}

export function buildContextNode(
  project: FmvProject,
  node: FmvProjectNode,
  embeddedBlocks?: ContextEmbeddedBlock[],
): RuntimeContextNode {
  let blocks = getBlocksForContext(node.id, project.nodes, project.edges);
  const fromNodeData = contextBlocksFromNodeData(node);
  if (blocks.length === 0) {
    blocks = fromNodeData;
  } else if (fromNodeData.length) {
    const ids = new Set(blocks.map((b) => b.id));
    for (const block of fromNodeData) {
      if (!ids.has(block.id)) blocks.push(block);
    }
  }
  if (blocks.length === 0 && embeddedBlocks?.length) {
    blocks = embeddedBlocks.map(
      (block) =>
        ({
          id: block.id,
          type: block.type,
          position: { x: 0, y: 0 },
          data: block.data,
        }) as FmvProjectNode,
    );
  }
  return {
    node,
    blocks: {
      videoBlocks: blocks.filter((b) => b.type === 'VideoBlock'),
      imageBlocks: blocks.filter((b) => b.type === 'ImageBlock'),
      textBlocks: blocks.filter((b) => b.type === 'TextBlock'),
      hotspotBlocks: blocks.filter((b) => b.type === 'HotspotBlock'),
      mediaToggleBlocks: blocks.filter((b) => b.type === 'MediaToggleBlock'),
    },
  };
}

export function contextHasInteractiveBlocks(ctx: RuntimeContextNode): boolean {
  const hasDest = (b: FmvProjectNode) => Boolean((b.data as { destinationNodeId?: string }).destinationNodeId?.trim());
  return ctx.blocks.videoBlocks.some(hasDest) || ctx.blocks.hotspotBlocks.some(hasDest);
}

export function hasIdleLoop(node: FmvProjectNode): boolean {
  if (node.type !== 'VideoContext') return false;
  const d = node.data as { idleLoopVideo?: string };
  return Boolean(d.idleLoopVideo?.trim());
}

export function getMainVideo(node: FmvProjectNode): string {
  return (node.data as { video?: string }).video ?? '';
}

export function getIdleVideo(node: FmvProjectNode): string {
  return (node.data as { idleLoopVideo?: string }).idleLoopVideo ?? '';
}

export function getIdleLoopMode(node: FmvProjectNode): IdleLoopMode {
  if (node.type !== 'VideoContext') return 'loop';
  return (node.data as { idleLoopMode?: IdleLoopMode }).idleLoopMode ?? 'loop';
}

/** idle 微动视频是否循环；lastFrame 模式下播一次后停在最后一帧 */
export function isIdleVideoLooping(node: FmvProjectNode): boolean {
  return getIdleLoopMode(node) !== 'lastFrame';
}

/** 未配置微动视频时，lastFrame 表示主视频播完后停在最后一帧再出选项/热区 */
export function shouldHoldMainVideoLastFrame(node: FmvProjectNode): boolean {
  if (node.type !== 'VideoContext') return false;
  if (hasIdleLoop(node)) return false;
  return getIdleLoopMode(node) === 'lastFrame';
}

export function isLoopingMain(node: FmvProjectNode): boolean {
  if (node.type !== 'VideoContext') return false;
  if (hasIdleLoop(node)) return false;
  return Boolean((node.data as { isLooping?: boolean }).isLooping);
}

export function shouldShowChoicesOnStart(
  node: FmvProjectNode,
  phase: PlayerPhase,
  hasInteractiveBlocks = false,
): boolean {
  if (node.type === 'ImageContext') return phase === 'main' && hasInteractiveBlocks;
  if (node.type !== 'VideoContext') return false;
  if (phase === 'idle') return true;
  if (phase === 'main' && isLoopingMain(node)) return true;
  return false;
}

export function resolveBranchUiVisible(
  node: FmvProjectNode,
  phase: PlayerPhase,
  endChoicesRevealed: boolean,
  hasInteractiveBlocks: boolean,
): boolean {
  if (!isFlowContextType(node.type)) return false;
  if (shouldShowChoicesOnStart(node, phase, hasInteractiveBlocks)) return true;
  if (endChoicesRevealed && node.type === 'VideoContext') return true;
  return false;
}

export function buildShowTimingContext(
  node: FmvProjectNode,
  phase: PlayerPhase,
  endChoicesRevealed: boolean,
  project: FmvProject,
  embeddedBlocks?: ContextEmbeddedBlock[],
): ShowTimingContext {
  const ctx = buildContextNode(project, node, embeddedBlocks);
  const showChoices = resolveBranchUiVisible(
    node,
    phase,
    endChoicesRevealed,
    contextHasInteractiveBlocks(ctx),
  );
  return { phase, showChoices };
}

export function shouldShowChoicesOnEnd(node: FmvProjectNode, phase: PlayerPhase): boolean {
  if (node.type === 'ImageContext') return false;
  if (node.type !== 'VideoContext') return false;
  if (phase === 'idle') return false;
  if (phase === 'main' && !hasIdleLoop(node) && !isLoopingMain(node)) return true;
  return false;
}

export function resolveNextAfterVideo(
  project: FmvProject,
  node: FmvProjectNode,
): string | null {
  if (node.type === 'End' || node.type === 'Failed') return null;
  if (node.type === 'Video') {
    const next = (node.data as { nextNodeId?: string }).nextNodeId;
    if (next) return next;
    return getFlowTarget(node.id, project.edges);
  }
  if (node.type === 'Image' || node.type === 'LiveAnalytics') {
    const next = (node.data as { nextNodeId?: string }).nextNodeId;
    if (next) return next;
    return getFlowTarget(node.id, project.edges);
  }
  if (isFlowContextType(node.type)) {
    return getFlowTarget(node.id, project.edges);
  }
  return getFlowTarget(node.id, project.edges);
}

export function canShowInteractiveBlock(
  block: FmvProjectNode,
  inventory: Set<string>,
  ownedItems: Map<string, InventoryItem & { wasUsed?: boolean }>,
  variables?: Map<string, number>,
): boolean {
  if (block.type !== 'VideoBlock' && block.type !== 'HotspotBlock') return false;
  if (!canShowVideoBlock(block, inventory, ownedItems)) return false;
  if (variables && !satisfiesVariableConditions(getBlockVariableConditions(block), variables)) {
    return false;
  }
  return true;
}

export function canShowMediaToggleBlock(
  block: FmvProjectNode,
  variables?: Map<string, number>,
): boolean {
  if (block.type !== 'MediaToggleBlock') return false;
  if (variables && !satisfiesVariableConditions(getBlockVariableConditions(block), variables)) {
    return false;
  }
  return true;
}

export function hasMediaToggleMedia(block: FmvProjectNode): boolean {
  if (block.type !== 'MediaToggleBlock') return false;
  return Boolean((block.data as { mediaPath?: string }).mediaPath?.trim());
}

export function filterMediaToggleBlocks(
  blocks: FmvProjectNode[],
  ctx: ShowTimingContext,
  variables?: Map<string, number>,
): FmvProjectNode[] {
  return blocks.filter((b) => {
    if (!canShowMediaToggleBlock(b, variables)) return false;
    const timing = (b.data as { showTiming?: ShowTiming }).showTiming ?? 'onIdle';
    return matchesShowTiming(timing, ctx);
  });
}

/** @deprecated use canShowInteractiveBlock */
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
  ctx: ShowTimingContext,
  kind: 'ImageBlock' | 'TextBlock',
): FmvProjectNode[] {
  return blocks.filter((b) => {
    if (b.type !== kind) return false;
    const timing = (b.data as { showTiming?: ShowTiming }).showTiming;
    return matchesShowTiming(timing, ctx);
  });
}

export function isMediaPageNode(node: FmvProjectNode): boolean {
  return (
    node.type === 'Video' ||
    node.type === 'VideoContext' ||
    node.type === 'LiveAnalytics' ||
    node.type === 'End' ||
    node.type === 'Failed' ||
    isImagePageNodeType(node.type)
  );
}

/** 从入口沿 flow-out / nextNodeId 串联的主线可播放节点（预览前进/后退） */
export function buildPlayableFlowChain(project: FmvProject): string[] {
  const chain: string[] = [];
  const visited = new Set<string>();
  let id: string | null = resolveEntryNodeId(project);
  while (id) {
    if (visited.has(id)) break;
    visited.add(id);
    const node = getNodeById(project, id);
    if (!node) break;
    if (isMediaPageNode(node)) chain.push(id);
    id = resolveNextAfterVideo(project, node);
  }
  return chain;
}

function resolveFlowPreviousPlayable(project: FmvProject, nodeId: string): string | null {
  const candidates: string[] = [];
  for (const e of project.edges) {
    if (e.target !== nodeId || (e.sourceHandle ?? 'flow-out') !== 'flow-out') continue;
    const src = getNodeById(project, e.source);
    if (src && isMediaPageNode(src)) candidates.push(e.source);
  }
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  const chain = buildPlayableFlowChain(project);
  let best = candidates[0];
  let bestIdx = -1;
  for (const c of candidates) {
    const idx = chain.indexOf(c);
    if (idx > bestIdx) {
      bestIdx = idx;
      best = c;
    }
  }
  return best;
}

/** 预览工具栏：主流程上的上一/下一可播放节点 */
export function resolveAdjacentPlayableInFlow(
  project: FmvProject,
  currentId: string | null,
  direction: 'prev' | 'next',
): string | null {
  if (!currentId) return null;
  const chain = buildPlayableFlowChain(project);
  const i = chain.indexOf(currentId);
  if (i >= 0) {
    const j = direction === 'next' ? i + 1 : i - 1;
    return j >= 0 && j < chain.length ? (chain[j] ?? null) : null;
  }
  const node = getNodeById(project, currentId);
  if (!node) return null;
  if (direction === 'next') {
    const next = resolveNextAfterVideo(project, node);
    if (!next) return null;
    const nextNode = getNodeById(project, next);
    return nextNode && isMediaPageNode(nextNode) ? next : null;
  }
  return resolveFlowPreviousPlayable(project, currentId);
}
