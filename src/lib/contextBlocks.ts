import type {
  ContextBlockType,
  ContextEmbeddedBlock,
  HotspotBlockNodeData,
  ImageBlockNodeData,
  MediaToggleBlockNodeData,
  TextBlockNodeData,
  VideoBlockNodeData,
} from '../types/project';
import {
  DEFAULT_BUTTON_RECT,
  DEFAULT_HOTSPOT_RECT,
  DEFAULT_HOTSPOT_STYLE,
} from '../types/project';
import { DEFAULT_MEDIA_TOGGLE_MEDIA_RECT } from './mediaToggleRuntime';

export function createContextBlockId(type: ContextBlockType): string {
  return `block_${type.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
}

export function defaultEmbeddedBlockData(
  type: ContextBlockType,
):
  | VideoBlockNodeData
  | ImageBlockNodeData
  | TextBlockNodeData
  | HotspotBlockNodeData
  | MediaToggleBlockNodeData {
  switch (type) {
    case 'VideoBlock':
      return {
        decisionText: '选项',
        destinationNodeId: '',
        buttonRect: { ...DEFAULT_BUTTON_RECT },
        buttonStyle: { backgroundColor: '#2563eb', color: '#fff', borderRadius: 8, fontSize: 16, motion: 'lift' },
        buttonStylePresetId: 'preset_primary',
        participateInVote: true,
      };
    case 'HotspotBlock':
      return {
        label: '热区',
        destinationNodeId: '',
        hotspotRect: { ...DEFAULT_HOTSPOT_RECT },
        hotspotStyle: { ...DEFAULT_HOTSPOT_STYLE },
        hotspotStylePresetId: 'hotspot_preset_soft_glow',
        participateInVote: true,
      };
    case 'ImageBlock':
      return {
        image: '',
        x: 0.1,
        y: 0.1,
        width: 0.3,
        height: 0.3,
        opacity: 1,
        cornerRadius: 0,
        edgeSoftness: 0,
        kenBurns: { enabled: false },
        showTiming: 'onStart',
      };
    case 'TextBlock':
      return { text: '文字', x: 0.1, y: 0.5, fontSize: 24, color: '#ffffff', showTiming: 'onStart' };
    case 'MediaToggleBlock':
      return {
        label: '播放',
        buttonRect: { ...DEFAULT_BUTTON_RECT },
        buttonStyle: {
          backgroundColor: '#0d9488',
          color: '#fff',
          borderRadius: 8,
          fontSize: 16,
          motion: 'lift',
        },
        buttonStylePresetId: 'preset_primary',
        mediaType: 'image',
        mediaPath: '',
        mediaRect: { ...DEFAULT_MEDIA_TOGGLE_MEDIA_RECT },
        mediaOpacity: 1,
        mediaLoop: true,
        mediaFit: 'contain',
        showTiming: 'onIdle',
        participateInVote: false,
      };
  }
}

export function cloneEmbeddedBlocks(blocks: ContextEmbeddedBlock[]): ContextEmbeddedBlock[] {
  return blocks.map((block) => ({
    id: createContextBlockId(block.type),
    type: block.type,
    data: { ...block.data },
  }));
}

export function cloneEmbeddedBlock(block: ContextEmbeddedBlock): ContextEmbeddedBlock {
  return {
    id: createContextBlockId(block.type),
    type: block.type,
    data: structuredClone(block.data),
  };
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
  if (block.type === 'HotspotBlock' && typeof d.label === 'string' && d.label) {
    return d.label;
  }
  if (block.type === 'MediaToggleBlock' && typeof d.label === 'string' && d.label) {
    return d.label;
  }
  return block.type.replace('Block', '');
}

const BLOCK_COLORS: Record<ContextBlockType, string> = {
  VideoBlock: '#f59e0b',
  ImageBlock: '#06b6d4',
  TextBlock: '#ec4899',
  HotspotBlock: '#f97316',
  MediaToggleBlock: '#14b8a6',
};

export function getContextBlockColor(type: ContextBlockType): string {
  return BLOCK_COLORS[type];
}

export const CONTEXT_BLOCK_TYPES: { type: ContextBlockType; label: string; short: string }[] = [
  { type: 'VideoBlock', label: 'VideoBlock', short: '选项' },
  { type: 'HotspotBlock', label: 'HotspotBlock', short: '热区' },
  { type: 'MediaToggleBlock', label: 'MediaToggleBlock', short: '非跳转' },
  { type: 'ImageBlock', label: 'ImageBlock', short: '图片' },
  { type: 'TextBlock', label: 'TextBlock', short: '文字' },
];

/** Blocks available when adding to ImageContext or VideoContext */
export const IMAGE_CONTEXT_BLOCK_TYPES = CONTEXT_BLOCK_TYPES;

export const VIDEO_CONTEXT_BLOCK_TYPES = CONTEXT_BLOCK_TYPES;
