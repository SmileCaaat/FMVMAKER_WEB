import type { FmvProjectNode, ImageAdvanceMode, ImageContextNodeData, ImageFit, ImageNodeData } from '../types/project';
import { isImagePageNodeType } from './contextNodeTypes';

export function getImagePath(node: FmvProjectNode): string {
  if (!isImagePageNodeType(node.type)) return '';
  return (node.data as ImageNodeData | ImageContextNodeData).image?.trim() ?? '';
}

export function getImagePageStyle(node: FmvProjectNode): {
  fit: ImageFit;
  backgroundColor: string;
  kenBurns?: ImageNodeData['kenBurns'];
} {
  const d = node.data as ImageNodeData | ImageContextNodeData;
  return {
    fit: d.fit ?? 'cover',
    backgroundColor: d.backgroundColor?.trim() || '#000000',
    kenBurns: d.kenBurns,
  };
}

export function getImageAdvanceMode(node: FmvProjectNode): ImageAdvanceMode {
  const d = node.data as ImageNodeData | ImageContextNodeData;
  return d.advanceMode ?? 'click';
}

export function imageAdvanceOnClick(mode: ImageAdvanceMode): boolean {
  return mode === 'click' || mode === 'clickOrAuto';
}

export function imageAdvanceOnAuto(mode: ImageAdvanceMode): boolean {
  return mode === 'auto' || mode === 'clickOrAuto';
}

export function getImageAutoAdvanceMs(node: FmvProjectNode): number {
  const d = node.data as ImageNodeData | ImageContextNodeData;
  const sec = d.autoAdvanceSeconds ?? 3;
  return Math.max(0.1, sec) * 1000;
}

export function cssObjectFit(fit: ImageFit): 'cover' | 'contain' | 'fill' {
  return fit;
}
