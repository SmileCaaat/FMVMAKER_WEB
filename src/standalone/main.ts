import './player.css';
import type { FmvProject, FmvProjectNode, InventoryItem } from '../types/project';
import {
  getEndData,
  getEndReturnLabel,
  getEndReplayLabel,
  shouldShowEndReplay,
  shouldShowEndReturnToStart,
  shouldShowEndScoreSummary,
} from '../lib/endPageRuntime';
import {
  getFailedData,
  getFailedReturnLabel,
  getFailedRetryLabel,
  shouldShowFailedReturnToStart,
  shouldShowFailedRetry,
} from '../lib/failedPageRuntime';
import { isFlowContextType, isImagePageNodeType } from '../lib/contextNodeTypes';
import { getLesson, showClassroomStatus } from '../types/lesson';
import {
  getImageAdvanceMode,
  getImageAutoAdvanceMs,
  getMediaAutoAdvanceMs,
  getVideoAdvanceMode,
  imageAdvanceOnAuto,
  imageAdvanceOnClick,
  videoShouldAutoAdvanceOnEnded,
} from '../lib/imagePageRuntime';
import {
  getMediaToggleButtonRect,
  getMediaToggleFit,
  getMediaToggleMediaRect,
  getMediaToggleOpacity,
  blockParticipatesInVote,
  toggleMediaLayer,
} from '../lib/mediaToggleRuntime';
import { cssObjectFit } from '../lib/imagePageRuntime';
import { buildStageMediaForNode, getStageBackgroundColor } from '../lib/nodeStageMedia';
import { OVERLAY_REFERENCE_HEIGHT, scaleOverlayFontSize } from '../lib/overlayLayout';
import { mountContextOverlayImage } from '../lib/overlayImageRuntime';
import {
  applyBlockClick,
  buildContextNode,
  buildShowTimingContext,
  canShowInteractiveBlock,
  filterMediaToggleBlocks,
  contextHasInteractiveBlocks,
  filterOverlayBlocks,
  getNodeById,
  hasIdleLoop,
  isIdleVideoLooping,
  isLoopingMain,
  resolveBranchUiVisible,
  resolveEntryNodeId,
  resolvePreviewStartNodeId,
  resolveNextAfterVideo,
  shouldShowChoicesOnEnd,
  type PlayerPhase,
  type ShowTimingContext,
} from '../lib/runtimeEngine';
import {
  filterAudioBlocks,
  getNodeAudioBlocks,
  pauseActiveAudios,
  playAudioBlocksAligned,
  resumeActiveAudios,
  stopActiveAudios,
  type ActiveAudioHandle,
} from '../lib/nodeAudioRuntime';
import { playOneShotSound, resolveClickSoundForBlock } from '../lib/buttonClickRuntime';
import { applyChoiceButtonDom } from '../lib/buttonStyleRuntime';
import { applyHotspotButtonDom, resolveHotspotHoverSound, resolveHotspotStyle, setHotspotRippleOrigin } from '../lib/hotspotStyleRuntime';
import {
  buildBackgroundPopOutImageStyle,
  buildBackgroundPopOutLayerStyle,
  buildHotspotInlineMediaStyle,
  buildPopOutCssVariables,
  resolveHotspotPopOutSpec,
  usesPopOutEffect,
} from '../lib/hotspotPopOutRuntime';
import { pointInHotspotShape, resolveHotspotShape } from '../lib/hotspotShapeRuntime';
import { StageMediaController } from '../lib/stageMediaController';
import { buildTransitionPlan, resolveTransition } from '../lib/transitionRuntime';
import {
  applyVariableEffects,
  buildScoreSummaryLines,
  createInitialVariables,
  getBlockVariableEffects,
  getNodeVariableEffects,
} from '../lib/variableRuntime';
import { mergeLiveSessionSettings } from '../lib/liveSessionConfig';
import { packMediaUrl } from '../lib/packMediaUrl';
import { mountPackLiveLayer } from './packLiveMount';
import { PackPlayerLiveApi } from './packPlayerLiveApi';
import { TeacherControlPanel } from './teacherPanel';
import type { LiveAnalyticsNodeData } from '../types/project';

function loadProject(): FmvProject {
  const el = document.getElementById('fmv-project-data');
  if (!el?.textContent?.trim()) {
    throw new Error('未找到项目数据');
  }
  return JSON.parse(el.textContent) as FmvProject;
}

function layerMedia(rootId: string): {
  root: HTMLElement;
  video: HTMLVideoElement;
  image: HTMLImageElement;
} {
  const root = document.getElementById(rootId) as HTMLElement;
  return {
    root,
    video: root.querySelector('.player-layer-video') as HTMLVideoElement,
    image: root.querySelector('.player-layer-image') as HTMLImageElement,
  };
}

class StandalonePlayer {
  private project: FmvProject;
  private stageEl: HTMLElement;
  private mediaController: StageMediaController;
  private overlayEl: HTMLElement;
  private overlayFrameEl: HTMLElement;
  private failedPanelEl: HTMLElement;
  private endPanelEl: HTMLElement;
  private overlayFrameHeight = OVERLAY_REFERENCE_HEIGHT;
  private statusEl: HTMLElement;
  private currentNodeId: string | null = null;
  private phase: PlayerPhase = 'main';
  private endChoicesRevealed = false;
  private inventory = new Set<string>();
  private ownedItems = new Map<string, InventoryItem & { wasUsed?: boolean }>();
  private variables = new Map<string, number>();
  private activeAudios: ActiveAudioHandle[] = [];
  private imageAdvanceLock = false;
  private changingPage = false;
  private imageAdvanceTimer: number | null = null;
  private stageClickHandler: ((event: MouseEvent) => void) | null = null;
  private teacherPanel: TeacherControlPanel | null = null;
  private readonly liveApi: PackPlayerLiveApi;
  private analyticsAdvanceTimer: number | null = null;
  private activeMediaToggleIds = new Set<string>();

