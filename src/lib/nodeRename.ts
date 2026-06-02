import type { FmvNodeType } from '../types/project';

export type NodeRenameField = 'title' | 'text' | 'decisionText' | 'label';

export interface NodeRenameConfig {
  field: NodeRenameField;
  value: string;
  placeholder: string;
}

export function getNodeRenameConfig(
  type: FmvNodeType,
  data: Record<string, unknown>,
): NodeRenameConfig | null {
  switch (type) {
    case 'Start':
    case 'End':
    case 'Failed':
    case 'Video':
    case 'VideoContext':
    case 'Image':
    case 'ImageContext':
    case 'LiveAnalytics':
      return { field: 'title', value: (data.title as string) ?? '', placeholder: type };
    case 'HotspotBlock':
      return { field: 'label', value: (data.label as string) ?? '', placeholder: '热区' };
    case 'Comment':
      return { field: 'text', value: (data.text as string) ?? '', placeholder: '注释' };
    case 'VideoBlock':
      return { field: 'decisionText', value: (data.decisionText as string) ?? '', placeholder: '选项' };
    case 'TextBlock':
      return { field: 'text', value: (data.text as string) ?? '', placeholder: '文字' };
    default:
      return null;
  }
}

export function getNodeDisplayLabel(type: FmvNodeType, data: Record<string, unknown>): string {
  const config = getNodeRenameConfig(type, data);
  if (config) {
    return config.value.trim() || config.placeholder;
  }
  return (data.label as string) ?? type;
}

export function canRenameNode(type: FmvNodeType, data: Record<string, unknown>): boolean {
  return getNodeRenameConfig(type, data) !== null;
}
