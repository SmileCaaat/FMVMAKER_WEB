import './player.css';
import type { FmvProject, FmvProjectNode, InventoryItem } from '../types/project';
import { isFlowContextType, isImagePageNodeType } from '../lib/contextNodeTypes';
import {
  getImageAdvanceMode,
  getImageAutoAdvanceMs,
  getImagePageStyle,
  getImagePath,
  imageAdvanceOnAuto,
  imageAdvanceOnClick,
} from '../lib/imagePageRuntime';
import { applyKenBurnsToElement } from '../lib/kenBurns';
import {
  applyBlockClick,
  buildContextNode,
  canShowInteractiveBlock,
  contextHasInteractiveBlocks,
  filterOverlayBlocks,
  getIdleVideo,
  getMainVideo,
  getNodeById,
  hasIdleLoop,
  isLoopingMain,
  resolveEntryNodeId,
  resolveNextAfterVideo,
  shouldShowChoicesOnEnd,
  type PlayerPhase,
} from '../lib/runtimeEngine';
import {
  filterAudioBlocks,
  getNodeAudioBlocks,
  playAudioBlocks,
  type ActiveAudioHandle,
} from '../lib/nodeAudioRuntime';
import { playOneShotSound, resolveClickSoundForBlock } from '../lib/buttonClickRuntime';

function loadProject(): FmvProject {
  const el = document.getElementById('fmv-project-data');
  if (!el?.textContent?.trim()) {
    throw new Error('未找到项目数据');
  }
  return JSON.parse(el.textContent) as FmvProject;
}

function mediaUrl(relativePath: string): string {
  if (!relativePath) return '';
  return relativePath.split('/').map(encodeURIComponent).join('/');
}

class StandalonePlayer {
  private project: FmvProject;
  private stageEl: HTMLElement;
  private videoEl: HTMLVideoElement;
  private pageImageEl: HTMLImageElement;
  private overlayEl: HTMLElement;
  private statusEl: HTMLElement;
  private currentNodeId: string | null = null;
  private phase: PlayerPhase = 'main';
  private showChoices = false;
  private inventory = new Set<string>();
  private ownedItems = new Map<string, InventoryItem & { wasUsed?: boolean }>();
  private activeAudios: ActiveAudioHandle[] = [];
  private imageAdvanceLock = false;
  private imageAdvanceTimer: number | null = null;
  private stageClickHandler: (() => void) | null = null;

  constructor(project: FmvProject) {
    this.project = project;
    this.stageEl = document.querySelector('.player-stage') as HTMLElement;
    this.videoEl = document.getElementById('video') as HTMLVideoElement;
    this.pageImageEl = document.getElementById('page-image') as HTMLImageElement;
    this.overlayEl = document.getElementById('overlay') as HTMLElement;
    this.statusEl = document.getElementById('status') as HTMLElement;
    document.title = project.projectName || 'FmvMaker';
  }

  start() {
    const entry = resolveEntryNodeId(this.project);
    void this.playNode(entry);
  }