  constructor(project: FmvProject) {
    this.project = project;
    this.stageEl = document.querySelector('.player-stage') as HTMLElement;
    this.stageEl.classList.toggle('lesson-project', project.nodes.some(n => getLesson(n)));
    this.overlayFrameEl = document.getElementById('overlay-frame') as HTMLElement;
    this.overlayEl = document.getElementById('overlay') as HTMLElement;
    this.failedPanelEl = document.getElementById('failed-panel') as HTMLElement;
    this.endPanelEl = document.getElementById('end-panel') as HTMLElement;
    this.statusEl = document.getElementById('status') as HTMLElement;
    this.variables = createInitialVariables(project);
    this.liveApi = new PackPlayerLiveApi({
      getProject: () => this.project,
      getCurrentNodeId: () => this.currentNodeId,
      getCurrentNode: () => this.changingPage ? null : getNodeById(this.project, this.currentNodeId),
      getVisibleVoteBlocks: () => this.getVisibleVoteBlocks(),
      isBranchUiVisible: () => {
        const node = getNodeById(this.project, this.currentNodeId);
        return node && !this.changingPage ? this.isBranchUiVisible(node) : false;
      },
      getStageElement: () => this.stageEl,
      playNode: (id) => this.playNode(id),
      togglePause: () => {
        const video = this.mediaController.getFrontVideo();
        if (!video || video.ended) return;
        if (video.paused) {
          void this.mediaController.tryResumeWithSound();
          void resumeActiveAudios(this.activeAudios);
        } else {
          video.pause();
          pauseActiveAudios(this.activeAudios);
        }
      },
      advanceFromAnalytics: () => this.advanceFromAnalytics(),
      refreshOverlays: () => this.refreshCurrentOverlays(),
      refreshLiveVoteBadges: () => this.refreshLiveVoteBadges(),
    });
    this.teacherPanel = new TeacherControlPanel(project, {
      getCurrentNodeId: () => this.currentNodeId,
      playNode: (id) => this.playNode(id),
      replayCurrent: () => {
        if (this.currentNodeId) return this.playNode(this.currentNodeId);
        return Promise.resolve();
      },
    });
    mountPackLiveLayer(this.liveApi);
    this.mediaController = new StageMediaController(
      layerMedia('media-layer-a'),
      layerMedia('media-layer-b'),
      document.getElementById('transition-overlay') as HTMLElement,
      () => void this.handleEnded(),
    );
    this.stageEl.addEventListener('pointerdown', () => {
      void this.mediaController.tryResumeWithSound();
      void resumeActiveAudios(this.activeAudios);
    });
    document.title = project.projectName || 'FmvMaker';

    const syncOverlayFrameHeight = () => {
      this.overlayFrameHeight = this.overlayFrameEl?.clientHeight || OVERLAY_REFERENCE_HEIGHT;
    };
    if (this.overlayFrameEl) {
      const observer = new ResizeObserver(syncOverlayFrameHeight);
      observer.observe(this.overlayFrameEl);
      syncOverlayFrameHeight();
    }
  }

  start() {
    const from = new URLSearchParams(window.location.search).get('from');
    const entry = (from && resolvePreviewStartNodeId(this.project, from)) || resolveEntryNodeId(this.project);
    void this.playNode(entry);
  }

  private setStatus(text: string) {
    this.statusEl.hidden = this.stageEl.classList.contains('lesson-project') && !showClassroomStatus(text);
    this.statusEl.textContent = text;
  }

  private async resolveMediaUrl(path: string) {
    if (!path?.trim()) return null;
    const url = packMediaUrl(path);
    return url || null;
  }

  private async applyStageForNode(
    toNode: FmvProjectNode,
    fromNode: FmvProjectNode | null,
    currentPhase: PlayerPhase,
    transitionRole: 'enter' | 'internal' = 'enter',
  ) {
    const nextSnapshot = await buildStageMediaForNode(toNode, currentPhase, (path) => this.resolveMediaUrl(path));
    const fromSnapshot = this.mediaController.getSnapshot();
    const exit = fromNode
      ? resolveTransition(this.project, fromNode, 'exit')
      : { mode: 'none' as const, durationMs: 0 };
    const enter =
      transitionRole === 'internal'
        ? resolveTransition(this.project, toNode, 'internal')
        : resolveTransition(this.project, toNode, 'enter');
    const plan =
      transitionRole === 'internal'
        ? buildTransitionPlan(enter, enter, fromSnapshot, nextSnapshot)
        : buildTransitionPlan(exit, enter, fromSnapshot, nextSnapshot);
    const needsUnlock = await this.mediaController.transitionTo(nextSnapshot, plan);
    this.stageEl.style.backgroundColor = getStageBackgroundColor(nextSnapshot);
    if (needsUnlock) {
      this.setStatus('点击画面开始播放');
    }
  }

