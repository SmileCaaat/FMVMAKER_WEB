import type { ContextBlockType, ContextEmbeddedBlock, RectPercent } from '../types/project';
import { DEFAULT_BUTTON_RECT, DEFAULT_HOTSPOT_RECT } from '../types/project';
import { DEFAULT_MEDIA_TOGGLE_MEDIA_RECT } from './mediaToggleRuntime';

export const LAYOUT_GUIDE_FRACTIONS = [0, 1 / 3, 0.5, 2 / 3, 1] as const;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function clampRect(rect: RectPercent): RectPercent {
  const width = Math.max(0.05, Math.min(rect.width, 1 - rect.x));
  const height = Math.max(0.05, Math.min(rect.height, 1 - rect.y));
  return {
    x: clamp01(rect.x),
    y: clamp01(rect.y),
    width,
    height,
  };
}

export function snapLayoutValue(value: number, enabled: boolean, threshold = 0.015): number {
  if (!enabled) return value;
  for (const guide of LAYOUT_GUIDE_FRACTIONS) {
    if (Math.abs(value - guide) < threshold) return guide;
  }
  return value;
}

export function snapLayoutRect(rect: RectPercent, enabled: boolean, mode: 'move' | 'resize'): RectPercent {
  if (!enabled) return rect;
  const next = { ...rect };
  next.x = snapLayoutValue(next.x, true);
  next.y = snapLayoutValue(next.y, true);
  if (mode === 'resize') {
    next.width = snapLayoutValue(next.x + next.width, true) - next.x;
    next.height = snapLayoutValue(next.y + next.height, true) - next.y;
  }
  return clampRect(next);
}

export function getEmbeddedBlockRect(block: ContextEmbeddedBlock): RectPercent {
  const d = block.data as Record<string, number | undefined>;
  switch (block.type) {
    case 'VideoBlock':
      return { ...(block.data as { buttonRect?: RectPercent }).buttonRect ?? DEFAULT_BUTTON_RECT };
    case 'HotspotBlock':
      return { ...(block.data as { hotspotRect?: RectPercent }).hotspotRect ?? DEFAULT_HOTSPOT_RECT };
    case 'ImageBlock':
      return {
        x: d.x ?? 0.1,
        y: d.y ?? 0.1,
        width: d.width ?? 0.3,
        height: d.height ?? 0.3,
      };
    case 'TextBlock':
      return { x: d.x ?? 0.1, y: d.y ?? 0.5, width: 0.2, height: 0.08 };
    case 'MediaToggleBlock':
      return { ...(block.data as { buttonRect?: RectPercent }).buttonRect ?? DEFAULT_BUTTON_RECT };
    default:
      return { x: 0.1, y: 0.1, width: 0.2, height: 0.1 };
  }
}

export function getEmbeddedBlockMediaRect(block: ContextEmbeddedBlock): RectPercent {
  if (block.type !== 'MediaToggleBlock') {
    return { x: 0.2, y: 0.15, width: 0.5, height: 0.5 };
  }
  return { ...(block.data as { mediaRect?: RectPercent }).mediaRect ?? DEFAULT_MEDIA_TOGGLE_MEDIA_RECT };
}

export function nudgeEmbeddedBlockRect(
  block: ContextEmbeddedBlock,
  dx: number,
  dy: number,
): Record<string, unknown> {
  const rect = getEmbeddedBlockRect(block);
  let next = { ...rect, x: clamp01(rect.x + dx), y: clamp01(rect.y + dy) };
  if (block.type !== 'TextBlock') {
    next.x = Math.min(next.x, 1 - next.width);
    next.y = Math.min(next.y, 1 - next.height);
  }
  return patchEmbeddedBlockRect(block, next);
}

export function patchEmbeddedBlockRect(block: ContextEmbeddedBlock, rect: RectPercent): Record<string, unknown> {
  switch (block.type) {
    case 'VideoBlock':
      return { buttonRect: clampRect(rect) };
    case 'HotspotBlock':
      return { hotspotRect: clampRect(rect) };
    case 'ImageBlock':
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
    case 'TextBlock':
      return { x: rect.x, y: rect.y };
    case 'MediaToggleBlock':
      return { buttonRect: clampRect(rect) };
    default:
      return {};
  }
}

export function patchEmbeddedBlockMediaRect(block: ContextEmbeddedBlock, rect: RectPercent): Record<string, unknown> {
  if (block.type !== 'MediaToggleBlock') return {};
  return { mediaRect: clampRect(rect) };
}

export function blockLayoutResizable(type: ContextBlockType): boolean {
  return type !== 'TextBlock';
}

export const PREVIEW_LAYOUT_BLOCK_LABELS: Record<ContextBlockType, string> = {
  VideoBlock: '选项',
  ImageBlock: '图片',
  TextBlock: '文字',
  HotspotBlock: '热区',
  MediaToggleBlock: '非跳转',
};