  private setStatus(text: string) {
    this.statusEl.textContent = text;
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

  private renderInteractiveBlocks(node: FmvProjectNode) {
    if (!this.showChoices || !isFlowContextType(node.type)) return;

    const ctx = buildContextNode(this.project, node);
    const blocks = [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks].filter((b) =>
      canShowInteractiveBlock(b, this.inventory, this.ownedItems),
    );

    for (const block of blocks) {
      if (block.type === 'HotspotBlock') {
        const d = block.data as {
          label?: string;
          hotspotRect?: { x: number; y: number; width: number; height: number };
        };
        const rect = d.hotspotRect ?? { x: 0.3, y: 0.3, width: 0.2, height: 0.2 };
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hotspot-button';
        btn.title = d.label ?? '热区';
        btn.style.left = `${rect.x * 100}%`;
        btn.style.top = `${rect.y * 100}%`;
        btn.style.width = `${rect.width * 100}%`;
        btn.style.height = `${rect.height * 100}%`;
        btn.onclick = () => void this.handleChoice(block);
        this.overlayEl.appendChild(btn);
        continue;
      }

      const d = block.data as {
        decisionText?: string;
        buttonRect?: { x: number; y: number; width: number; height: number };
        buttonStyle?: { backgroundColor?: string; color?: string; borderRadius?: number; fontSize?: number };
      };
      const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
      const style = d.buttonStyle ?? {};
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-button';
      btn.textContent = d.decisionText ?? '选项';
      btn.style.left = `${rect.x * 100}%`;
      btn.style.top = `${rect.y * 100}%`;
      btn.style.width = `${rect.width * 100}%`;
      btn.style.height = `${rect.height * 100}%`;
      btn.style.backgroundColor = style.backgroundColor ?? '#2563eb';
      btn.style.color = style.color ?? '#fff';
      btn.style.borderRadius = `${style.borderRadius ?? 8}px`;
      btn.style.fontSize = `${style.fontSize ?? 16}px`;
      btn.onclick = () => void this.handleChoice(block);
      this.overlayEl.appendChild(btn);
    }
  }

  private renderOverlays(node: FmvProjectNode, currentPhase: PlayerPhase) {
    this.clearOverlay();
    if (!isFlowContextType(node.type)) return;

    const ctx = buildContextNode(this.project, node);
    const imgs = filterOverlayBlocks(ctx.blocks.imageBlocks, currentPhase, 'ImageBlock');
    const texts = filterOverlayBlocks(ctx.blocks.textBlocks, currentPhase, 'TextBlock');

    for (const img of imgs) {
      const d = img.data as { image?: string; x?: number; y?: number; width?: number; height?: number; opacity?: number };
      if (!d.image) continue;
      const el = document.createElement('img');
      el.className = 'overlay-image';
      el.src = mediaUrl(d.image);
      el.alt = '';
      el.style.left = `${(d.x ?? 0) * 100}%`;
      el.style.top = `${(d.y ?? 0) * 100}%`;
      el.style.width = `${(d.width ?? 0.3) * 100}%`;
      el.style.height = `${(d.height ?? 0.3) * 100}%`;
      el.style.opacity = String(d.opacity ?? 1);
      this.overlayEl.appendChild(el);
    }

    for (const txt of texts) {
      const d = txt.data as { text?: string; x?: number; y?: number; fontSize?: number; color?: string };
      const el = document.createElement('div');
      el.className = 'overlay-text';
      el.textContent = d.text ?? '';
      el.style.left = `${(d.x ?? 0) * 100}%`;
      el.style.top = `${(d.y ?? 0) * 100}%`;
      el.style.fontSize = `${d.fontSize ?? 24}px`;
      el.style.color = d.color ?? '#fff';
      this.overlayEl.appendChild(el);
    }

    this.renderInteractiveBlocks(node);
  }

  private async syncNodeAudio(node: FmvProjectNode, currentPhase: PlayerPhase) {
    const blocks = filterAudioBlocks(getNodeAudioBlocks(node), currentPhase);
    await playAudioBlocks(blocks, (path) => mediaUrl(path), this.activeAudios);
  }

  private hidePageImage() {
    this.pageImageEl.hidden = true;
    this.pageImageEl.removeAttribute('src');
    applyKenBurnsToElement(this.pageImageEl);
    this.stageEl.style.backgroundColor = '#000';
  }

  private showPageImage(node: FmvProjectNode) {
    const path = getImagePath(node);
    const style = getImagePageStyle(node);
    this.videoEl.hidden = true;
    this.videoEl.pause();
    this.videoEl.removeAttribute('src');
    if (!path) {
      this.hidePageImage();
      return;
    }
    this.pageImageEl.src = mediaUrl(path);
    this.pageImageEl.style.objectFit = style.fit;
    applyKenBurnsToElement(this.pageImageEl, style.kenBurns);
    this.stageEl.style.backgroundColor = style.backgroundColor;
    this.pageImageEl.hidden = false;
  }

  private setupImageAdvance(node: FmvProjectNode) {
    this.clearImageAdvance();
    this.imageAdvanceLock = false;
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(this.project, node))) {
      return;
    }
    const mode = getImageAdvanceMode(node);
    if (imageAdvanceOnClick(mode)) {
      this.stageEl.classList.add('player-stage-clickable');
      this.stageClickHandler = () => void this.advanceFromImage();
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

  private loadVideo(path: string, loop: boolean) {
    this.hidePageImage();
    this.videoEl.hidden = false;
    if (!path) {
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      return;
    }
    this.videoEl.src = mediaUrl(path);
    this.videoEl.loop = loop;
    this.videoEl.onended = loop ? null : () => void this.handleEnded();
    void this.videoEl.play().catch(() => {
      this.setStatus('点击页面以开始播放');
      const resume = () => {
        void this.videoEl.play();
        document.body.removeEventListener('click', resume);
      };
      document.body.addEventListener('click', resume, { once: true });
    });
  }

  private async playNode(nodeId: string | null) {
    if (!nodeId) {
      this.setStatus('无法找到入口节点');
      return;
    }
    const node = getNodeById(this.project, nodeId);
    if (!node) {
      this.setStatus(`节点不存在: ${nodeId}`);
      return;
    }
    this.clearImageAdvance();
    if (node.type === 'End') {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.setStatus('到达结束节点');
      this.loadVideo('', false);
      this.showChoices = false;
      this.clearOverlay();
      await this.syncNodeAudio(node, 'main');
      return;
    }
    if (isImagePageNodeType(node.type)) {
      this.currentNodeId = nodeId;
      this.phase = 'main';
      this.setStatus(`${node.type === 'ImageContext' ? '图片上下文' : '图片'}: ${(node.data as { title?: string }).title ?? node.type}`);
      this.showPageImage(node);
      this.renderOverlays(node, 'main');
      await this.syncNodeAudio(node, 'main');
      if (node.type === 'ImageContext') {
        this.showChoices = contextHasInteractiveBlocks(buildContextNode(this.project, node));
        this.renderOverlays(node, 'main');
      } else {
        this.showChoices = false;
      }
      this.setupImageAdvance(node);
      return;
    }
    if (node.type !== 'Video' && node.type !== 'VideoContext') {
      await this.syncNodeAudio(node, 'main');
      const next = resolveNextAfterVideo(this.project, node);
      if (next) await this.playNode(next);
      return;
    }

    this.currentNodeId = nodeId;
    this.phase = 'main';
    this.showChoices = false;
    this.setStatus(`播放: ${(node.data as { title?: string }).title ?? node.type}`);

    this.loadVideo(getMainVideo(node), isLoopingMain(node));
    this.renderOverlays(node, 'main');
    await this.syncNodeAudio(node, 'main');

    if (node.type === 'VideoContext' && isLoopingMain(node)) {
      this.showChoices = true;
      this.renderOverlays(node, 'main');
    }
  }

  private async handleEnded() {
    const node = getNodeById(this.project, this.currentNodeId);
    if (!node) return;

    if (this.phase === 'main' && hasIdleLoop(node)) {
      this.phase = 'idle';
      this.loadVideo(getIdleVideo(node), true);
      this.showChoices = true;
      this.renderOverlays(node, 'idle');
      await this.syncNodeAudio(node, 'idle');
      return;
    }

    if (node.type === 'VideoContext' && shouldShowChoicesOnEnd(node, this.phase)) {
      this.showChoices = true;
      this.renderOverlays(node, this.phase);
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
    if (!canShowInteractiveBlock(block, this.inventory, this.ownedItems)) return;

    const click = resolveClickSoundForBlock(block, this.project);
    if (click) {
      void playOneShotSound(click.path, click.volume, (path) => mediaUrl(path));
    }

    const dest = applyBlockClick(block, this.inventory, this.ownedItems);
    const giving = (block.data as { givingItem?: string }).givingItem;
    if (giving) {
      this.inventory.add(giving);
      if (!this.ownedItems.has(giving)) {
        this.ownedItems.set(giving, { id: giving, name: giving });
      }
    }
    this.showChoices = false;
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
