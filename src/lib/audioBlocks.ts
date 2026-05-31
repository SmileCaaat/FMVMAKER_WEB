import type { AudioBlockNodeData, AudioEmbeddedBlock } from '../types/project';

export const AUDIO_BLOCK_COLOR = '#14b8a6';

export function createAudioBlockId(): string {
  return `audio_${crypto.randomUUID().slice(0, 8)}`;
}

export function defaultAudioBlockData(): AudioBlockNodeData {
  return {
    audio: '',
    volume: 1,
    playbackRate: 1,
    showTiming: 'onStart',
    loop: false,
  };
}

export function cloneAudioBlocks(blocks: AudioEmbeddedBlock[]): AudioEmbeddedBlock[] {
  return blocks.map((block) => ({
    id: createAudioBlockId(),
    type: 'AudioBlock',
    data: { ...block.data },
  }));
}

export function getAudioBlockLabel(block: AudioEmbeddedBlock): string {
  const path = block.data.audio?.trim();
  if (path) return path.split('/').pop() ?? 'Audio';
  return '未选择音频';
}
