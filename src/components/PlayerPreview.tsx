import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createObjectUrl } from '../lib/fileSystem';
import { playOneShotSound, resolveClickSoundForBlock } from '../lib/buttonClickRuntime';
import { OVERLAY_REFERENCE_HEIGHT, scaleOverlayFontSize } from '../lib/overlayLayout';
import {
  filterAudioBlocks,
  getNodeAudioBlocks,
  playAudioBlocks,
  stopActiveAudios,
  type ActiveAudioHandle,
} from '../lib/nodeAudioRuntime';
import {
  applyBlockClick,
  buildContextNode,
  canShowInteractiveBlock,
  contextHasInteractiveBlocks,
  filterOverlayBlocks,
  getNodeById,
  hasIdleLoop,
  isLoopingMain,
  isMediaPageNode,
  resolveEntryNodeId,
  resolveNextAfterVideo,
  shouldShowChoicesOnEnd,
  type PlayerPhase,
} from '../lib/runtimeEngine';
import { isFlowContextType, isImagePageNodeType } from '../lib/contextNodeTypes';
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
import {
  applyVariableEffects,
  buildScoreSummaryLines,
  createInitialVariables,
  getBlockVariableEffects,
  getNodeVariableEffects,
} from '../lib/variableRuntime';
import {
  getImageAdvanceMode,
  getImageAutoAdvanceMs,
  imageAdvanceOnAuto,
  imageAdvanceOnClick,
} from '../lib/imagePageRuntime';
import { buildStageMediaForNode, getStageBackgroundColor } from '../lib/nodeStageMedia';
import { EMPTY_STAGE_MEDIA, hasVisibleStageMedia } from '../lib/stageMediaRuntime';
import { buildTransitionPlan, resolveTransition } from '../lib/transitionRuntime';
import { useProjectStore } from '../store/useProjectStore';
import PlayerStageMedia, { type PlayerStageMediaHandle } from './player/PlayerStageMedia';
import type { FmvProjectNode, InventoryItem } from '../types/project';

