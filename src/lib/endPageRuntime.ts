import type { EndNodeData, FmvProjectNode, ImageFit } from '../types/project';

export function isEndNode(node: FmvProjectNode): boolean {
  return node.type === 'End';
}

export function getEndData(node: FmvProjectNode): EndNodeData {
  return node.data as EndNodeData;
}

export function getEndVideoPath(node: FmvProjectNode): string {
  if (!isEndNode(node)) return '';
  return getEndData(node).video?.trim() ?? '';
}

export function getEndImagePath(node: FmvProjectNode): string {
  if (!isEndNode(node)) return '';
  return getEndData(node).image?.trim() ?? '';
}

export function endUsesVideo(node: FmvProjectNode): boolean {
  return Boolean(getEndVideoPath(node));
}

export function getEndPageStyle(node: FmvProjectNode): {
  fit: ImageFit;
  backgroundColor: string;
  kenBurns?: EndNodeData['kenBurns'];
} {
  const d = getEndData(node);
  return {
    fit: d.fit ?? 'cover',
    backgroundColor: d.backgroundColor?.trim() || '#000000',
    kenBurns: d.kenBurns,
  };
}

export function getEndVideoLoop(node: FmvProjectNode): boolean {
  return getEndData(node).videoLoop !== false;
}

export function shouldShowEndReplay(node: FmvProjectNode): boolean {
  const d = getEndData(node);
  return !!d.showReplay && Boolean(d.replayNodeId?.trim());
}

export function shouldShowEndReturnToStart(node: FmvProjectNode): boolean {
  return getEndData(node).showReturnToStart !== false;
}

export function shouldShowEndScoreSummary(node: FmvProjectNode): boolean {
  return getEndData(node).showScoreSummary !== false;
}

export function getEndReplayLabel(node: FmvProjectNode): string {
  return getEndData(node).replayLabel?.trim() || '再看一遍';
}

export function getEndReturnLabel(node: FmvProjectNode): string {
  return getEndData(node).returnToStartLabel?.trim() || '返回开始';
}
