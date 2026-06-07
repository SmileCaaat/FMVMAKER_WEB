import type {
  FmvProjectNode,
  ImageAdvanceMode,
  ImageContextNodeData,
  ImageFit,
  ImageNodeData,
  VideoNodeData,
} from '../types/project';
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

export function getVideoAdvanceMode(node: FmvProjectNode): ImageAdvanceMode {
  if (node.type !== 'Video') return 'auto';
  return (node.data as VideoNodeData).advanceMode ?? 'auto';
}

/** Image / ImageContext / Video 节点上的「点击或自动」推进模式 */
export function getMediaAdvanceMode(node: FmvProjectNode): ImageAdvanceMode {
  if (node.type === 'Video') return getVideoAdvanceMode(node);
  if (isImagePageNodeType(node.type)) return getImageAdvanceMode(node);
  return 'click';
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

export function getVideoAutoAdvanceMs(node: FmvProjectNode): number {
  const sec = (node.data as VideoNodeData).autoAdvanceSeconds ?? 3;
  return Math.max(0.1, sec) * 1000;
}

export function getMediaAutoAdvanceMs(node: FmvProjectNode): number {
  if (node.type === 'Video') return getVideoAutoAdvanceMs(node);
  return getImageAutoAdvanceMs(node);
}

/** Video 播放 ended 后是否应立即自动跳转下一节点 */
export function videoShouldAutoAdvanceOnEnded(node: FmvProjectNode): boolean {
  if (node.type !== 'Video') return false;
  return imageAdvanceOnAuto(getVideoAdvanceMode(node)) && getVideoAdvanceMode(node) === 'auto';
}

export function cssObjectFit(fit: ImageFit): 'cover' | 'contain' | 'fill' {
  return fit;
}
