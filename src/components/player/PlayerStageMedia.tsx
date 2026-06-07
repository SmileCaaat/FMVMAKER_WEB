import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StageMediaController } from '../../lib/stageMediaController';
import { EMPTY_STAGE_MEDIA, type StageMediaSnapshot } from '../../lib/stageMediaRuntime';
import type { TransitionPlan } from '../../lib/transitionRuntime';

export interface PlayerStageMediaHandle {
  getSnapshot: () => StageMediaSnapshot;
  applyImmediate: (snapshot: StageMediaSnapshot) => void;
  transitionTo: (snapshot: StageMediaSnapshot, plan: TransitionPlan) => Promise<boolean>;
  getFrontVideo: () => HTMLVideoElement | null;
  tryResumeWithSound: () => Promise<void>;
}

interface PlayerStageMediaProps {
  onVideoEnded?: () => void;
}

const PlayerStageMedia = forwardRef<PlayerStageMediaHandle, PlayerStageMediaProps>(function PlayerStageMedia(
  { onVideoEnded },
  ref,
) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const layerARef = useRef<HTMLDivElement>(null);
  const layerBRef = useRef<HTMLDivElement>(null);
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);
  const imageARef = useRef<HTMLImageElement>(null);
  const imageBRef = useRef<HTMLImageElement>(null);
  const controllerRef = useRef<StageMediaController | null>(null);
  const onEndedRef = useRef(onVideoEnded);
  onEndedRef.current = onVideoEnded;

  useEffect(() => {
    if (
      !overlayRef.current ||
      !layerARef.current ||
      !layerBRef.current ||
      !videoARef.current ||
      !videoBRef.current ||
      !imageARef.current ||
      !imageBRef.current
    ) {
      return;
    }

    controllerRef.current = new StageMediaController(
      {
        root: layerARef.current,
        video: videoARef.current,
        image: imageARef.current,
      },
      {
        root: layerBRef.current,
        video: videoBRef.current,
        image: imageBRef.current,
      },
      overlayRef.current,
      () => onEndedRef.current?.(),
    );

    return () => {
      controllerRef.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    getSnapshot: () => controllerRef.current?.getSnapshot() ?? EMPTY_STAGE_MEDIA,
    applyImmediate: (snapshot) => controllerRef.current?.applyImmediate(snapshot),
    transitionTo: async (snapshot, plan) => {
      if (!controllerRef.current) return false;
      return controllerRef.current.transitionTo(snapshot, plan);
    },
    getFrontVideo: () => controllerRef.current?.getFrontVideo() ?? null,
    tryResumeWithSound: async () => {
      await controllerRef.current?.tryResumeWithSound();
    },
  }));

  return (
    <>
      <div className="player-media-stack">
        <div ref={layerARef} className="player-media-layer">
          <video ref={videoARef} className="player-video player-layer-video" playsInline hidden />
          <img ref={imageARef} className="player-page-image player-layer-image" alt="" hidden />
        </div>
        <div ref={layerBRef} className="player-media-layer">
          <video ref={videoBRef} className="player-video player-layer-video" playsInline hidden />
          <img ref={imageBRef} className="player-page-image player-layer-image" alt="" hidden />
        </div>
      </div>
      <div ref={overlayRef} className="transition-fade-overlay" aria-hidden />
    </>
  );
});

export default PlayerStageMedia;
