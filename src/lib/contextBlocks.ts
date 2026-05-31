import type {
  ContextBlockType,
  ContextEmbeddedBlock,
  ImageBlockNodeData,
  TextBlockNodeData,
  VideoBlockNodeData,
} from '../types/project';
import { DEFAULT_BUTTON_RECT } from '../types/project';

export function createContextBlockId(type: ContextBlockType): string {
  return `block_${type.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
}

export function defaultEmbeddedBlockData(
  type: ContextBlockType,
): VideoBlockNodeData | ImageBlockNodeData | TextBlockNodeData {
  switch (type) {
    case 'VideoBlock':
      return {
        decisionText: '选项',
        destinationNodeId: '',
        buttonRect: { ...DEFAULT_BUTTON_RECT },
        buttonStyle: { backgroundColor: '#2563eb', color: '#fff', borderRadius: 8, fontSize: 16 },
        buttonStylePresetId: 'preset_primary',
      };
    case 'ImageBlock':
      return { image: '', x: 0.1, y: 0.1, width: 0.3, height: 0.3, opacity: 1, showTiming: 'onStart' };
    case 'TextBlock':
      return { text: '文字', x: 0.1, y: 0.5, fontSize: 24, color: '#ffffff', showTiming: 'onStart' };
  }
}

export function cloneEmbeddedBlocks(blocks: ContextEmbeddedBlock[]): ContextEmbeddedBlock[] {
  return blocks.map((block) => ({
    id: createContextBlockId(block.type),
    type: block.type,
    data: { ...block.data },
  }));
}

export function getEmbeddedBlockLabel(block: ContextEmbeddedBlock): string {
  const d = block.data as Record<string, unknown>;
  if (block.type === 'VideoBlock' && typeof d.decisionText === 'string' && d.decisionText) {
    return d.decisionText;
  }
  if (block.type === 'TextBlock' && typeof d.text === 'string' && d.text) {
    return d.text.slice(0, 16);
  }
  if (block.type === 'ImageBlock' && typeof d.image === 'string' && d.image) {
    return d.image.split('/').pop() ?? 'Image';
  }
  return block.type.replace('Block', '');
}

const BLOCK_COLORS: Record<ContextBlockType, string> = {
  VideoBlock: '#f59e0b',
  ImageBlock: '#06b6d4',
  TextBlock: '#ec4899',
};

export function getContextBlockColor(type: ContextBlockType): string {
  return BLOCK_COLORS[type];
}

export const CONTEXT_BLOCK_TYPES: { type: ContextBlockType; label: string; short: string }[] = [
  { type: 'VideoBlock', label: 'VideoBlock', short: '选项' },
  { type: 'ImageBlock', label: 'ImageBlock', short: '图片' },
  { type: 'TextBlock', label: 'TextBlock', short: '文字' },
];
