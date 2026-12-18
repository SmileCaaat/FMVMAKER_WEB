import type { FmvProjectNode, ImageFit, MediaToggleBlockNodeData, RectPercent } from '../types/project';
import { DEFAULT_BUTTON_RECT } from '../types/project';

export const DEFAULT_MEDIA_TOGGLE_MEDIA_RECT: RectPercent = {
  x: 0.2,
  y: 0.15,
  width: 0.5,
  height: 0.5,
};

export function blockParticipatesInVote(block: FmvProjectNode): boolean {
  const d = block.data as { participateInVote?: boolean };
  return d.participateInVote !== false;
}

export function getMediaToggleData(block: FmvProjectNode): MediaToggleBlockNodeData {
  return block.data as MediaToggleBlockNodeData;
}

export function toggleMediaLayer(active: Set<string>, block: FmvProjectNode, layers: FmvProjectNode[]) {
  const next = new Set(active);
  if (next.delete(block.id)) return next;
  const group = getMediaToggleData(block).exclusiveGroup?.trim();
  if (group) {
    for (const other of layers) {
      if (getMediaToggleData(other).exclusiveGroup?.trim() === group) next.delete(other.id);
    }
  }
  next.add(block.id);
  return next;
}

export function getMediaToggleButtonRect(block: FmvProjectNode): RectPercent {
  return getMediaToggleData(block).buttonRect ?? DEFAULT_BUTTON_RECT;
}

export function getMediaToggleMediaRect(block: FmvProjectNode): RectPercent {
  return getMediaToggleData(block).mediaRect ?? DEFAULT_MEDIA_TOGGLE_MEDIA_RECT;
}

export function getMediaToggleOpacity(block: FmvProjectNode): number {
  const v = getMediaToggleData(block).mediaOpacity ?? 1;
  return Math.min(1, Math.max(0, v));
}

export function getMediaToggleFit(block: FmvProjectNode): ImageFit {
  return getMediaToggleData(block).mediaFit ?? 'contain';
}

export function resizeRectKeepAspect(rect: RectPercent, dx: number, dy: number): RectPercent {
  const delta = Math.max(dx, dy);
  const aspect = rect.width / Math.max(rect.height, 0.0001);
  let width = rect.width + delta;
  let height = width / aspect;
  width = Math.max(0.05, Math.min(width, 1 - rect.x));
  height = Math.max(0.05, Math.min(height, 1 - rect.y));
  if (rect.x + width > 1) {
    width = 1 - rect.x;
    height = width / aspect;
  }
  if (rect.y + height > 1) {
    height = 1 - rect.y;
    width = height * aspect;
  }
  return { x: rect.x, y: rect.y, width, height };
}
