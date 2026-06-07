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
  }

  /** @returns 是否需要用户点击才能有声播放 */
  async transitionTo(snapshot: StageMediaSnapshot, plan: TransitionPlan): Promise<boolean> {
    const task = this.transitionChain.then(async () => {
      await this.runTransition(snapshot, plan);
      return this.ensureFrontVideoPlaying();
    });
    this.transitionChain = task.then(() => undefined).catch(() => undefined);
    return task;
  }

  /** 用户点击后恢复有声播放（浏览器自动播放策略） */
  async tryResumeWithSound(): Promise<void> {
    const video = this.getFrontVideo();
    if (!video) return;
    video.muted = false;
    if (!video.paused) return;
    // 非循环视频已自然播完（停在最后一帧等选项/热区）：勿 play()，否则会从头重播
    if (!video.loop && video.ended) return;
    try {
      await video.play();
    } catch {
      video.muted = true;
      if (!video.loop && video.ended) return;
      try {
        await video.play();
      } catch {
        // 仍被拦截时保持静音暂停
      }
    }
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
        back.video.muted = true;
        try {
          await back.video.play();
        } catch {
          // 叠化期间允许静默失败，结束后再尝试一次
        }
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
  }

  private sameVideoSrc(video: HTMLVideoElement, src: string): boolean {
    try {
      return video.src === new URL(src, document.baseURI).href;
    } catch {
      return video.src === src;
    }
  }

  /** @returns true 表示仍在静音播放或完全暂停，需要用户点击解锁有声 */
  private async ensureFrontVideoPlaying(): Promise<boolean> {
    const video = this.getFrontVideo();
    if (!video) return false;
    // 非循环主视频自然播完后应触发 ended → idle / 出选项，不能在这里重播
    if (!video.loop && video.ended) return false;
    if (!video.paused) return video.muted;

    try {
      await video.play();
      return false;
    } catch {
      try {
        video.muted = true;
        await video.play();
        return true;
      } catch {
        return true;
      }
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
    if (!hasVisibleStageMedia(snapshot) || !snapshot.src?.trim()) {
      this.clearLayer(layer);
      return;
    }
    const src = snapshot.src.trim();
    if (src.toLowerCase().endsWith('.html') || src.toLowerCase().endsWith('.htm')) {
      this.clearLayer(layer);
      return;
    }

    if (snapshot.kind === 'video') {
      layer.image.hidden = true;
      layer.image.removeAttribute('src');
      applyKenBurnsToElement(layer.image);
      layer.root.style.backgroundColor = '#000';
      layer.video.hidden = false;
      layer.video.loop = snapshot.loop ?? false;
      layer.video.playsInline = true;
      if (!this.sameVideoSrc(layer.video, src)) {
        layer.video.src = src;
        layer.video.load();
      }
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