  private hideFailedPanel() {
    this.failedPanelEl.hidden = true;
    this.failedPanelEl.innerHTML = '';
  }

  private hideEndPanel() {
    this.endPanelEl.hidden = true;
    this.endPanelEl.innerHTML = '';
  }

  private clearAnalyticsAdvance() {
    if (this.analyticsAdvanceTimer !== null) {
      window.clearTimeout(this.analyticsAdvanceTimer);
      this.analyticsAdvanceTimer = null;
    }
  }

  private setupAnalyticsAdvance(node: FmvProjectNode) {
    this.clearAnalyticsAdvance();
    if (node.type !== 'LiveAnalytics') return;
    const data = node.data as LiveAnalyticsNodeData;
    if ((data.advanceMode ?? 'click') !== 'auto') return;
    const ms = (data.autoAdvanceSeconds ?? 12) * 1000;
    this.analyticsAdvanceTimer = window.setTimeout(() => {
      void this.advanceFromAnalytics();
    }, ms);
  }

  private async advanceFromAnalytics() {
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node || node.type !== 'LiveAnalytics') return;
    this.clearAnalyticsAdvance();
    const next = resolveNextAfterVideo(this.project, node);
    if (next) await this.playNode(next);
    else this.setStatus('播放结束');
  }

  private getVisibleVoteBlocks(): FmvProjectNode[] {
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node || !isFlowContextType(node.type) || !this.isBranchUiVisible(node)) return [];
    const ctx = buildContextNode(this.project, node);
    const timing = buildShowTimingContext(node, this.phase, this.endChoicesRevealed, this.project);
    const nav = [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks]
      .filter((b) => canShowInteractiveBlock(b, this.inventory, this.ownedItems, this.variables))
      .filter((b) => blockParticipatesInVote(b));
    const voteToggles = filterMediaToggleBlocks(ctx.blocks.mediaToggleBlocks, timing, this.variables).filter((b) =>
      blockParticipatesInVote(b),
    );
    return [...nav, ...voteToggles];
  }

  private resetInventoryState() {
    this.inventory.clear();
    this.ownedItems.clear();
  }

  private resetVariablesState() {
    this.variables = createInitialVariables(this.project);
  }

  private renderFailedPanel(node: FmvProjectNode) {
    const d = getFailedData(node);
    this.failedPanelEl.innerHTML = '';

    const message = document.createElement('h2');
    message.className = 'failed-message';
    message.textContent = d.message?.trim() || d.title?.trim() || '任务失败';
    this.failedPanelEl.appendChild(message);

    if (d.subtitle?.trim()) {
      const subtitle = document.createElement('p');
      subtitle.className = 'failed-subtitle';
      subtitle.textContent = d.subtitle.trim();
      this.failedPanelEl.appendChild(subtitle);
    }

    if (d.failureCode?.trim()) {
      const code = document.createElement('p');
      code.className = 'failed-code';
      code.textContent = d.failureCode.trim();
      this.failedPanelEl.appendChild(code);
    }

    const actions = document.createElement('div');
    actions.className = 'failed-actions';

    if (shouldShowFailedRetry(node)) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'failed-action-btn';
      retryBtn.textContent = getFailedRetryLabel(node);
      retryBtn.onclick = () => void this.handleFailedRetry(node);
      actions.appendChild(retryBtn);
    }

    if (shouldShowFailedReturnToStart(node)) {
      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'failed-action-btn';
      returnBtn.textContent = getFailedReturnLabel(node);
      returnBtn.onclick = () => void this.handleFailedReturn(node);
      actions.appendChild(returnBtn);
    }

    this.failedPanelEl.appendChild(actions);
    this.failedPanelEl.hidden = false;
  }

  private renderEndPanel(node: FmvProjectNode) {
    const d = getEndData(node);
    this.endPanelEl.innerHTML = '';

    const message = document.createElement('h2');
    message.className = 'end-message';
    message.textContent = d.message?.trim() || d.title?.trim() || '感谢游玩';
    this.endPanelEl.appendChild(message);

    if (d.subtitle?.trim()) {
      const subtitle = document.createElement('p');
      subtitle.className = 'end-subtitle';
      subtitle.textContent = d.subtitle.trim();
      this.endPanelEl.appendChild(subtitle);
    }

    if (d.endingCode?.trim()) {
      const code = document.createElement('p');
      code.className = 'end-code';
      code.textContent = d.endingCode.trim();
      this.endPanelEl.appendChild(code);
    }

    if (shouldShowEndScoreSummary(node) && (this.project.variables?.length ?? 0) > 0) {
      const lines = buildScoreSummaryLines(this.project, this.variables, d.scoreSummaryVariableIds);
      if (lines.length > 0) {
        const list = document.createElement('ul');
        list.className = 'end-score-summary';
        for (const line of lines) {
          const item = document.createElement('li');
          const name = document.createElement('span');
          name.className = 'end-score-name';
          name.textContent = line.name;
          const value = document.createElement('span');
          value.className = 'end-score-value';
          value.textContent = String(line.value);
          item.appendChild(name);
          item.appendChild(value);
          list.appendChild(item);
        }
        this.endPanelEl.appendChild(list);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'end-actions';

    if (shouldShowEndReplay(node)) {
      const replayBtn = document.createElement('button');
      replayBtn.type = 'button';
      replayBtn.className = 'end-action-btn';
      replayBtn.textContent = getEndReplayLabel(node);
      replayBtn.onclick = () => void this.handleEndReplay(node);
      actions.appendChild(replayBtn);
    }

    if (shouldShowEndReturnToStart(node)) {
      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.className = 'end-action-btn';
      returnBtn.textContent = getEndReturnLabel(node);
      returnBtn.onclick = () => void this.handleEndReturn(node);
      actions.appendChild(returnBtn);
    }

    this.endPanelEl.appendChild(actions);
    this.endPanelEl.hidden = false;
  }

  private async handleFailedRetry(node: FmvProjectNode) {
    const d = getFailedData(node);
    if (d.resetInventoryOnRetry) this.resetInventoryState();
    const target = d.retryNodeId?.trim();
    if (target) await this.playNode(target);
  }

  private async handleFailedReturn(node: FmvProjectNode) {
    const d = getFailedData(node);
    if (d.resetInventoryOnReturn !== false) this.resetInventoryState();
    const entry = resolveEntryNodeId(this.project);
    if (entry) await this.playNode(entry);
    else this.setStatus('无法找到入口节点');
  }

  private async handleEndReplay(node: FmvProjectNode) {
    const d = getEndData(node);
    if (d.resetVariablesOnReplay) this.resetVariablesState();
    const target = d.replayNodeId?.trim();
    if (target) await this.playNode(target);
  }

  private async handleEndReturn(node: FmvProjectNode) {
    const d = getEndData(node);
    if (d.resetVariablesOnReturn !== false) this.resetVariablesState();
    const entry = resolveEntryNodeId(this.project);
    if (entry) await this.playNode(entry);
    else this.setStatus('无法找到入口节点');
  }

  private clearOverlay() {
    this.overlayEl.innerHTML = '';
  }

  private clearImageAdvance() {
    if (this.imageAdvanceTimer !== null) {
      window.clearTimeout(this.imageAdvanceTimer);
      this.imageAdvanceTimer = null;
    }
    if (this.stageClickHandler) {
      this.stageEl.removeEventListener('click', this.stageClickHandler);
      this.stageClickHandler = null;
    }
    this.stageEl.classList.remove('player-stage-clickable');
  }

  private isBranchUiVisible(node: FmvProjectNode): boolean {
    const ctx = buildContextNode(this.project, node);
    return resolveBranchUiVisible(
      node,
      this.phase,
      this.endChoicesRevealed,
      contextHasInteractiveBlocks(ctx),
    );
  }

  private renderInteractiveBlocks(node: FmvProjectNode) {
    if (!this.isBranchUiVisible(node) || !isFlowContextType(node.type)) return;

    const ctx = buildContextNode(this.project, node);
    const blocks = [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks].filter((b) =>
      canShowInteractiveBlock(b, this.inventory, this.ownedItems, this.variables),
    );

    let choiceIndex = 0;

    for (const block of blocks) {
      if (block.type === 'MediaToggleBlock') continue;
      if (block.type === 'HotspotBlock') {
        const d = block.data as {
          label?: string;
          hotspotRect?: { x: number; y: number; width: number; height: number };
          hotspotStyle?: import('../types/project').HotspotStyle;
          shape?: import('../types/project').HotspotShape;
          hotspotPath?: import('../types/project').HotspotPoint[];
          hitMask?: string;
        };
        const rect = d.hotspotRect ?? { x: 0.3, y: 0.3, width: 0.2, height: 0.2 };
        const frameW = this.overlayEl.clientWidth || 640;
        const frameH = this.overlayEl.clientHeight || 360;
        const hitMaskUrl = d.hitMask ? packMediaUrl(d.hitMask) : null;
        const snapshot = this.mediaController.getSnapshot();
        const backgroundUrl = snapshot.kind === 'image' ? snapshot.src : null;
        const backgroundFit = snapshot.fit ?? 'cover';
        const popOutActive = usesPopOutEffect(d.hotspotStyle);
        const spec = resolveHotspotPopOutSpec(d.hotspotStyle);
        let popOutUrl: string | null = null;
        let popOutKind: 'background' | 'image' | 'video' | null = null;
        let popOutFit: import('../types/project').ImageFit = 'cover';
        if (spec) {
          if (spec.kind === 'background' && backgroundUrl) {
            popOutUrl = backgroundUrl;
            popOutKind = 'background';
            popOutFit = backgroundFit;
          } else if (spec.assetPath) {
            popOutUrl = packMediaUrl(spec.assetPath) || null;
            popOutKind = spec.kind;
            popOutFit = spec.fit ?? (spec.kind === 'video' ? 'cover' : 'contain');
          }
        }

        const wrap = document.createElement('div');
        wrap.className = 'hotspot-button-wrap';
        wrap.style.position = 'absolute';
        wrap.style.left = `${rect.x * 100}%`;
        wrap.style.top = `${rect.y * 100}%`;
        wrap.style.width = `${rect.width * 100}%`;
        wrap.style.height = `${rect.height * 100}%`;
        for (const [key, value] of Object.entries(buildPopOutCssVariables(d.hotspotStyle))) {
          wrap.style.setProperty(key, value);
        }

        if (popOutActive && popOutUrl && popOutKind) {
          const layer = document.createElement('div');
          layer.className = 'hotspot-pop-out-layer';
          Object.assign(
            layer.style,
            buildBackgroundPopOutLayerStyle(d.hotspotStyle, d.shape, d.hotspotPath, hitMaskUrl) as Record<string, string>,
          );
          if (popOutKind === 'background') {
            const image = document.createElement('img');
            image.className = 'hotspot-pop-out-image';
            image.src = popOutUrl;
            image.alt = '';
            image.draggable = false;
            Object.assign(image.style, buildBackgroundPopOutImageStyle(rect, popOutFit) as Record<string, string>);
            layer.appendChild(image);
          } else if (popOutKind === 'image') {
            const image = document.createElement('img');
            image.className = 'hotspot-pop-out-image hotspot-pop-out-inline-media';
            image.src = popOutUrl;
            image.alt = '';
            image.draggable = false;
            Object.assign(image.style, buildHotspotInlineMediaStyle(popOutFit) as Record<string, string>);
            layer.appendChild(image);
          } else if (popOutKind === 'video') {
            const video = document.createElement('video');
            video.className = 'hotspot-pop-out-video hotspot-pop-out-inline-media';
            video.src = popOutUrl;
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.preload = 'metadata';
            Object.assign(video.style, buildHotspotInlineMediaStyle('cover') as Record<string, string>);
            wrap.addEventListener('mouseenter', () => {
              void video.play().catch(() => {});
            });
            wrap.addEventListener('mouseleave', () => {
              video.pause();
              video.currentTime = 0;
            });
            layer.appendChild(video);
          }
          wrap.appendChild(layer);
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.position = 'absolute';
        btn.style.inset = '0';
        btn.style.width = '100%';
        btn.style.height = '100%';
        applyHotspotButtonDom(btn, d.hotspotStyle, rect, frameW, frameH, d.label, {
          shape: d.shape,
          path: d.hotspotPath,
          hitMaskUrl,
        });
        const hoverSound = resolveHotspotHoverSound(d.hotspotStyle);
        if (hoverSound) {
          btn.addEventListener('mouseenter', () => {
            void playOneShotSound(hoverSound.path, hoverSound.volume, (path) => {
              const url = packMediaUrl(path);
              return url || null;
            });
          });
        }
        if (resolveHotspotStyle(d.hotspotStyle).clickRipple) {
          btn.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            setHotspotRippleOrigin(btn, event);
          });
        }
        btn.onclick = (event) => {
          const bounds = btn.getBoundingClientRect();
          if (bounds.width <= 0 || bounds.height <= 0) return;
          const localX = (event.clientX - bounds.left) / bounds.width;
          const localY = (event.clientY - bounds.top) / bounds.height;
          const shapeResolved = resolveHotspotShape(d.shape);
          if (
            (shapeResolved === 'path' || shapeResolved === 'ellipse') &&
            !pointInHotspotShape(localX, localY, d.shape, d.hotspotPath)
          ) {
            return;
          }
          void this.handleChoice(block);
        };
        wrap.appendChild(btn);
        this.overlayEl.appendChild(wrap);
        continue;
      }

      const d = block.data as {
        decisionText?: string;
        buttonRect?: { x: number; y: number; width: number; height: number };
        buttonStyle?: import('../types/project').ButtonStyle;
      };
      const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
      const style = d.buttonStyle ?? {};
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = d.decisionText ?? '选项';
      btn.style.position = 'absolute';
      btn.style.left = `${rect.x * 100}%`;
      btn.style.top = `${rect.y * 100}%`;
      btn.style.width = `${rect.width * 100}%`;
      btn.style.height = `${rect.height * 100}%`;
      btn.style.overflow = 'visible';
      btn.style.zIndex = '5';
      applyChoiceButtonDom(btn, style, scaleOverlayFontSize(style.fontSize ?? 16, this.overlayFrameHeight), choiceIndex);
      const voting = blockParticipatesInVote(block);
      if (voting) {
        btn.classList.add('choice-btn-live-vote');
        btn.dataset.blockId = block.id;
      }
      const live = this.liveApi.getLiveSession();
      const liveSettings = mergeLiveSessionSettings(this.project.liveSession);
      if (voting && live?.active && live.votingOpen && liveSettings.showVoteBadges) {
        const badge = document.createElement('span');
        badge.className = 'choice-live-vote-badge';
        badge.textContent = String(live.voteCountsByChoice.get(block.id) ?? 0);
        btn.appendChild(badge);
      }
      choiceIndex += 1;
      btn.onclick = () => void this.handleChoice(block);
      this.overlayEl.appendChild(btn);
    }
  }

  private refreshCurrentOverlays() {
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node || !isFlowContextType(node.type)) return;
    const timing = buildShowTimingContext(node, this.phase, this.endChoicesRevealed, this.project);
    this.renderOverlays(node, timing);
  }

  /** 仅更新投票角标，避免整页重绘选项导致闪烁 */
  private refreshLiveVoteBadges() {
    const live = this.liveApi.getLiveSession();
    const liveSettings = mergeLiveSessionSettings(this.project.liveSession);
    const showBadges = Boolean(live?.active && live.votingOpen && liveSettings.showVoteBadges);

    for (const btn of Array.from(this.overlayEl.querySelectorAll<HTMLButtonElement>('.choice-btn-live-vote'))) {
      if (!showBadges) {
        btn.querySelector('.choice-live-vote-badge')?.remove();
        continue;
      }
      const blockId = btn.dataset.blockId;
      if (!blockId) continue;
      const count = live.voteCountsByChoice.get(blockId) ?? 0;
      let badge = btn.querySelector('.choice-live-vote-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'choice-live-vote-badge';
        btn.appendChild(badge);
      }
      badge.textContent = String(count);
    }
  }

  private renderOverlays(node: FmvProjectNode, timingCtx: ShowTimingContext) {
    this.clearOverlay();
    if (!isFlowContextType(node.type)) return;

    const ctx = buildContextNode(this.project, node);
    const imgs = filterOverlayBlocks(ctx.blocks.imageBlocks, timingCtx, 'ImageBlock');
    const texts = filterOverlayBlocks(ctx.blocks.textBlocks, timingCtx, 'TextBlock');

    for (const img of imgs) {
      const d = img.data as {
        image?: string;
        x?: number;
        y?: number;
        width?: number;
        height?: number;
        opacity?: number;
        cornerRadius?: number;
        edgeSoftness?: number;
        kenBurns?: import('../types/project').KenBurnsSettings;
      };
      if (!d.image) continue;
      const src = packMediaUrl(d.image);
      if (!src) continue;
      mountContextOverlayImage(this.overlayEl, {
        src,
        rect: {
          x: d.x ?? 0,
          y: d.y ?? 0,
          width: d.width ?? 0.3,
          height: d.height ?? 0.3,
        },
        opacity: d.opacity ?? 1,
        cornerRadius: d.cornerRadius,
        edgeSoftness: d.edgeSoftness,
        kenBurns: d.kenBurns,
        frameHeight: this.overlayFrameHeight,
      });
    }

    for (const txt of texts) {
      const d = txt.data as { text?: string; x?: number; y?: number; fontSize?: number; color?: string };
      const el = document.createElement('div');
      el.className = 'overlay-text';
      el.textContent = d.text ?? '';
      el.style.left = `${(d.x ?? 0) * 100}%`;
      el.style.top = `${(d.y ?? 0) * 100}%`;
      el.style.fontSize = `${scaleOverlayFontSize(d.fontSize ?? 24, this.overlayFrameHeight)}px`;
      el.style.color = d.color ?? '#fff';
      this.overlayEl.appendChild(el);
    }

    this.renderInteractiveBlocks(node);
    this.renderMediaToggleBlocks(node, timingCtx);
  }

  private renderMediaToggleBlocks(node: FmvProjectNode, timingCtx: ShowTimingContext) {
    if (!isFlowContextType(node.type)) return;
    const ctx = buildContextNode(this.project, node);
    const blocks = filterMediaToggleBlocks(ctx.blocks.mediaToggleBlocks, timingCtx, this.variables);

    for (const block of blocks) {
      const d = block.data as {
        label?: string;
        mediaType?: 'image' | 'video';
        mediaPath?: string;
        mediaLoop?: boolean;
        buttonStyle?: import('../types/project').ButtonStyle;
      };
      const mediaRect = getMediaToggleMediaRect(block);
      if (this.activeMediaToggleIds.has(block.id)) {
        const src = d.mediaPath ? packMediaUrl(d.mediaPath) : null;
        if (src) {
          const fit = cssObjectFit(getMediaToggleFit(block));
          const opacity = getMediaToggleOpacity(block);
          if (d.mediaType === 'video') {
            const video = document.createElement('video');
            video.className = 'media-toggle-overlay-video';
            video.src = src;
            video.style.position = 'absolute';
            video.style.left = `${mediaRect.x * 100}%`;
            video.style.top = `${mediaRect.y * 100}%`;
            video.style.width = `${mediaRect.width * 100}%`;
            video.style.height = `${mediaRect.height * 100}%`;
            video.style.objectFit = fit;
            video.style.opacity = String(opacity);
            video.style.pointerEvents = 'none';
            video.muted = true;
            video.playsInline = true;
            video.loop = d.mediaLoop !== false;
            video.autoplay = true;
            this.overlayEl.appendChild(video);
          } else {
            const image = document.createElement('img');
            image.className = 'media-toggle-overlay-image';
            image.src = src;
            image.alt = '';
            image.draggable = false;
            image.style.position = 'absolute';
            image.style.left = `${mediaRect.x * 100}%`;
            image.style.top = `${mediaRect.y * 100}%`;
            image.style.width = `${mediaRect.width * 100}%`;
            image.style.height = `${mediaRect.height * 100}%`;
            image.style.objectFit = fit;
            image.style.opacity = String(opacity);
            image.style.pointerEvents = 'none';
            this.overlayEl.appendChild(image);
          }
        }
      }

      const rect = getMediaToggleButtonRect(block);
      const style = d.buttonStyle ?? {};
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = d.label ?? '播放';
      const participatesInVote = blockParticipatesInVote(block);
      const extraClasses = `media-toggle-btn${this.activeMediaToggleIds.has(block.id) ? ' is-active' : ''}${participatesInVote ? ' choice-btn-live-vote' : ''}`;
      btn.style.position = 'absolute';
      btn.style.left = `${rect.x * 100}%`;
      btn.style.top = `${rect.y * 100}%`;
      btn.style.width = `${rect.width * 100}%`;
      btn.style.height = `${rect.height * 100}%`;
      btn.style.zIndex = '5';
      if (participatesInVote) btn.dataset.blockId = block.id;
      applyChoiceButtonDom(
        btn,
        style,
        scaleOverlayFontSize(style.fontSize ?? 16, this.overlayFrameHeight),
        0,
        extraClasses,
      );
      const live = this.liveApi.getLiveSession();
      const liveSettings = mergeLiveSessionSettings(this.project.liveSession);
      if (participatesInVote && live?.active && live.votingOpen && liveSettings.showVoteBadges) {
        const badge = document.createElement('span');
        badge.className = 'choice-live-vote-badge';
        badge.textContent = String(live.voteCountsByChoice.get(block.id) ?? 0);
        btn.appendChild(badge);
      }
      btn.onclick = () => {
        const opening = !this.activeMediaToggleIds.has(block.id);
        if (opening) {
          applyVariableEffects(getBlockVariableEffects(block), this.variables);
        }
        this.activeMediaToggleIds = toggleMediaLayer(this.activeMediaToggleIds, block, blocks);
        this.refreshCurrentOverlays();
        this.liveApi.emit();
      };
      this.overlayEl.appendChild(btn);
    }
  }

  private async syncNodeAudio(node: FmvProjectNode, timingCtx: ShowTimingContext) {
    const blocks = filterAudioBlocks(getNodeAudioBlocks(node), timingCtx);
    const alignVideo =
      timingCtx.phase === 'main' && !timingCtx.showChoices ? this.mediaController.getFrontVideo() : null;
    await playAudioBlocksAligned(
      blocks,
      (path) => {
        const url = packMediaUrl(path);
        return url || null;
      },
      this.activeAudios,
      alignVideo,
    );
  }

  private setupImageAdvance(node: FmvProjectNode) {
    this.clearImageAdvance();
    this.imageAdvanceLock = false;
    if (getLesson(node)) return;
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(this.project, node))) {
      return;
    }
    const mode = getImageAdvanceMode(node);
    if (imageAdvanceOnClick(mode)) {
      this.stageEl.classList.add('player-stage-clickable');
      this.stageClickHandler = event => {
        if (event.target instanceof Element && event.target.closest('.lesson-dock')) return;
        void this.advanceFromImage();
      };
      this.stageEl.addEventListener('click', this.stageClickHandler);
    }
    if (imageAdvanceOnAuto(mode)) {
      this.imageAdvanceTimer = window.setTimeout(() => {
        void this.advanceFromImage();
      }, getImageAutoAdvanceMs(node));
    }
  }

  private async advanceFromImage() {
    if (this.imageAdvanceLock) return;
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node || !isImagePageNodeType(node.type)) return;
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(this.project, node))) return;
    this.imageAdvanceLock = true;
    this.clearImageAdvance();
    const next = resolveNextAfterVideo(this.project, node);
    this.imageAdvanceLock = false;
    if (next) {
      await this.playNode(next);
    } else {
      this.setStatus('播放结束');
    }
  }

  private setupVideoAdvance(node: FmvProjectNode) {
    this.clearImageAdvance();
    if (node.type !== 'Video') return;
    const mode = getVideoAdvanceMode(node);
    if (imageAdvanceOnClick(mode)) {
      this.stageEl.classList.add('player-stage-clickable');
      this.stageClickHandler = () => void this.advanceFromVideo();
      this.stageEl.addEventListener('click', this.stageClickHandler);
    }
  }

  private async advanceFromVideo() {
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node || node.type !== 'Video') return;
    this.clearImageAdvance();
    const next = resolveNextAfterVideo(this.project, node);
    if (next) {
      await this.playNode(next);
    } else {
      this.setStatus('播放结束');
    }
  }

  private scheduleVideoPostEndAdvance(node: FmvProjectNode) {
    if (node.type !== 'Video' || getVideoAdvanceMode(node) !== 'clickOrAuto') return;
    if (this.imageAdvanceTimer !== null) return;
    this.imageAdvanceTimer = window.setTimeout(() => {
      this.imageAdvanceTimer = null;
      void this.advanceFromVideo();
    }, getMediaAutoAdvanceMs(node));
  }

  private async playNode(nodeId: string | null) {
    if (!this.stageEl.classList.contains('lesson-project')) return this.enterNode(nodeId);
    if (this.changingPage) return;
    this.changingPage = true;
    this.clearOverlay();
    this.liveApi.emit();
    try {
      await this.enterNode(nodeId);
    } finally {
      this.changingPage = false;
      this.liveApi.emit();
    }
  }

  private async enterNode(nodeId: string | null) {
    if (!nodeId) {
      this.setStatus('无法找到入口节点');
      return;
    }
    const node = getNodeById(this.project, nodeId);
    if (!node) {
      this.setStatus(`节点不存在: ${nodeId}`);
      return;
    }
    const fromNode = getNodeById(this.project, this.currentNodeId);
    stopActiveAudios(this.activeAudios);
    this.activeMediaToggleIds.clear();
    this.clearImageAdvance();
    this.hideFailedPanel();
    this.hideEndPanel();
    this.clearAnalyticsAdvance();
    this.endChoicesRevealed = false;
    applyVariableEffects(getNodeVariableEffects(node), this.variables);

    if (node.type === 'End') {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.endChoicesRevealed = false;
      this.clearOverlay();
      await this.applyStageForNode(node, fromNode, 'main');
      await this.syncNodeAudio(node, { phase: 'main', showChoices: false });
      this.renderEndPanel(node);
      this.setStatus(`结局: ${getEndData(node).title ?? 'End'}`);
      this.teacherPanel?.syncNavState();
      this.liveApi.emit();
      return;
    }

    if (node.type === 'Failed') {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.endChoicesRevealed = false;
      this.clearOverlay();
      await this.applyStageForNode(node, fromNode, 'main');
      await this.syncNodeAudio(node, { phase: 'main', showChoices: false });
      this.renderFailedPanel(node);
      this.setStatus(`失败: ${getFailedData(node).title ?? 'Failed'}`);
      this.teacherPanel?.syncNavState();
      this.liveApi.emit();
      return;
    }

    if (node.type === 'LiveAnalytics') {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.endChoicesRevealed = false;
      this.clearOverlay();
      await this.applyStageForNode(node, fromNode, 'main');
      await this.syncNodeAudio(node, { phase: 'main', showChoices: false });
      this.setupAnalyticsAdvance(node);
      this.setStatus(`现场统计: ${(node.data as { title?: string }).title ?? 'LiveAnalytics'}`);
      this.teacherPanel?.syncNavState();
      this.liveApi.emit();
      return;
    }

    if (isImagePageNodeType(node.type)) {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.setStatus(`${node.type === 'ImageContext' ? '图片上下文' : '图片'}: ${(node.data as { title?: string }).title ?? node.type}`);
      const imageTiming = buildShowTimingContext(node, 'main', false, this.project);
      await this.applyStageForNode(node, fromNode, 'main');
      await this.syncNodeAudio(node, imageTiming);
      this.renderOverlays(node, imageTiming);
      this.setupImageAdvance(node);
      this.liveApi.imageVisit++;
      this.teacherPanel?.syncNavState();
      this.liveApi.emit();
      return;
    }

    if (node.type !== 'Video' && node.type !== 'VideoContext') {
      this.teacherPanel?.syncNavState();
      this.liveApi.emit();
      return;
    }

    this.currentNodeId = nodeId;
    this.phase = 'main';
    this.endChoicesRevealed = false;
    this.setStatus(`播放: ${(node.data as { title?: string }).title ?? node.type}`);

    const videoTiming = buildShowTimingContext(node, 'main', false, this.project);
    await this.applyStageForNode(node, fromNode, 'main');
    await this.syncNodeAudio(node, videoTiming);
    this.renderOverlays(node, videoTiming);
    if (node.type === 'Video') {
      this.setupVideoAdvance(node);
    }
    this.teacherPanel?.syncNavState();
    this.liveApi.emit();
  }

  private async handleEnded() {
    if (this.changingPage) return;
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node) return;

    const frontVideo = this.mediaController.getFrontVideo();

    if (
      node.type === 'VideoContext' &&
      this.phase === 'main' &&
      isLoopingMain(node) &&
      this.isBranchUiVisible(node)
    ) {
      return;
    }

    if (node.type === 'VideoContext' && this.phase === 'idle' && hasIdleLoop(node)) {
      if (isIdleVideoLooping(node) && frontVideo) {
        frontVideo.currentTime = 0;
        void frontVideo.play();
      }
      return;
    }

    if (this.phase === 'main' && hasIdleLoop(node)) {
      this.phase = 'idle';
      this.endChoicesRevealed = false;
      const idleTiming = buildShowTimingContext(node, 'idle', false, this.project);
      await this.applyStageForNode(node, node, 'idle', 'internal');
      await this.syncNodeAudio(node, idleTiming);
      this.renderOverlays(node, idleTiming);
      this.liveApi.emit();
      return;
    }

    if (node.type === 'VideoContext' && shouldShowChoicesOnEnd(node, this.phase)) {
      this.endChoicesRevealed = true;
      const endTiming = buildShowTimingContext(node, this.phase, true, this.project);
      this.renderOverlays(node, endTiming);
      await this.syncNodeAudio(node, endTiming);
      this.liveApi.emit();
      return;
    }

    if (node.type === 'Video' && !videoShouldAutoAdvanceOnEnded(node)) {
      this.scheduleVideoPostEndAdvance(node);
      return;
    }

    const next = resolveNextAfterVideo(this.project, node);
    if (next) {
      await this.playNode(next);
    } else {
      this.setStatus('播放结束');
    }
  }

  private async handleChoice(block: FmvProjectNode) {
    if (!canShowInteractiveBlock(block, this.inventory, this.ownedItems, this.variables)) return;

    const click = resolveClickSoundForBlock(block, this.project);
    if (click) {
      void playOneShotSound(click.path, click.volume, (path) => {
        const url = packMediaUrl(path);
        return url || null;
      });
    }

    applyVariableEffects(getBlockVariableEffects(block), this.variables);

    const dest = applyBlockClick(block, this.inventory, this.ownedItems);
    const giving = (block.data as { givingItem?: string }).givingItem;
    if (giving) {
      this.inventory.add(giving);
      if (!this.ownedItems.has(giving)) {
        this.ownedItems.set(giving, { id: giving, name: giving });
      }
    }
    this.endChoicesRevealed = false;
    const live = this.liveApi.getLiveSession();
    if (!this.stageEl.classList.contains('lesson-project') && live?.active && live.votingOpen) {
      await live.finishAudienceVote();
    }
    if (dest) await this.playNode(dest);
  }
}

try {
  const project = loadProject();
  const player = new StandalonePlayer(project);
  player.start();
} catch (error) {
  const status = document.getElementById('status');
  if (status) status.textContent = `加载失败: ${(error as Error).message}`;
}
