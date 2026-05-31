import { applyKenBurnsToElement } from './kenBurns';
import { cssObjectFit } from './imagePageRuntime';
import {
  EMPTY_STAGE_MEDIA,
  hasVisibleStageMedia,
  preloadStageMedia,
  waitImageElementReady,
  waitVideoElementReady,
  type StageMediaSnapshot,
} from './stageMediaRuntime';
import { animateNumber, runTransitionPlan, type TransitionPlan } from './transitionRuntime';

export interface MediaLayerElements {
  root: HTMLElement;
  video: HTMLVideoElement;
  image: HTMLImageElement;
}

export class StageMediaController {
  private front: 'a' | 'b' = 'a';
  private snapshot: StageMediaSnapshot = EMPTY_STAGE_MEDIA;
  private overlayOpacity = 0;
  private layerAOpacity = 1;
  private layerBOpacity = 0;
  private transitionChain: Promise<void> = Promise.resolve();

  constructor(
    private layerA: MediaLayerElements,
    private layerB: MediaLayerElements,
    private overlayEl: HTMLElement,
    private onVideoEnded?: () => void,
  ) {
    this.bindVideoEnded(this.layerA.video);
    this.bindVideoEnded(this.layerB.video);
    this.syncDom();
  }

  getSnapshot(): StageMediaSnapshot {
    return this.snapshot;
  }

  getFrontVideo(): HTMLVideoElement | null {
    const layer = this.front === 'a' ? this.layerA : this.layerB;
    if (this.snapshot.kind !== 'video' || !hasVisibleStageMedia(this.snapshot)) return null;
    return layer.video.hidden ? null : layer.video;
  }

  setOverlayOpacity(value: number) {
    this.overlayOpacity = value;
    this.overlayEl.style.opacity = String(value);
  }

  applyImmediate(snapshot: StageMediaSnapshot) {
    this.snapshot = snapshot;
    this.overlayOpacity = 0;
    this.layerAOpacity = 1;
    this.layerBOpacity = 0;
    this.front = 'a';
    this.applySnapshotToLayer(this.layerA, snapshot);
    this.clearLayer(this.layerB);
    this.syncDom();
    void this.ensureFrontVideoPlaying();
  }

  async transitionTo(snapshot: StageMediaSnapshot, plan: TransitionPlan): Promise<void> {
    const task = this.transitionChain.then(() => this.runTransition(snapshot, plan));
    this.transitionChain = task.catch(() => {});
    await task;
  }

  private async runTransition(snapshot: StageMediaSnapshot, plan: TransitionPlan): Promise<void> {
    if (plan.mode === 'none') {
      this.applyImmediate(snapshot);
      return;
    }

    if (plan.mode === 'fadeBlack') {
      await preloadStageMedia(snapshot);
      await runTransitionPlan(plan, {
        fadeBlackToFull: async (ms) => {
          await animateNumber(this.overlayOpacity, 1, ms, (v) => this.setOverlayOpacity(v));
        },
        fadeBlackToClear: async (ms) => {
          this.applyImmediate(snapshot);
          await animateNumber(1, 0, ms, (v) => this.setOverlayOpacity(v));
        },
        crossfade: async () => {},
        swapImmediate: () => {
          this.applyImmediate(snapshot);
        },
      });
      return;
    }

    const durationMs = Math.max(plan.enterDurationMs, plan.exitDurationMs);
    if (durationMs <= 0) {
      this.applyImmediate(snapshot);
      return;
    }

    const back = this.front === 'a' ? this.layerB : this.layerA;
    const outgoing = this.front === 'a' ? this.layerA : this.layerB;

    this.applySnapshotToLayer(back, snapshot);
    if (snapshot.kind === 'video') {
      await waitVideoElementReady(back.video);
    } else if (snapshot.kind === 'image') {
      await waitImageElementReady(back.image);
    }

    if (this.front === 'a') {
      this.layerAOpacity = 1;
      this.layerBOpacity = 0;
    } else {
      this.layerBOpacity = 1;
      this.layerAOpacity = 0;
    }
    this.syncDom();

    if (snapshot.kind === 'video') {
      try {
        await back.video.play();
      } catch {
        // 叠化期间允许静默失败，结束后再尝试一次
      }
    }

    await animateNumber(0, 1, durationMs, (t) => {
      if (this.front === 'a') {
        this.layerAOpacity = 1 - t;
        this.layerBOpacity = t;
      } else {
        this.layerBOpacity = 1 - t;
        this.layerAOpacity = t;
      }
      this.syncDom();
    });

    outgoing.video.pause();
    this.front = this.front === 'a' ? 'b' : 'a';
    this.snapshot = snapshot;
    this.layerAOpacity = this.front === 'a' ? 1 : 0;
    this.layerBOpacity = this.front === 'b' ? 1 : 0;
    this.clearLayer(outgoing);
    this.syncDom();
    await this.ensureFrontVideoPlaying();
  }

  private async ensureFrontVideoPlaying(): Promise<void> {
    const video = this.getFrontVideo();
    if (!video || video.loop) return;
    // 非循环主视频自然播完后应触发 ended → idle / 出选项，不能在这里重播
    if (video.ended) return;
    if (!video.paused) return;
    try {
      await video.play();
    } catch {
      // 浏览器自动播放策略限制时，保持当前帧
    }
  }

  private bindVideoEnded(video: HTMLVideoElement) {
    video.addEventListener('ended', () => {
      if (video !== this.getFrontVideo()) return;
      this.onVideoEnded?.();
    });
  }

  private syncDom() {
    this.overlayEl.style.opacity = String(this.overlayOpacity);
    this.layerA.root.style.opacity = String(this.layerAOpacity);
    this.layerB.root.style.opacity = String(this.layerBOpacity);
    this.layerA.root.style.zIndex = this.front === 'a' ? '1' : '0';
    this.layerB.root.style.zIndex = this.front === 'b' ? '1' : '0';
  }

  private clearLayer(layer: MediaLayerElements) {
    layer.video.hidden = true;
    layer.video.pause();
    layer.video.removeAttribute('src');
    layer.video.load();
    layer.image.hidden = true;
    layer.image.removeAttribute('src');
    applyKenBurnsToElement(layer.image);
    layer.root.style.backgroundColor = '#000';
  }

  private applySnapshotToLayer(layer: MediaLayerElements, snapshot: StageMediaSnapshot) {
    if (!hasVisibleStageMedia(snapshot) || !snapshot.src) {
      this.clearLayer(layer);
      return;
    }

    if (snapshot.kind === 'video') {
      layer.image.hidden = true;
      layer.image.removeAttribute('src');
      applyKenBurnsToElement(layer.image);
      layer.root.style.backgroundColor = '#000';
      layer.video.hidden = false;
      if (layer.video.src !== snapshot.src) {
        layer.video.src = snapshot.src;
      }
      layer.video.loop = snapshot.loop ?? false;
      layer.video.playsInline = true;
      layer.video.load();
      return;
    }

    layer.video.hidden = true;
    layer.video.pause();
    layer.video.removeAttribute('src');
    layer.image.hidden = false;
    layer.image.src = snapshot.src;
    layer.image.style.objectFit = cssObjectFit(snapshot.fit ?? 'cover');
    layer.root.style.backgroundColor = snapshot.backgroundColor ?? '#000';
    applyKenBurnsToElement(layer.image, snapshot.kenBurns);
  }
}
