import type { FmvNodeType } from '../types/project';

export const FLOW_CONTEXT_TYPES = ['VideoContext', 'ImageContext'] as const;
export type FlowContextType = (typeof FLOW_CONTEXT_TYPES)[number];

export function isFlowContextType(type: string | undefined): type is FlowContextType {
  return type === 'VideoContext' || type === 'ImageContext';
}

export function isImagePageNodeType(type: FmvNodeType | string | undefined): boolean {
  return type === 'Image' || type === 'ImageContext';
}

export function isTerminalNodeType(type: FmvNodeType | string | undefined): boolean {
  return type === 'End' || type === 'Failed';
}
