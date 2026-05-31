import type { AudioEmbeddedBlock, FmvProjectNode } from '../types/project';
import { matchesShowTiming, type ShowTimingContext } from './runtimeEngine';

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getNodeAudioBlocks(node: FmvProjectNode): AudioEmbeddedBlock[] {
  return (node.data as { audioBlocks?: AudioEmbeddedBlock[] }).audioBlocks ?? [];
}

export function filterAudioBlocks(blocks: AudioEmbeddedBlock[], ctx: ShowTimingContext): AudioEmbeddedBlock[] {
  return blocks.filter((block) => matchesShowTiming(block.data.showTiming, ctx));
}

export interface ActiveAudioHandle {
  audio: HTMLAudioElement;
  url?: string;
}

export function stopActiveAudios(handles: ActiveAudioHandle[]) {
  for (const handle of handles) {
    handle.audio.pause();
    handle.audio.src = '';
    if (handle.url) URL.revokeObjectURL(handle.url);
  }
  handles.length = 0;
}

export async function playAudioBlocks(
  blocks: AudioEmbeddedBlock[],
  resolveUrl: (path: string) => Promise<string | null> | string | null,
  sink: ActiveAudioHandle[],
): Promise<void> {
  stopActiveAudios(sink);

  for (const block of blocks) {
    const path = block.data.audio?.trim();
    if (!path) continue;

    const resolved = await resolveUrl(path);
    if (!resolved) continue;

    const audio = new Audio(resolved);
    audio.volume = clamp(block.data.volume ?? 1, 0, 1);
    audio.playbackRate = clamp(block.data.playbackRate ?? 1, 0.25, 4);
    audio.loop = Boolean(block.data.loop);

    const handle: ActiveAudioHandle = {
      audio,
      url: resolved.startsWith('blob:') ? resolved : undefined,
    };
    sink.push(handle);

    try {
      await audio.play();
    } catch {
      /* autoplay may require user gesture */
    }
  }
}
