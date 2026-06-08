import type { AudioEmbeddedBlock, FmvProjectNode } from '../types/project';
import { matchesShowTiming, type ShowTimingContext } from './runtimeEngine';

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      window.setTimeout(() => resolve(fallback), timeoutMs);
    }),
  ]);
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
  blockId: string;
  audioPath: string;
}

export function stopActiveAudios(handles: ActiveAudioHandle[]) {
  for (const handle of handles) {
    handle.audio.pause();
    handle.audio.src = '';
    if (handle.url) URL.revokeObjectURL(handle.url);
  }
  handles.length = 0;
}

function applyBlockSettings(audio: HTMLAudioElement, block: AudioEmbeddedBlock) {
  audio.volume = clamp(block.data.volume ?? 1, 0, 1);
  audio.playbackRate = clamp(block.data.playbackRate ?? 1, 0.25, 4);
  audio.loop = Boolean(block.data.loop);
}

function removeHandleAt(sink: ActiveAudioHandle[], index: number) {
  const handle = sink[index];
  handle.audio.pause();
  handle.audio.src = '';
  if (handle.url) URL.revokeObjectURL(handle.url);
  sink.splice(index, 1);
}

/** 仅停止并移除指定 block */
function removeHandleByBlockId(sink: ActiveAudioHandle[], blockId: string) {
  const index = sink.findIndex((h) => h.blockId === blockId);
  if (index >= 0) removeHandleAt(sink, index);
}

async function tryPlay(audio: HTMLAudioElement) {
  try {
    await audio.play();
  } catch {
    /* autoplay may require user gesture */
  }
}

/** 等待音频可播放，避免打包环境下 play() 阻塞或无声失败 */
async function waitAudioElementReady(audio: HTMLAudioElement, timeoutMs = 8000): Promise<void> {
  if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
  await waitWithTimeout(
    new Promise<void>((resolve) => {
      const done = () => {
        audio.removeEventListener('canplay', done);
        audio.removeEventListener('loadeddata', done);
        audio.removeEventListener('error', done);
        resolve();
      };
      audio.addEventListener('canplay', done);
      audio.addEventListener('loadeddata', done);
      audio.addEventListener('error', done);
    }),
    timeoutMs,
    undefined,
  );
}

/** 用户手势后重试节点内嵌音频（配合视频解锁有声播放） */
export async function resumeActiveAudios(handles: ActiveAudioHandle[]): Promise<void> {
  await Promise.all(handles.map((handle) => tryPlay(handle.audio)));
}

export function pauseActiveAudios(handles: ActiveAudioHandle[]): void {
  for (const handle of handles) {
    handle.audio.pause();
  }
}

async function waitForVideoPlaying(video: HTMLVideoElement, timeoutMs = 12000): Promise<void> {
  if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  await waitWithTimeout(
    new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('playing', done);
        resolve();
      };
      video.addEventListener('playing', done, { once: true });
      if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) done();
    }),
    timeoutMs,
    undefined,
  );
}

/**
 * 先播非 onStart 块；onStart 块在背景视频开始播放后再启动，与画面同步。
 */
export async function playAudioBlocksAligned(
  blocks: AudioEmbeddedBlock[],
  resolveUrl: (path: string) => Promise<string | null> | string | null,
  sink: ActiveAudioHandle[],
  frontVideo?: HTMLVideoElement | null,
): Promise<void> {
  const onStart = blocks.filter((b) => (b.data.showTiming ?? 'onStart') === 'onStart');
  const rest = blocks.filter((b) => (b.data.showTiming ?? 'onStart') !== 'onStart');
  await playAudioBlocks(rest, resolveUrl, sink);
  if (!onStart.length) return;
  if (frontVideo?.src) {
    await waitForVideoPlaying(frontVideo);
  }
  await playAudioBlocks(onStart, resolveUrl, sink);
}

/**
 * 按当前 showTiming 同步音频：已播放且仍应播放的块（如 always）保持进度，不从头重播。
 * 进入新节点前应由调用方先 stopActiveAudios 清空。
 */
export async function playAudioBlocks(
  blocks: AudioEmbeddedBlock[],
  resolveUrl: (path: string) => Promise<string | null> | string | null,
  sink: ActiveAudioHandle[],
): Promise<void> {
  const desiredIds = new Set(blocks.map((b) => b.id));

  for (let i = sink.length - 1; i >= 0; i--) {
    if (!desiredIds.has(sink[i].blockId)) {
      removeHandleAt(sink, i);
    }
  }

  const existingById = new Map(sink.map((h) => [h.blockId, h]));
  const playTasks: Promise<void>[] = [];

  for (const block of blocks) {
    const path = block.data.audio?.trim();
    if (!path) continue;

    const existing = existingById.get(block.id);
    if (existing && existing.audioPath === path) {
      applyBlockSettings(existing.audio, block);
      if (existing.audio.paused) {
        playTasks.push(tryPlay(existing.audio));
      }
      continue;
    }

    if (existing) {
      removeHandleByBlockId(sink, block.id);
    }

    const resolved = await resolveUrl(path);
    if (!resolved) continue;

    const audio = new Audio();
    audio.preload = 'auto';
    applyBlockSettings(audio, block);
    audio.src = resolved;

    const handle: ActiveAudioHandle = {
      audio,
      url: resolved.startsWith('blob:') ? resolved : undefined,
      blockId: block.id,
      audioPath: path,
    };
    sink.push(handle);

    playTasks.push(
      (async () => {
        await waitAudioElementReady(audio);
        await tryPlay(audio);
      })(),
    );
  }

  await Promise.all(playTasks);
}
