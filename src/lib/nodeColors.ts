import type { FmvNodeType } from '../types/project';

export const NODE_COLORS: Record<FmvNodeType, string> = {
  Start: '#22c55e',
  End: '#ef4444',
  Failed: '#dc2626',
  Video: '#3b82f6',
  VideoContext: '#8b5cf6',
  Image: '#6366f1',
  ImageContext: '#4f46e5',
  VideoBlock: '#f59e0b',
  ImageBlock: '#06b6d4',
  TextBlock: '#ec4899',
  HotspotBlock: '#f97316',
  MediaToggleBlock: '#14b8a6',
  Comment: '#eab308',
  LiveAnalytics: '#de2910',
};

export function getNodeColor(type: string | undefined): string {
  if (!type) return '#64748b';
  return NODE_COLORS[type as FmvNodeType] ?? '#64748b';
}

/** Offset so a newly created node is centered near the drop point. */
export const NEW_NODE_DROP_OFFSET = { x: 100, y: 48 };
