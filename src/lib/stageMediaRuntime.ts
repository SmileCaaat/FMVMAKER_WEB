import type { ImageFit, KenBurnsSettings } from '../types/project';

export type StageMediaKind = 'empty' | 'video' | 'image';

export interface StageMediaSnapshot {
  kind: StageMediaKind;
  src: string | null;
  loop?: boolean;
  fit?: ImageFit;
  backgroundColor?: string;
  kenBurns?: KenBurnsSettings;
}

export const EMPTY_STAGE_MEDIA: StageMediaSnapshot = { kind: 'empty', src: null };

export function hasVisibleStageMedia(snapshot: StageMediaSnapshot | null | undefined): boolean {
  if (!snapshot || snapshot.kind === 'empty') return false;
  return Boolean(snapshot.src?.trim());
}

export function stageMediaFromVideo(src: string, loop = false): StageMediaSnapshot {
  return { kind: 'video', src, loop };
}

export function stageMediaFromImage(
  src: string,
  fit: ImageFit = 'cover',
  backgroundColor = '#000000',
  kenBurns?: KenBurnsSettings,
): StageMediaSnapshot {
  return { kind: 'image', src, fit, backgroundColor, kenBurns };
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      window.setTimeout(() => resolve(fallback), timeoutMs);
    }),
  ]);
}

export async function preloadStageMedia(snapshot: StageMediaSnapshot, timeoutMs = 4000): Promise<void> {
  if (!hasVisibleStageMedia(snapshot) || !snapshot.src) return;

  if (snapshot.kind === 'video') {
    await waitWithTimeout(
      new Promise<void>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'auto';
        video.playsInline = true;
        video.muted = true;
        const done = () => {
          video.oncanplay = null;
          video.onloadeddata = null;
          video.onerror = null;
          video.removeAttribute('src');
          video.load();
          resolve();
        };
        video.oncanplay = done;
        video.onloadeddata = done;
        video.onerror = done;
        video.src = snapshot.src!;
        video.load();
      }),
      timeoutMs,
      undefined,
    );
    return;
  }

  await waitWithTimeout(
    new Promise<void>((resolve) => {
      const img = new Image();
      const done = () => resolve();
      img.onload = done;
      img.onerror = done;
      img.src = snapshot.src!;
    }),
    timeoutMs,
    undefined,
  );
}

export async function waitVideoElementReady(video: HTMLVideoElement, timeoutMs = 4000): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  await waitWithTimeout(
    new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('canplay', done);
        video.removeEventListener('loadeddata', done);
        video.removeEventListener('error', done);
        resolve();
      };
      video.addEventListener('canplay', done);
      video.addEventListener('loadeddata', done);
      video.addEventListener('error', done);
    }),
    timeoutMs,
    undefined,
  );
}

export async function waitImageElementReady(image: HTMLImageElement, timeoutMs = 4000): Promise<void> {
  if (image.complete && image.naturalWidth > 0) return;
  await waitWithTimeout(
    new Promise<void>((resolve) => {
      const done = () => {
        image.removeEventListener('load', done);
        image.removeEventListener('error', done);
        resolve();
      };
      image.addEventListener('load', done);
      image.addEventListener('error', done);
    }),
    timeoutMs,
    undefined,
  );
}