export default function PlayerPreview() {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const getProjectJson = useProjectStore((s) => s.getProjectJson);
  const setMode = useProjectStore((s) => s.setMode);
  const nodes = useProjectStore((s) => s.nodes);
  const buttonClickSound = useProjectStore((s) => s.buttonClickSound);
  const buttonClickSoundVolume = useProjectStore((s) => s.buttonClickSoundVolume);

  const project = useMemo(
    () => getProjectJson(),
    [getProjectJson, nodes, buttonClickSound, buttonClickSoundVolume],
  );

  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [phase, setPhase] = useState<PlayerPhase>('main');
  const [stageBackground, setStageBackground] = useState('#000000');
  const [mediaRevision, setMediaRevision] = useState(0);
  const [showChoices, setShowChoices] = useState(false);
  const [overlayImages, setOverlayImages] = useState<FmvProjectNode[]>([]);
  const [overlayTexts, setOverlayTexts] = useState<FmvProjectNode[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [inventory, setInventory] = useState<Set<string>>(new Set());
  const [ownedItems, setOwnedItems] = useState<Map<string, InventoryItem & { wasUsed?: boolean }>>(new Map());
  const [status, setStatus] = useState('');
  const [jumpTarget, setJumpTarget] = useState('');
  const variablesRef = useRef<Map<string, number>>(new Map());
  const [variablesTick, setVariablesTick] = useState(0);

  const bumpVariables = useCallback(() => {
    setVariablesTick((t) => t + 1);
  }, []);

  const stageMediaRef = useRef<PlayerStageMediaHandle>(null);
  const overlayFrameRef = useRef<HTMLDivElement>(null);
  const [overlayFrameHeight, setOverlayFrameHeight] = useState(OVERLAY_REFERENCE_HEIGHT);
  const urlCache = useRef<string[]>([]);
  const activeAudios = useRef<ActiveAudioHandle[]>([]);
  const imageAdvanceLock = useRef(false);

  const playableNodes = useMemo(
    () => project.nodes.filter((n) => isMediaPageNode(n)),
    [project.nodes],
  );

  const currentNode = useMemo(
    () => getNodeById(project, currentNodeId),
    [project, currentNodeId],
  );

  const imagePageInteractive = useMemo(() => {
    if (!currentNode || !isFlowContextType(currentNode.type)) return false;
    return contextHasInteractiveBlocks(buildContextNode(project, currentNode));
  }, [project, currentNode]);

  const hasCurrentImageMedia = useMemo(() => {
    void mediaRevision;
    return hasVisibleStageMedia(stageMediaRef.current?.getSnapshot());
  }, [mediaRevision, currentNodeId]);

  const imageClickAdvance =
    currentNode &&
    isImagePageNodeType(currentNode.type) &&
    hasCurrentImageMedia &&
    !imagePageInteractive &&
    imageAdvanceOnClick(getImageAdvanceMode(currentNode));

  const revokeUrls = useCallback(() => {
    stopActiveAudios(activeAudios.current);
    urlCache.current.forEach((u) => URL.revokeObjectURL(u));
    urlCache.current = [];
  }, []);

  const syncNodeAudio = useCallback(
    async (node: FmvProjectNode, currentPhase: PlayerPhase) => {
      if (!dirHandle) {
        stopActiveAudios(activeAudios.current);
        return;
      }
      const blocks = filterAudioBlocks(getNodeAudioBlocks(node), currentPhase);
      await playAudioBlocks(blocks, async (path) => {
        const url = await createObjectUrl(dirHandle, path);
        if (url) urlCache.current.push(url);
        return url;
      }, activeAudios.current);
    },
    [dirHandle],
  );

  const resolveMediaUrl = useCallback(
    async (path: string) => {
      if (!dirHandle || !path?.trim()) return null;
      const url = await createObjectUrl(dirHandle, path);
      if (url) urlCache.current.push(url);
      return url;
    },
    [dirHandle],
  );

  const applyStageForNode = useCallback(
    async (
      toNode: FmvProjectNode,
      fromNode: FmvProjectNode | null,
      currentPhase: PlayerPhase,
      transitionRole: 'enter' | 'internal' = 'enter',
    ) => {
      const nextSnapshot = await buildStageMediaForNode(toNode, currentPhase, resolveMediaUrl);
      const fromSnapshot = stageMediaRef.current?.getSnapshot() ?? EMPTY_STAGE_MEDIA;
      const exit = fromNode
        ? resolveTransition(project, fromNode, 'exit')
        : { mode: 'none' as const, durationMs: 0 };
      const enter =
        transitionRole === 'internal'
          ? resolveTransition(project, toNode, 'internal')
          : resolveTransition(project, toNode, 'enter');
      const plan =
        transitionRole === 'internal'
          ? buildTransitionPlan(enter, enter, fromSnapshot, nextSnapshot)
          : buildTransitionPlan(exit, enter, fromSnapshot, nextSnapshot);
      await stageMediaRef.current?.transitionTo(nextSnapshot, plan);
      setStageBackground(getStageBackgroundColor(nextSnapshot));
      setMediaRevision((r) => r + 1);
    },
    [project, resolveMediaUrl],
  );

  const updateOverlays = useCallback(
    async (node: FmvProjectNode, currentPhase: PlayerPhase) => {
      if (!isFlowContextType(node.type)) {
        setOverlayImages([]);
        setOverlayTexts([]);
        return;
      }
      const ctx = buildContextNode(project, node);
      const imgs = filterOverlayBlocks(ctx.blocks.imageBlocks, currentPhase, 'ImageBlock');
      const texts = filterOverlayBlocks(ctx.blocks.textBlocks, currentPhase, 'TextBlock');
      setOverlayImages(imgs);
      setOverlayTexts(texts);

      if (!dirHandle) return;
      const urls: Record<string, string> = {};
      for (const img of imgs) {
        const path = (img.data as { image?: string }).image;
        if (path) {
          const u = await createObjectUrl(dirHandle, path);
          if (u) {
            urlCache.current.push(u);
            urls[img.id] = u;
          }
        }
      }
      setImageUrls(urls);
    },
    [project, dirHandle],
  );

  const playNode = useCallback(
    async (nodeId: string | null) => {
      if (!nodeId) {
        setStatus('无法找到入口节点');
        return;
      }
      const node = getNodeById(project, nodeId);
      if (!node) {
        setStatus(`节点不存在: ${nodeId}`);
        return;
      }
      imageAdvanceLock.current = false;
      const fromNode = getNodeById(project, currentNodeId);
      if (getNodeVariableEffects(node)?.length) {
        applyVariableEffects(getNodeVariableEffects(node), variablesRef.current);
        bumpVariables();
      }
      if (node.type === 'End') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setShowChoices(false);
        setOverlayImages([]);
        setOverlayTexts([]);
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, 'main');
        setStatus(`结局: ${getEndData(node).title ?? 'End'}`);
        return;
      }
      if (node.type === 'Failed') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setShowChoices(false);
        setOverlayImages([]);
        setOverlayTexts([]);
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, 'main');
        setStatus(`失败: ${getFailedData(node).title ?? 'Failed'}`);
        return;
      }
      if (isImagePageNodeType(node.type)) {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setStatus(`${node.type === 'ImageContext' ? '图片上下文' : '图片'}: ${(node.data as { title?: string }).title ?? node.type}`);
        await applyStageForNode(node, fromNode, 'main');
        await updateOverlays(node, 'main');
        await syncNodeAudio(node, 'main');
        if (node.type === 'ImageContext') {
          const ctx = buildContextNode(project, node);
          setShowChoices(contextHasInteractiveBlocks(ctx));
        } else {
          setShowChoices(false);
          setOverlayImages([]);
          setOverlayTexts([]);
        }
        return;
      }
      if (node.type !== 'Video' && node.type !== 'VideoContext') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setShowChoices(false);
        await syncNodeAudio(node, 'main');
        const next = resolveNextAfterVideo(project, node);
        if (next) await playNode(next);
        return;
      }

      setCurrentNodeId(nodeId);
      setPhase('main');
      setShowChoices(false);
      setStatus(`播放: ${(node.data as { title?: string }).title ?? node.type}`);

      await applyStageForNode(node, fromNode, 'main');
      await updateOverlays(node, 'main');
      await syncNodeAudio(node, 'main');

      if (node.type === 'VideoContext' && isLoopingMain(node)) {
        setShowChoices(true);
      }
    },
    [project, currentNodeId, applyStageForNode, updateOverlays, syncNodeAudio, bumpVariables],
  );

  const resetPlayerInventory = useCallback(() => {
    setInventory(new Set());
    setOwnedItems(new Map());
  }, []);

  const resetPlayerVariables = useCallback(() => {
    variablesRef.current = createInitialVariables(project);
    bumpVariables();
  }, [project, bumpVariables]);

  const handleFailedRetry = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'Failed') return;
    const d = getFailedData(node);
    if (d.resetInventoryOnRetry) resetPlayerInventory();
    const target = d.retryNodeId?.trim();
    if (target) await playNode(target);
  }, [project, currentNodeId, playNode, resetPlayerInventory]);

  const handleFailedReturnToStart = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'Failed') return;
    const d = getFailedData(node);
    if (d.resetInventoryOnReturn !== false) resetPlayerInventory();
    const entry = resolveEntryNodeId(project);
    if (entry) await playNode(entry);
    else setStatus('无法找到入口节点');
  }, [project, currentNodeId, playNode, resetPlayerInventory]);

  const handleEndReturnToStart = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'End') return;
    const d = getEndData(node);
    if (d.resetVariablesOnReturn !== false) resetPlayerVariables();
    const entry = resolveEntryNodeId(project);
    if (entry) await playNode(entry);
    else setStatus('无法找到入口节点');
  }, [project, currentNodeId, playNode, resetPlayerVariables]);

  const handleEndReplay = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'End') return;
    const d = getEndData(node);
    if (d.resetVariablesOnReplay) resetPlayerVariables();
    const target = d.replayNodeId?.trim();
    if (target) await playNode(target);
  }, [project, currentNodeId, playNode, resetPlayerVariables]);

  const failedUi = useMemo(() => {
    if (currentNode?.type !== 'Failed') return null;
    const d = getFailedData(currentNode);
    return {
      message: d.message?.trim() || d.title?.trim() || '任务失败',
      subtitle: d.subtitle?.trim() || '',
      failureCode: d.failureCode?.trim() || '',
      showRetry: shouldShowFailedRetry(currentNode),
      retryLabel: getFailedRetryLabel(currentNode),
      showReturn: shouldShowFailedReturnToStart(currentNode),
      returnLabel: getFailedReturnLabel(currentNode),
    };
  }, [currentNode]);

  const endUi = useMemo(() => {
    if (currentNode?.type !== 'End') return null;
    const d = getEndData(currentNode);
    const scoreLines =
      shouldShowEndScoreSummary(currentNode) && (project.variables?.length ?? 0) > 0
        ? buildScoreSummaryLines(project, variablesRef.current, d.scoreSummaryVariableIds)
        : [];
    return {
      message: d.message?.trim() || d.title?.trim() || '感谢游玩',
      subtitle: d.subtitle?.trim() || '',
      endingCode: d.endingCode?.trim() || '',
      scoreLines,
      showReplay: shouldShowEndReplay(currentNode),
      replayLabel: getEndReplayLabel(currentNode),
      showReturn: shouldShowEndReturnToStart(currentNode),
      returnLabel: getEndReturnLabel(currentNode),
    };
  }, [currentNode, project, variablesTick]);

  const advanceFromImage = useCallback(async () => {
    if (imageAdvanceLock.current) return;
    imageAdvanceLock.current = true;
    const node = getNodeById(project, currentNodeId);
    if (!node || !isImagePageNodeType(node.type)) {
      imageAdvanceLock.current = false;
      return;
    }
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(project, node))) {
      imageAdvanceLock.current = false;
      return;
    }
    const next = resolveNextAfterVideo(project, node);
    imageAdvanceLock.current = false;
    if (next) {
      await playNode(next);
    } else {
      setStatus('播放结束');
    }
  }, [project, currentNodeId, playNode]);

  const advanceFromImageRef = useRef(advanceFromImage);
  advanceFromImageRef.current = advanceFromImage;

  useEffect(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isImagePageNodeType(node.type) || !hasCurrentImageMedia) return;
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(project, node))) return;
    const mode = getImageAdvanceMode(node);
    if (!imageAdvanceOnAuto(mode)) return;
    const timer = window.setTimeout(() => {
      void advanceFromImageRef.current();
    }, getImageAutoAdvanceMs(node));
    return () => window.clearTimeout(timer);
  }, [project, currentNodeId, hasCurrentImageMedia]);

  useEffect(() => {
    variablesRef.current = createInitialVariables(project);
    bumpVariables();
    const entry = resolveEntryNodeId(project);
    void playNode(entry);
    return () => revokeUrls();
  }, []);

  useEffect(() => {
    const el = overlayFrameRef.current;
    if (!el) return;
    const syncHeight = () => setOverlayFrameHeight(el.clientHeight || OVERLAY_REFERENCE_HEIGHT);
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    syncHeight();
    return () => observer.disconnect();
  }, []);

  const handleEnded = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node) return;

    if (phase === 'main' && hasIdleLoop(node)) {
      setPhase('idle');
      await applyStageForNode(node, node, 'idle', 'internal');
      await updateOverlays(node, 'idle');
      await syncNodeAudio(node, 'idle');
      setShowChoices(true);
      return;
    }

    if (node.type === 'VideoContext' && shouldShowChoicesOnEnd(node, phase)) {
      setShowChoices(true);
      return;
    }

    const next = resolveNextAfterVideo(project, node);
    if (next) {
      await playNode(next);
    } else {
      setStatus('播放结束');
    }
  }, [project, currentNodeId, phase, applyStageForNode, updateOverlays, playNode, syncNodeAudio]);

  const handleChoice = useCallback(
    async (block: FmvProjectNode) => {
      if (!canShowInteractiveBlock(block, inventory, ownedItems, variablesRef.current)) return;

      const click = resolveClickSoundForBlock(block, project);
      if (click && dirHandle) {
        void playOneShotSound(click.path, click.volume, (path) => createObjectUrl(dirHandle, path));
      }

      if (getBlockVariableEffects(block)?.length) {
        applyVariableEffects(getBlockVariableEffects(block), variablesRef.current);
        bumpVariables();
      }

      const dest = applyBlockClick(block, inventory, ownedItems);
      const giving = (block.data as { givingItem?: string }).givingItem;
      if (giving) {
        setInventory((prev) => new Set(prev).add(giving));
        setOwnedItems((prev) => {
          const m = new Map(prev);
          if (!m.has(giving)) m.set(giving, { id: giving, name: giving });
          return m;
        });
      }
      setShowChoices(false);
      if (dest) await playNode(dest);
    },
    [project, dirHandle, inventory, ownedItems, playNode, bumpVariables],
  );

  const visibleBlocks = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type) || !showChoices) return [];
    const ctx = buildContextNode(project, node);
    return [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks].filter((b) =>
      canShowInteractiveBlock(b, inventory, ownedItems, variablesRef.current),
    );
  }, [project, currentNodeId, inventory, ownedItems, showChoices, variablesTick]);

  return (
    <div className="player">
      <header className="player-toolbar">
        <button type="button" className="btn" onClick={() => setMode('editor')}>
          退出预览
        </button>
        <button type="button" className="btn" onClick={() => playNode(currentNodeId)}>
          重新播放当前节点
        </button>
        <select value={jumpTarget} onChange={(e) => setJumpTarget(e.target.value)}>
          <option value="">跳转到节点…</option>
          {playableNodes.map((n) => (
            <option key={n.id} value={n.id}>
              {(n.data as { title?: string }).title ?? n.type} ({n.id})
            </option>
          ))}
        </select>
        <button type="button" className="btn" disabled={!jumpTarget} onClick={() => playNode(jumpTarget)}>
          跳转
        </button>
        <span className="player-status">{status}</span>
      </header>

      <div
        className={`player-stage ${imageClickAdvance ? 'player-stage-clickable' : ''}`}
        style={{ backgroundColor: stageBackground }}
        onClick={imageClickAdvance ? () => void advanceFromImage() : undefined}
        onKeyDown={
          imageClickAdvance
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void advanceFromImage();
                }
              }
            : undefined
        }
        role={imageClickAdvance ? 'button' : undefined}
        tabIndex={imageClickAdvance ? 0 : undefined}
      >
        <PlayerStageMedia ref={stageMediaRef} onVideoEnded={() => void handleEnded()} />
        {!hasCurrentImageMedia && currentNode?.type !== 'Failed' && currentNode?.type !== 'End' && (
          <div className="player-placeholder">无视频 / 已结束</div>
        )}

        {endUi && (
          <div className="end-panel terminal-panel">
            <h2 className="end-message">{endUi.message}</h2>
            {endUi.subtitle && <p className="end-subtitle">{endUi.subtitle}</p>}
            {endUi.endingCode && <p className="end-code">{endUi.endingCode}</p>}
            {endUi.scoreLines.length > 0 && (
              <ul className="end-score-summary">
                {endUi.scoreLines.map((line) => (
                  <li key={line.id}>
                    <span className="end-score-name">{line.name}</span>
                    <span className="end-score-value">{line.value}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="end-actions">
              {endUi.showReplay && (
                <button type="button" className="btn end-action-btn" onClick={() => void handleEndReplay()}>
                  {endUi.replayLabel}
                </button>
              )}
              {endUi.showReturn && (
                <button type="button" className="btn end-action-btn" onClick={() => void handleEndReturnToStart()}>
                  {endUi.returnLabel}
                </button>
              )}
            </div>
          </div>
        )}

        {failedUi && (
          <div className="failed-panel terminal-panel">
            <h2 className="failed-message">{failedUi.message}</h2>
            {failedUi.subtitle && <p className="failed-subtitle">{failedUi.subtitle}</p>}
            {failedUi.failureCode && <p className="failed-code">{failedUi.failureCode}</p>}
            <div className="failed-actions">
              {failedUi.showRetry && (
                <button type="button" className="btn failed-action-btn" onClick={() => void handleFailedRetry()}>
                  {failedUi.retryLabel}
                </button>
              )}
              {failedUi.showReturn && (
                <button type="button" className="btn failed-action-btn" onClick={() => void handleFailedReturnToStart()}>
                  {failedUi.returnLabel}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="player-overlay-viewport">
          <div ref={overlayFrameRef} className="player-overlay-frame">
            <div className="overlay-layer">
          {overlayImages.map((img) => {
            const d = img.data as { x?: number; y?: number; width?: number; height?: number; opacity?: number };
            return (
              <img
                key={img.id}
                src={imageUrls[img.id]}
                alt=""
                className="overlay-image"
                style={{
                  left: `${(d.x ?? 0) * 100}%`,
                  top: `${(d.y ?? 0) * 100}%`,
                  width: `${(d.width ?? 0.3) * 100}%`,
                  height: `${(d.height ?? 0.3) * 100}%`,
                  opacity: d.opacity ?? 1,
                }}
              />
            );
          })}
          {overlayTexts.map((txt) => {
            const d = txt.data as { text?: string; x?: number; y?: number; fontSize?: number; color?: string };
            return (
              <div
                key={txt.id}
                className="overlay-text"
                style={{
                  left: `${(d.x ?? 0) * 100}%`,
                  top: `${(d.y ?? 0) * 100}%`,
                  fontSize: scaleOverlayFontSize(d.fontSize ?? 24, overlayFrameHeight),
                  color: d.color ?? '#fff',
                }}
              >
                {d.text}
              </div>
            );
          })}
          {showChoices &&
            visibleBlocks.map((block) => {
              if (block.type === 'HotspotBlock') {
                const d = block.data as {
                  label?: string;
                  hotspotRect?: { x: number; y: number; width: number; height: number };
                };
                const rect = d.hotspotRect ?? { x: 0.3, y: 0.3, width: 0.2, height: 0.2 };
                return (
                  <button
                    key={block.id}
                    type="button"
                    className="hotspot-button"
                    title={d.label ?? '热区'}
                    style={{
                      left: `${rect.x * 100}%`,
                      top: `${rect.y * 100}%`,
                      width: `${rect.width * 100}%`,
                      height: `${rect.height * 100}%`,
                    }}
                    onClick={() => handleChoice(block)}
                  />
                );
              }
              const d = block.data as {
                decisionText?: string;
                buttonRect?: { x: number; y: number; width: number; height: number };
                buttonStyle?: { backgroundColor?: string; color?: string; borderRadius?: number; fontSize?: number };
              };
              const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
              const style = d.buttonStyle ?? {};
              return (
                <button
                  key={block.id}
                  type="button"
                  className="choice-button"
                  style={{
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.width * 100}%`,
                    height: `${rect.height * 100}%`,
                    backgroundColor: style.backgroundColor ?? '#2563eb',
                    color: style.color ?? '#fff',
                    borderRadius: style.borderRadius ?? 8,
                    fontSize: scaleOverlayFontSize(style.fontSize ?? 16, overlayFrameHeight),
                  }}
                  onClick={() => handleChoice(block)}
                >
                  {d.decisionText ?? '选项'}
                </button>
              );
            })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
