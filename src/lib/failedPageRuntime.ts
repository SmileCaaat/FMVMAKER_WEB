import type { FailedNodeData, FmvProjectNode, ImageFit } from '../types/project';

export function isFailedNode(node: FmvProjectNode): boolean {
  return node.type === 'Failed';
}

export function getFailedData(node: FmvProjectNode): FailedNodeData {
  return node.data as FailedNodeData;
}

export function getFailedVideoPath(node: FmvProjectNode): string {
  if (!isFailedNode(node)) return '';
  return getFailedData(node).video?.trim() ?? '';
}

export function getFailedImagePath(node: FmvProjectNode): string {
  if (!isFailedNode(node)) return '';
  return getFailedData(node).image?.trim() ?? '';
}

export function failedUsesVideo(node: FmvProjectNode): boolean {
  return Boolean(getFailedVideoPath(node));
}

export function getFailedPageStyle(node: FmvProjectNode): {
  fit: ImageFit;
  backgroundColor: string;
  kenBurns?: FailedNodeData['kenBurns'];
} {
  const d = getFailedData(node);
  return {
    fit: d.fit ?? 'cover',
    backgroundColor: d.backgroundColor?.trim() || '#000000',
    kenBurns: d.kenBurns,
  };
}

export function getFailedVideoLoop(node: FmvProjectNode): boolean {
  const d = getFailedData(node);
  return d.videoLoop !== false;
}

export function shouldShowFailedRetry(node: FmvProjectNode): boolean {
  const d = getFailedData(node);
  return !!d.showRetry && Boolean(d.retryNodeId?.trim());
}

export function shouldShowFailedReturnToStart(node: FmvProjectNode): boolean {
  return getFailedData(node).showReturnToStart !== false;
}

export function getFailedRetryLabel(node: FmvProjectNode): string {
  return getFailedData(node).retryLabel?.trim() || '再试一次';
}

export function getFailedReturnLabel(node: FmvProjectNode): string {
  return getFailedData(node).returnToStartLabel?.trim() || '返回开始';
}
