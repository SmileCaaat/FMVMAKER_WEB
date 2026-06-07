import type { FmvProjectNode, ImageFit } from '../types/project';
import { isImagePageNodeType } from './contextNodeTypes';
import {
  endUsesVideo,
  getEndImagePath,
  getEndPageStyle,
  getEndVideoLoop,
  getEndVideoPath,
} from './endPageRuntime';
import {
  failedUsesVideo,
  getFailedImagePath,
  getFailedPageStyle,
  getFailedVideoLoop,
  getFailedVideoPath,
} from './failedPageRuntime';
import { getImagePageStyle, getImagePath } from './imagePageRuntime';
import { getIdleVideo, getMainVideo, hasIdleLoop, isIdleVideoLooping, isLoopingMain, type PlayerPhase } from './runtimeEngine';
import {
  EMPTY_STAGE_MEDIA,
  stageMediaFromImage,
  stageMediaFromVideo,
  type StageMediaSnapshot,
} from './stageMediaRuntime';

export async function buildStageMediaForNode(
  node: FmvProjectNode,
  phase: PlayerPhase,
  resolveUrl: (path: string) => Promise<string | null>,
): Promise<StageMediaSnapshot> {
  if (node.type === 'End') {
    if (endUsesVideo(node)) {
      const url = await resolveUrl(getEndVideoPath(node));
      return url ? stageMediaFromVideo(url, getEndVideoLoop(node)) : EMPTY_STAGE_MEDIA;
    }
    const style = getEndPageStyle(node);
    const url = await resolveUrl(getEndImagePath(node));
    return url
      ? stageMediaFromImage(url, style.fit, style.backgroundColor, style.kenBurns)
      : EMPTY_STAGE_MEDIA;
  }

  if (node.type === 'Failed') {
    if (failedUsesVideo(node)) {
      const url = await resolveUrl(getFailedVideoPath(node));
      return url ? stageMediaFromVideo(url, getFailedVideoLoop(node)) : EMPTY_STAGE_MEDIA;
    }
    const style = getFailedPageStyle(node);
    const url = await resolveUrl(getFailedImagePath(node));
    return url
      ? stageMediaFromImage(url, style.fit, style.backgroundColor, style.kenBurns)
      : EMPTY_STAGE_MEDIA;
  }

  if (isImagePageNodeType(node.type)) {
    const style = getImagePageStyle(node);
    const url = await resolveUrl(getImagePath(node));
    return url
      ? stageMediaFromImage(url, style.fit, style.backgroundColor, style.kenBurns)
      : EMPTY_STAGE_MEDIA;
  }

  if (node.type === 'Video' || node.type === 'VideoContext') {
    const path = phase === 'idle' && hasIdleLoop(node) ? getIdleVideo(node) : getMainVideo(node);
    const url = await resolveUrl(path);
    const loop =
      phase === 'idle'
        ? isIdleVideoLooping(node)
        : node.type === 'VideoContext'
          ? isLoopingMain(node)
          : Boolean((node.data as { isLooping?: boolean }).isLooping);
    return url ? stageMediaFromVideo(url, loop) : EMPTY_STAGE_MEDIA;
  }

  return EMPTY_STAGE_MEDIA;
}

export function getStageBackgroundColor(snapshot: StageMediaSnapshot): string {
  if (snapshot.kind === 'image') return snapshot.backgroundColor ?? '#000000';
  return '#000000';
}

export function snapshotUsesImage(snapshot: StageMediaSnapshot): boolean {
  return snapshot.kind === 'image';
}

export type { ImageFit };
