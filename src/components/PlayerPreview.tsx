import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createObjectUrl } from '../lib/fileSystem';
import { playOneShotSound, resolveClickSoundForBlock } from '../lib/buttonClickRuntime';
import {
  buildChoiceButtonStyle,
  getChoiceButtonClassName,
  getChoiceButtonEnterDelay,
} from '../lib/buttonStyleRuntime';
import HotspotButton from './player/HotspotButton';
import ContextOverlayImage from './overlay/ContextOverlayImage';
import {
  resolveHotspotPopOutSpec,
  type HotspotPopOutContent,
} from '../lib/hotspotPopOutRuntime';
import { OVERLAY_REFERENCE_HEIGHT, scaleOverlayFontSize } from '../lib/overlayLayout';
import {
  filterAudioBlocks,
  getNodeAudioBlocks,
  pauseActiveAudios,
  playAudioBlocksAligned,
  resumeActiveAudios,
  stopActiveAudios,
  type ActiveAudioHandle,
} from '../lib/nodeAudioRuntime';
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
  isMediaPageNode,
  resolveAdjacentPlayableInFlow,
  resolveBranchUiVisible,
  resolveEntryNodeId,
  resolveNextAfterVideo,
  shouldShowChoicesOnEnd,
  type PlayerPhase,
  type ShowTimingContext,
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
  getMediaAutoAdvanceMs,
  getVideoAdvanceMode,
  imageAdvanceOnAuto,
  imageAdvanceOnClick,
  videoShouldAutoAdvanceOnEnded,
} from '../lib/imagePageRuntime';
import { buildStageMediaForNode, getStageBackgroundColor } from '../lib/nodeStageMedia';
import { EMPTY_STAGE_MEDIA, hasVisibleStageMedia } from '../lib/stageMediaRuntime';
import { buildTransitionPlan, resolveTransition } from '../lib/transitionRuntime';
import { IMAGE_CONTEXT_BLOCK_TYPES, VIDEO_CONTEXT_BLOCK_TYPES } from '../lib/contextBlocks';
import { blockParticipatesInVote, toggleMediaLayer } from '../lib/mediaToggleRuntime';
import { getLesson, showClassroomStatus } from '../types/lesson';
import LessonStage, { ResponseDock } from './lesson/LessonStage';
import { useBoardHost } from '../hooks/useBoardHost';
import MediaToggleLayers from './preview/MediaToggleLayers';
import { usePausableTimeout } from '../hooks/usePausableTimeout';
import { usePageVote } from '../hooks/usePageVote';
import { usePlayerPreviewKeyboard } from '../hooks/usePlayerPreviewKeyboard';
import { usePreviewLayoutKeyboard } from '../hooks/usePreviewLayoutKeyboard';
import { useLiveSessionHost } from '../hooks/useLiveSessionHost';
import { mergeLiveSessionSettings } from '../lib/liveSessionConfig';
import { useProjectStore } from '../store/useProjectStore';
import DanmakuOverlay, { BoardDanmaku } from './live/DanmakuOverlay';
import LiveAnalyticsStage from './live/LiveAnalyticsStage';
import LiveSessionHostPanel from './live/LiveSessionHostPanel';
import PlayerStageMedia, { type PlayerStageMediaHandle } from './player/PlayerStageMedia';
import TeacherControlPanel from './player/TeacherControlPanel';
import TeacherPanelLiveSection from './player/TeacherPanelLiveSection';
import PreviewOverlayEditor from './preview/PreviewOverlayEditor';
import type {
  ContextBlockType,
  ContextEmbeddedBlock,
  FmvProjectNode,
  InventoryItem,
  LiveAnalyticsNodeData,
} from '../types/project';

export default function PlayerPreview() {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const getProjectJson = useProjectStore((s) => s.getProjectJson);
  const setMode = useProjectStore((s) => s.setMode);
  const addContextBlock = useProjectStore((s) => s.addContextBlock);
  const updateContextBlock = useProjectStore((s) => s.updateContextBlock);
  const removeContextBlock = useProjectStore((s) => s.removeContextBlock);
  const selectContextBlock = useProjectStore((s) => s.selectContextBlock);
  const layoutEditSession = useProjectStore((s) => s.layoutEditSession);
  const beginLayoutEditSession = useProjectStore((s) => s.beginLayoutEditSession);
  const cancelLayoutEditSession = useProjectStore((s) => s.cancelLayoutEditSession);
  const commitLayoutEditSession = useProjectStore((s) => s.commitLayoutEditSession);
  const selectedContextBlockId = useProjectStore((s) => s.selectedContextBlockId);
  const nodes = useProjectStore((s) => s.nodes);
  const edges = useProjectStore((s) => s.edges);
  const buttonClickSound = useProjectStore((s) => s.buttonClickSound);
  const buttonClickSoundVolume = useProjectStore((s) => s.buttonClickSoundVolume);

  const projectName = useProjectStore((s) => s.projectName);
  const projectInventory = useProjectStore((s) => s.inventory);
  const variables = useProjectStore((s) => s.variables);
  const transitionMode = useProjectStore((s) => s.transitionMode);
  const transitionDurationMs = useProjectStore((s) => s.transitionDurationMs);
  const internalTransitionMode = useProjectStore((s) => s.internalTransitionMode);
  const internalTransitionDurationMs = useProjectStore((s) => s.internalTransitionDurationMs);
  const liveSessionRaw = useProjectStore((s) => s.liveSession);
  const previewShell = useProjectStore((s) => s.previewShell);
  const isClassroom = previewShell === 'classroom';

  const project = useMemo(
    () => getProjectJson(),
    [
      getProjectJson,
      nodes,
      edges,
      projectName,
      projectInventory,
      variables,
      buttonClickSound,
      buttonClickSoundVolume,
      transitionMode,
      transitionDurationMs,
      internalTransitionMode,
      internalTransitionDurationMs,
    ],
  );

  const liveSettings = useMemo(() => mergeLiveSessionSettings(liveSessionRaw), [liveSessionRaw]);
  const live = useLiveSessionHost(projectName, {
    cloudBoard:liveSettings.cloudBoard,
    danmakuQuickPhrases: liveSettings.danmakuQuickPhrases,
    liveRoomMode: liveSettings.liveRoomMode,
    fixedLiveRoomId: liveSettings.fixedLiveRoomId,
  });
  const [liveHostPanelVisible, setLiveHostPanelVisible] = useState(true);
  const isLessonProject = useMemo(() => project.nodes.some(node => getLesson(node)), [project.nodes]);
  const [teacherPanelVisible, setTeacherPanelVisible] = useState(!isLessonProject);
  const [classroomStarting, setClassroomStarting] = useState(false);
  const [playbackPaused, setPlaybackPaused] = useState(false);
  useEffect(() => {
    if (!live.active) setLiveHostPanelVisible(true);
  }, [live.active]);

  const getEmbeddedBlocks = useCallback(
    (contextId: string | null | undefined): ContextEmbeddedBlock[] | undefined => {
      if (!contextId) return undefined;
      const flowNode = nodes.find((n) => n.id === contextId);
      if (!flowNode || !isFlowContextType(flowNode.type as string)) return undefined;
      return (flowNode.data as { blocks?: ContextEmbeddedBlock[] }).blocks;
    },
    [nodes],
  );

  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [phase, setPhase] = useState<PlayerPhase>('main');
  const [stageBackground, setStageBackground] = useState('#000000');
  const [mediaRevision, setMediaRevision] = useState(0);
  const [endChoicesRevealed, setEndChoicesRevealed] = useState(false);
  const [overlayImages, setOverlayImages] = useState<FmvProjectNode[]>([]);
  const [overlayTexts, setOverlayTexts] = useState<FmvProjectNode[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [inventory, setInventory] = useState<Set<string>>(new Set());
  const [ownedItems, setOwnedItems] = useState<Map<string, InventoryItem & { wasUsed?: boolean }>>(new Map());
  const [status, setStatus] = useState('');
  const [videoPostEnd, setVideoPostEnd] = useState(false);
  const [activeMediaToggles, setActiveMediaToggles] = useState<Set<string>>(() => new Set());
  const [mediaToggleUrls, setMediaToggleUrls] = useState<Record<string, string>>({});
  const [jumpTarget, setJumpTarget] = useState('');
  const [showLayoutGuides, setShowLayoutGuides] = useState(true);
  const [layoutImageUrls, setLayoutImageUrls] = useState<Record<string, string>>({});
  const [hotspotMaskUrls, setHotspotMaskUrls] = useState<Record<string, string>>({});
  const [hotspotPopOutContents, setHotspotPopOutContents] = useState<Record<string, HotspotPopOutContent | null>>({});
  const variablesRef = useRef<Map<string, number>>(new Map());
  const refreshCurrentOverlaysRef = useRef<() => Promise<void>>(async () => {});
  const [variablesTick, setVariablesTick] = useState(0);

  const bumpVariables = useCallback(() => {
    setVariablesTick((t) => t + 1);
  }, []);

  const stageMediaRef = useRef<PlayerStageMediaHandle>(null);
  const overlayFrameRef = useRef<HTMLDivElement>(null);
  const [overlayFrameHeight, setOverlayFrameHeight] = useState(OVERLAY_REFERENCE_HEIGHT);
  const [overlayFrameWidth, setOverlayFrameWidth] = useState(640);
  const urlCache = useRef<string[]>([]);
  const activeAudios = useRef<ActiveAudioHandle[]>([]);
  const imageAdvanceLock = useRef(false);
  const changingPage = useRef(false);
  const [transitioning, setTransitioning] = useState(false);
  const [lessonVisit, setLessonVisit] = useState(0);

  const playableNodes = useMemo(
    () => project.nodes.filter((n) => isMediaPageNode(n)),
    [project.nodes],
  );

  const previewPrevNodeId = useMemo(
    () => resolveAdjacentPlayableInFlow(project, currentNodeId, 'prev'),
    [project, currentNodeId],
  );
  const previewNextNodeId = useMemo(
    () => resolveAdjacentPlayableInFlow(project, currentNodeId, 'next'),
    [project, currentNodeId],
  );

  const phaseRef = useRef(phase);
  const currentNodeIdRef = useRef(currentNodeId);
  const endChoicesRevealedRef = useRef(endChoicesRevealed);
  phaseRef.current = phase;
  currentNodeIdRef.current = currentNodeId;
  endChoicesRevealedRef.current = endChoicesRevealed;

  const currentNode = useMemo(
    () => getNodeById(project, currentNodeId),
    [project, currentNodeId],
  );

  const layoutContextNode =
    currentNode && isFlowContextType(currentNode.type) ? currentNode : null;

  const layoutEditMode =
    !isClassroom &&
    !!layoutContextNode &&
    layoutEditSession?.contextId === layoutContextNode.id;

  const layoutBlocks = useMemo((): ContextEmbeddedBlock[] => {
    if (!layoutContextNode) return [];
    if (layoutEditSession?.contextId === layoutContextNode.id) {
      return layoutEditSession.drafts;
    }
    return getEmbeddedBlocks(layoutContextNode.id) ?? [];
  }, [layoutContextNode, layoutEditSession, getEmbeddedBlocks, nodes]);

  const layoutBlockTypes = useMemo((): typeof VIDEO_CONTEXT_BLOCK_TYPES => {
    if (!layoutContextNode) return [];
    return layoutContextNode.type === 'VideoContext'
      ? VIDEO_CONTEXT_BLOCK_TYPES
      : IMAGE_CONTEXT_BLOCK_TYPES;
  }, [layoutContextNode]);

  useEffect(() => {
    if (!layoutEditMode || !dirHandle || !layoutContextNode) {
      setLayoutImageUrls({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const urls: Record<string, string> = {};
      for (const block of layoutBlocks) {
        if (block.type !== 'ImageBlock') continue;
        const path = (block.data as { image?: string }).image?.trim();
        if (!path) continue;
        const url = await createObjectUrl(dirHandle, path);
        if (url) {
          urlCache.current.push(url);
          urls[block.id] = url;
        }
      }
      if (!cancelled) setLayoutImageUrls(urls);
    })();
    return () => {
      cancelled = true;
    };
  }, [layoutEditMode, layoutContextNode, layoutBlocks, dirHandle]);

  useEffect(() => {
    if (!layoutContextNode && layoutEditSession) {
      cancelLayoutEditSession();
    }
  }, [layoutContextNode, layoutEditSession, cancelLayoutEditSession]);

  const handleLayoutPatch = useCallback(
    (blockId: string, patch: Record<string, unknown>) => {
      if (!layoutContextNode) return;
      updateContextBlock(layoutContextNode.id, blockId, patch, true);
      setStatus('布局已修改（未保存）');
    },
    [layoutContextNode, updateContextBlock],
  );

  const handleAddLayoutBlock = useCallback(
    (blockType: ContextBlockType) => {
      if (!layoutContextNode) return;
      addContextBlock(layoutContextNode.id, blockType);
      setStatus(`已添加${blockType.replace('Block', '')}，请保存布局以生效`);
    },
    [layoutContextNode, addContextBlock],
  );

  const handleDeleteLayoutBlock = useCallback(() => {
    if (!layoutContextNode || !selectedContextBlockId) return;
    removeContextBlock(layoutContextNode.id, selectedContextBlockId);
    selectContextBlock(null);
    setStatus('已删除子块（未保存）');
  }, [layoutContextNode, removeContextBlock, selectedContextBlockId, selectContextBlock]);

  const handleEnterLayoutEdit = useCallback(() => {
    if (!layoutContextNode) return;
    if (beginLayoutEditSession(layoutContextNode.id)) {
      setStatus('布局编辑：可拖拽调整，右侧属性栏可改样式，完成后点「保存布局」');
    }
  }, [layoutContextNode, beginLayoutEditSession]);

  const handleExitLayoutEdit = useCallback(() => {
    const session = useProjectStore.getState().layoutEditSession;
    if (!session) return;
    if (session.dirty && !window.confirm('有未保存的布局更改，确定放弃并退出布局编辑？')) {
      return;
    }
    cancelLayoutEditSession();
    void refreshCurrentOverlaysRef.current();
    setStatus(session.dirty ? '已退出布局编辑（未保存更改已丢弃）' : '已退出布局编辑');
  }, [cancelLayoutEditSession]);

  const handleSaveLayout = useCallback(() => {
    if (!window.confirm('保存当前布局到节点？保存后将退出布局编辑。')) return;
    if (!commitLayoutEditSession()) return;
    void refreshCurrentOverlaysRef.current();
    setStatus('布局已保存');
  }, [commitLayoutEditSession]);

  usePreviewLayoutKeyboard(layoutEditMode, {
    onSave: handleSaveLayout,
    onExit: handleExitLayoutEdit,
    onDeleteSelected: handleDeleteLayoutBlock,
  });

  const branchUiVisible = useMemo(() => {
    if (layoutEditMode || transitioning) return false;
    if (!currentNode || !isFlowContextType(currentNode.type)) return false;
    const ctx = buildContextNode(project, currentNode, getEmbeddedBlocks(currentNode.id));
    return resolveBranchUiVisible(
      currentNode,
      phase,
      endChoicesRevealed,
      contextHasInteractiveBlocks(ctx),
    );
  }, [project, currentNode, phase, endChoicesRevealed, getEmbeddedBlocks, layoutEditMode, transitioning]);

  const imagePageInteractive = useMemo(() => {
    if (!currentNode || !isFlowContextType(currentNode.type)) return false;
    return contextHasInteractiveBlocks(buildContextNode(project, currentNode, getEmbeddedBlocks(currentNode.id)));
  }, [project, currentNode, getEmbeddedBlocks]);

  const hasCurrentImageMedia = useMemo(() => {
    void mediaRevision;
    return hasVisibleStageMedia(stageMediaRef.current?.getSnapshot());
  }, [mediaRevision, currentNodeId]);

  const lesson = getLesson(currentNode);
  const boardHost = useBoardHost(currentNodeId ?? undefined,lesson,
    (liveSettings.localBoardOnly||liveSettings.cloudBoard)&&liveSettings.showDanmaku?liveSettings.danmakuQuickPhrases:undefined,
    liveSettings.cloudBoard?live:undefined);
  const pageWall = currentNode && 'responseWall' in currentNode.data && currentNode.data.responseWall;
  const imageClickAdvance =
    !lesson &&
    !layoutEditMode &&
    currentNode &&
    isImagePageNodeType(currentNode.type) &&
    hasCurrentImageMedia &&
    !imagePageInteractive &&
    imageAdvanceOnClick(getImageAdvanceMode(currentNode));

  const videoClickAdvance =
    !layoutEditMode &&
    currentNode?.type === 'Video' &&
    hasCurrentImageMedia &&
    imageAdvanceOnClick(getVideoAdvanceMode(currentNode));

  const analyticsClickAdvance =
    !layoutEditMode &&
    currentNode?.type === 'LiveAnalytics' &&
    ((currentNode.data as LiveAnalyticsNodeData).advanceMode ?? 'click') === 'click';

  const stageClickAdvance = !transitioning && (imageClickAdvance || videoClickAdvance || analyticsClickAdvance);

  const revokeUrls = useCallback(() => {
    stopActiveAudios(activeAudios.current);
    urlCache.current.forEach((u) => URL.revokeObjectURL(u));
    urlCache.current = [];
  }, []);

  const syncNodeAudio = useCallback(
    async (node: FmvProjectNode, timingCtx: ShowTimingContext) => {
      if (!dirHandle) {
        stopActiveAudios(activeAudios.current);
        return;
      }
      const blocks = filterAudioBlocks(getNodeAudioBlocks(node), timingCtx);
      const alignVideo =
        timingCtx.phase === 'main' && !timingCtx.showChoices
          ? stageMediaRef.current?.getFrontVideo() ?? null
          : null;
      await playAudioBlocksAligned(
        blocks,
        async (path) => {
          const url = await createObjectUrl(dirHandle, path);
          if (url) urlCache.current.push(url);
          return url;
        },
        activeAudios.current,
        alignVideo,
      );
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
    async (node: FmvProjectNode, timingCtx: ShowTimingContext) => {
      if (!isFlowContextType(node.type)) {
        setOverlayImages([]);
        setOverlayTexts([]);
        return;
      }
      const ctx = buildContextNode(project, node, getEmbeddedBlocks(node.id));
      const imgs = filterOverlayBlocks(ctx.blocks.imageBlocks, timingCtx, 'ImageBlock');
      const texts = filterOverlayBlocks(ctx.blocks.textBlocks, timingCtx, 'TextBlock');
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
    [project, dirHandle, getEmbeddedBlocks],
  );

  const refreshCurrentOverlays = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type)) return;
    const timing = buildShowTimingContext(node, phase, endChoicesRevealed, project, getEmbeddedBlocks(node.id));
    await updateOverlays(node, timing);
  }, [project, currentNodeId, phase, endChoicesRevealed, getEmbeddedBlocks, updateOverlays]);

  refreshCurrentOverlaysRef.current = refreshCurrentOverlays;

  const applyPlaybackPaused = useCallback((paused: boolean) => {
    setPlaybackPaused(paused);
    if (paused) {
      stageMediaRef.current?.getFrontVideo()?.pause();
      pauseActiveAudios(activeAudios.current);
    } else {
      void stageMediaRef.current?.tryResumeWithSound();
      void resumeActiveAudios(activeAudios.current);
    }
  }, []);

  const togglePlaybackPause = useCallback(() => {
    applyPlaybackPaused(!playbackPaused);
  }, [applyPlaybackPaused, playbackPaused]);

  const enterNode = useCallback(
    async (nodeId: string | null) => {
      if (!nodeId) {
        setStatus('无法找到入口节点');
        return;
      }
      setPlaybackPaused(false);
      const session = useProjectStore.getState().layoutEditSession;
      if (session && session.contextId !== nodeId) {
        if (session.dirty && !window.confirm('有未保存的布局更改，跳转后将放弃这些更改。继续？')) {
          return;
        }
        cancelLayoutEditSession();
      }
      const node = getNodeById(project, nodeId);
      if (!node) {
        setStatus(`节点不存在: ${nodeId}`);
        return;
      }
      stopActiveAudios(activeAudios.current);
      imageAdvanceLock.current = false;
      setEndChoicesRevealed(false);
      setActiveMediaToggles(new Set());
      const fromNode = getNodeById(project, currentNodeId);
      if (getNodeVariableEffects(node)?.length) {
        applyVariableEffects(getNodeVariableEffects(node), variablesRef.current);
        bumpVariables();
      }
      if (node.type === 'End') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setEndChoicesRevealed(false);
        setOverlayImages([]);
        setOverlayTexts([]);
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, { phase: 'main', showChoices: false });
        setStatus(`结局: ${getEndData(node).title ?? 'End'}`);
        return;
      }
      if (node.type === 'Failed') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setEndChoicesRevealed(false);
        setOverlayImages([]);
        setOverlayTexts([]);
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, { phase: 'main', showChoices: false });
        setStatus(`失败: ${getFailedData(node).title ?? 'Failed'}`);
        return;
      }
      if (node.type === 'LiveAnalytics') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setEndChoicesRevealed(false);
        setOverlayImages([]);
        setOverlayTexts([]);
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, { phase: 'main', showChoices: false });
        setStatus(`现场统计: ${(node.data as LiveAnalyticsNodeData).title ?? 'LiveAnalytics'}`);
        return;
      }
      if (isImagePageNodeType(node.type)) {
        if (getLesson(node)) setLessonVisit(v => v + 1);
        setCurrentNodeId(nodeId);
        setPhase('main');
        setEndChoicesRevealed(false);
        setStatus(`${node.type === 'ImageContext' ? '图片上下文' : '图片'}: ${(node.data as { title?: string }).title ?? node.type}`);
        const imageTiming = buildShowTimingContext(node, 'main', false, project, getEmbeddedBlocks(node.id));
        await applyStageForNode(node, fromNode, 'main');
        await syncNodeAudio(node, imageTiming);
        await updateOverlays(node, imageTiming);
        if (node.type !== 'ImageContext') {
          setOverlayImages([]);
          setOverlayTexts([]);
        }
        return;
      }
      if (node.type !== 'Video' && node.type !== 'VideoContext') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setEndChoicesRevealed(false);
        setVideoPostEnd(false);
        await syncNodeAudio(node, { phase: 'main', showChoices: false });
        const next = resolveNextAfterVideo(project, node);
        if (next) await enterNode(next);
        return;
      }

      setCurrentNodeId(nodeId);
      setPhase('main');
      setEndChoicesRevealed(false);
      setVideoPostEnd(false);
      setStatus(`播放: ${(node.data as { title?: string }).title ?? node.type}`);

      const videoTiming = buildShowTimingContext(node, 'main', false, project, getEmbeddedBlocks(node.id));
      await applyStageForNode(node, fromNode, 'main');
      await syncNodeAudio(node, videoTiming);
      await updateOverlays(node, videoTiming);
    },
    [project, currentNodeId, applyStageForNode, updateOverlays, syncNodeAudio, bumpVariables, getEmbeddedBlocks, cancelLayoutEditSession],
  );

  // A remote image and its vote artwork can take longer to load than the
  // crossfade. Keep the page's buttons and vote round in sync with the media.
  const playNode = useCallback(async (id: string | null) => {
    if (!isLessonProject) return enterNode(id);
    if (changingPage.current) return;
    changingPage.current = true;
    setTransitioning(true);
    try {
      await enterNode(id);
    } finally {
      changingPage.current = false;
      setTransitioning(false);
    }
  }, [enterNode, isLessonProject]);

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

  const advanceFromVideo = useCallback(async () => {
    setVideoPostEnd(false);
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'Video') return;
    const next = resolveNextAfterVideo(project, node);
    if (next) {
      await playNode(next);
    } else {
      setStatus('播放结束');
    }
  }, [project, currentNodeId, playNode]);

  const advanceFromImage = useCallback(async () => {
    if (imageAdvanceLock.current) return;
    imageAdvanceLock.current = true;
    const node = getNodeById(project, currentNodeId);
    if (!node || !isImagePageNodeType(node.type)) {
      imageAdvanceLock.current = false;
      return;
    }
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(project, node, getEmbeddedBlocks(node.id)))) {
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

  const advanceFromAnalytics = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'LiveAnalytics') return;
    const next = resolveNextAfterVideo(project, node);
    if (next) {
      await playNode(next);
    } else {
      setStatus('播放结束');
    }
  }, [project, currentNodeId, playNode]);

  const advanceFromImageRef = useRef(advanceFromImage);
  advanceFromImageRef.current = advanceFromImage;
  const advanceFromVideoRef = useRef(advanceFromVideo);
  advanceFromVideoRef.current = advanceFromVideo;

  const videoAutoAdvanceActive = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    return Boolean(
      node && node.type === 'Video' && videoPostEnd && getVideoAdvanceMode(node) === 'clickOrAuto',
    );
  }, [project, currentNodeId, videoPostEnd]);

  const imageAutoAdvanceActive = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || getLesson(node) || !isImagePageNodeType(node.type) || !hasCurrentImageMedia) return false;
    if (
      node.type === 'ImageContext' &&
      contextHasInteractiveBlocks(buildContextNode(project, node, getEmbeddedBlocks(node.id)))
    ) {
      return false;
    }
    return imageAdvanceOnAuto(getImageAdvanceMode(node));
  }, [project, currentNodeId, hasCurrentImageMedia, getEmbeddedBlocks]);

  const analyticsAutoAdvanceActive = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'LiveAnalytics') return false;
    return ((node.data as LiveAnalyticsNodeData).advanceMode ?? 'click') === 'auto';
  }, [project, currentNodeId]);

  const videoAutoAdvanceMs = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    return node ? getMediaAutoAdvanceMs(node) : 0;
  }, [project, currentNodeId]);

  const imageAutoAdvanceMs = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    return node ? getImageAutoAdvanceMs(node) : 0;
  }, [project, currentNodeId]);

  const analyticsAutoAdvanceMs = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || node.type !== 'LiveAnalytics') return 0;
    return ((node.data as LiveAnalyticsNodeData).autoAdvanceSeconds ?? 12) * 1000;
  }, [project, currentNodeId]);

  usePausableTimeout(
    videoAutoAdvanceActive,
    videoAutoAdvanceMs,
    () => void advanceFromVideoRef.current(),
    playbackPaused,
    currentNodeId,
  );

  usePausableTimeout(
    imageAutoAdvanceActive,
    imageAutoAdvanceMs,
    () => void advanceFromImageRef.current(),
    playbackPaused,
    currentNodeId,
  );

  usePausableTimeout(
    analyticsAutoAdvanceActive,
    analyticsAutoAdvanceMs,
    () => void advanceFromAnalytics(),
    playbackPaused,
    currentNodeId,
  );

  usePlayerPreviewKeyboard(!layoutEditMode && !transitioning, {
    onPrev: () => previewPrevNodeId && void playNode(previewPrevNodeId),
    onNext: () => previewNextNodeId && void playNode(previewNextNodeId),
    onTogglePause: togglePlaybackPause,
    canPrev: Boolean(previewPrevNodeId),
    canNext: Boolean(previewNextNodeId),
  });

  useEffect(() => {
    let cancelled = false;
    variablesRef.current = createInitialVariables(project);
    bumpVariables();
    const previewStartId = useProjectStore.getState().previewStartNodeId;
    const startId = previewStartId ?? resolveEntryNodeId(project);

    void (async () => {
      try {
        // Don't start a second asynchronous transition on StrictMode remount.
        await Promise.resolve();
        if (cancelled) return;
        if (!startId) {
          setStatus('无法找到入口节点：请从 Start 连到第一个播放节点');
          return;
        }
        if (previewStartId) {
          const startNode = getNodeById(project, previewStartId);
          const label =
            (startNode?.data as { title?: string })?.title?.trim() ||
            startNode?.type ||
            previewStartId;
          setStatus(`从节点预览: ${label}`);
        }
        await playNode(startId);
      } catch (error) {
        if (!cancelled) {
          setStatus(`预览启动失败：${(error as Error).message}`);
        }
      }
    })();

    return () => {
      cancelled = true;
      revokeUrls();
    };
  }, []);

  useEffect(() => {
    const el = overlayFrameRef.current;
    if (!el) return;
    const syncFrameSize = () => {
      setOverlayFrameHeight(el.clientHeight || OVERLAY_REFERENCE_HEIGHT);
      setOverlayFrameWidth(el.clientWidth || 640);
    };
    const observer = new ResizeObserver(syncFrameSize);
    observer.observe(el);
    syncFrameSize();
    return () => observer.disconnect();
  }, []);

  const handleEnded = useCallback(async () => {
    if (changingPage.current) return;
    const node = getNodeById(project, currentNodeIdRef.current);
    if (!node) return;
    const currentPhase = phaseRef.current;
    const embedded = getEmbeddedBlocks(node.id);

    if (node.type === 'VideoContext' && currentPhase === 'idle' && hasIdleLoop(node)) {
      if (isIdleVideoLooping(node)) {
        const frontVideo = stageMediaRef.current?.getFrontVideo();
        if (frontVideo) {
          frontVideo.currentTime = 0;
          void frontVideo.play();
        }
      }
      return;
    }

    if (currentPhase === 'main' && hasIdleLoop(node)) {
      setPhase('idle');
      setEndChoicesRevealed(false);
      const idleTiming = buildShowTimingContext(node, 'idle', false, project, embedded);
      await applyStageForNode(node, node, 'idle', 'internal');
      await syncNodeAudio(node, idleTiming);
      await updateOverlays(node, idleTiming);
      return;
    }

    if (node.type === 'VideoContext' && shouldShowChoicesOnEnd(node, currentPhase)) {
      setEndChoicesRevealed(true);
      const endTiming = buildShowTimingContext(node, currentPhase, true, project, embedded);
      await updateOverlays(node, endTiming);
      await syncNodeAudio(node, endTiming);
      return;
    }

    if (node.type === 'Video' && !videoShouldAutoAdvanceOnEnded(node)) {
      setVideoPostEnd(true);
      return;
    }

    const next = resolveNextAfterVideo(project, node);
    if (next) {
      await playNode(next);
    } else {
      setStatus('播放结束');
    }
  }, [project, applyStageForNode, updateOverlays, playNode, syncNodeAudio, getEmbeddedBlocks]);

  const mediaToggleTimingCtx = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type)) return null;
    return buildShowTimingContext(node, phase, endChoicesRevealed, project, getEmbeddedBlocks(node.id));
  }, [project, currentNodeId, phase, endChoicesRevealed, getEmbeddedBlocks]);

  const visibleMediaToggleBlocks = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type) || !mediaToggleTimingCtx) return [];
    const ctx = buildContextNode(project, node, getEmbeddedBlocks(node.id));
    return filterMediaToggleBlocks(ctx.blocks.mediaToggleBlocks, mediaToggleTimingCtx, variablesRef.current);
  }, [project, currentNodeId, mediaToggleTimingCtx, getEmbeddedBlocks, variablesTick]);

  const handleMediaToggle = useCallback(
    async (block: FmvProjectNode) => {
      if (block.type !== 'MediaToggleBlock' || !dirHandle) return;
      const click = resolveClickSoundForBlock(block, project);
      if (click) {
        void playOneShotSound(click.path, click.volume, (path) => createObjectUrl(dirHandle, path));
      }
      const opening = !activeMediaToggles.has(block.id);
      if (opening && getBlockVariableEffects(block)?.length) {
        applyVariableEffects(getBlockVariableEffects(block), variablesRef.current);
        bumpVariables();
      }
      setActiveMediaToggles((prev) => toggleMediaLayer(prev, block, visibleMediaToggleBlocks));
    },
    [dirHandle, project, activeMediaToggles, bumpVariables, visibleMediaToggleBlocks],
  );

  useEffect(() => {
    if (!dirHandle) {
      setMediaToggleUrls({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const urls: Record<string, string> = {};
      for (const block of visibleMediaToggleBlocks) {
        const path = (block.data as { mediaPath?: string }).mediaPath?.trim();
        if (!path) continue;
        const url = await createObjectUrl(dirHandle, path);
        if (url) {
          urlCache.current.push(url);
          urls[block.id] = url;
        }
      }
      if (!cancelled) setMediaToggleUrls(urls);
    })();
    return () => {
      cancelled = true;
    };
  }, [visibleMediaToggleBlocks, dirHandle]);

  const handleChoice = useCallback(
    async (block: FmvProjectNode) => {
      if (block.type === 'MediaToggleBlock') {
        await handleMediaToggle(block);
        return;
      }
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
      setEndChoicesRevealed(false);
      if (!isLessonProject && live.active && live.votingOpen) {
        void live.finishAudienceVote();
      }
      if (dest) await playNode(dest);
    },
    [project, dirHandle, inventory, ownedItems, playNode, bumpVariables, live.active, live.votingOpen, live.finishAudienceVote, isLessonProject, handleMediaToggle],
  );

  const visibleBlocks = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type) || !branchUiVisible) return [];
    const ctx = buildContextNode(project, node, getEmbeddedBlocks(node.id));
    const navBlocks = [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks].filter((b) =>
      canShowInteractiveBlock(b, inventory, ownedItems, variablesRef.current),
    );
    const voteToggles =
      mediaToggleTimingCtx == null
        ? []
        : filterMediaToggleBlocks(ctx.blocks.mediaToggleBlocks, mediaToggleTimingCtx, variablesRef.current).filter(
            (b) => blockParticipatesInVote(b),
          );
    return [...navBlocks, ...voteToggles];
  }, [
    project,
    currentNodeId,
    inventory,
    ownedItems,
    branchUiVisible,
    getEmbeddedBlocks,
    variablesTick,
    mediaToggleTimingCtx,
  ]);

  const voteBlocks = useMemo(
    () => visibleBlocks.filter((b) => blockParticipatesInVote(b)),
    [visibleBlocks],
  );

  usePageVote(live,currentNode,branchUiVisible,voteBlocks,isLessonProject);

  const stageBackgroundPopOut = useMemo(() => {
    void mediaRevision;
    const snapshot = stageMediaRef.current?.getSnapshot() ?? EMPTY_STAGE_MEDIA;
    if (snapshot.kind !== 'image' || !snapshot.src) {
      return { url: null as string | null, fit: 'cover' as import('../types/project').ImageFit };
    }
    return { url: snapshot.src, fit: snapshot.fit ?? 'cover' };
  }, [mediaRevision, currentNodeId]);

  useEffect(() => {
    if (!dirHandle) {
      setHotspotPopOutContents({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const contents: Record<string, HotspotPopOutContent | null> = {};
      for (const block of visibleBlocks) {
        if (block.type !== 'HotspotBlock') continue;
        const style = (block.data as { hotspotStyle?: import('../types/project').HotspotStyle }).hotspotStyle;
        const spec = resolveHotspotPopOutSpec(style);
        if (!spec) {
          contents[block.id] = null;
          continue;
        }
        if (spec.kind === 'background') {
          contents[block.id] = stageBackgroundPopOut.url
            ? { kind: 'background', url: stageBackgroundPopOut.url, fit: stageBackgroundPopOut.fit }
            : null;
          continue;
        }
        if (!spec.assetPath) {
          contents[block.id] = null;
          continue;
        }
        const url = await createObjectUrl(dirHandle, spec.assetPath);
        if (url) {
          urlCache.current.push(url);
          contents[block.id] = { kind: spec.kind, url, fit: spec.fit };
        } else {
          contents[block.id] = null;
        }
      }
      if (!cancelled) setHotspotPopOutContents(contents);
    })();
    return () => {
      cancelled = true;
    };
  }, [visibleBlocks, dirHandle, stageBackgroundPopOut, mediaRevision]);

  useEffect(() => {
    if (!dirHandle) {
      setHotspotMaskUrls({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const urls: Record<string, string> = {};
      for (const block of visibleBlocks) {
        if (block.type !== 'HotspotBlock') continue;
        const hitMask = (block.data as { hitMask?: string }).hitMask?.trim();
        if (!hitMask) continue;
        const url = await createObjectUrl(dirHandle, hitMask);
        if (url) {
          urlCache.current.push(url);
          urls[block.id] = url;
        }
      }
      if (!cancelled) setHotspotMaskUrls(urls);
    })();
    return () => {
      cancelled = true;
    };
  }, [visibleBlocks, dirHandle]);

  const handleExitPreview = useCallback(() => {
    const session = useProjectStore.getState().layoutEditSession;
    if (session?.dirty && !window.confirm('有未保存的布局更改，退出预览将放弃这些更改。继续？')) {
      return;
    }
    cancelLayoutEditSession();
    setMode('editor');
  }, [cancelLayoutEditSession, setMode]);

  const handleClassroomStartSession = useCallback(async () => {
    setClassroomStarting(true);
    try {
      if(boardHost.canChoose)await boardHost.start();
      else await live.startSession();
    } finally {
      setClassroomStarting(false);
    }
  }, [live,boardHost]);
  const endClassroom=()=>boardHost.online?void boardHost.control('end'):void live.endSession();

  return (
    <div className={`player${isClassroom ? ' player--classroom' : ''}${isLessonProject ? ' lesson-project' : ''}`}>
      {!dirHandle && (
        <div className="player-warning-banner">
          未关联本地目录，无法加载 Assets 中的视频/图片。请返回编辑器，使用「新建项目 / 打开项目 / 保存项目」后再预览。
        </div>
      )}
      {isClassroom && (
        <>
          <button
            type="button"
            className="teacher-panel-fab"
            hidden={teacherPanelVisible}
            onClick={() => setTeacherPanelVisible(true)}
          >
            教师
          </button>
          <aside className="teacher-panel" hidden={!teacherPanelVisible} aria-label="教师控制">
            <TeacherControlPanel
              project={project}
              currentNodeId={currentNodeId}
              playbackPaused={playbackPaused}
              onPrev={() => previewPrevNodeId && void playNode(previewPrevNodeId)}
              onNext={() => previewNextNodeId && void playNode(previewNextNodeId)}
              onReplay={() => currentNodeId && void playNode(currentNodeId)}
              onTogglePause={togglePlaybackPause}
              onJump={(nodeId) => void playNode(nodeId)}
              onHide={() => setTeacherPanelVisible(false)}
              onExit={handleExitPreview}
            />
            <section className="teacher-panel-live-section" aria-label="现场互动">
              <p className="teacher-panel-section-title">现场互动</p>
              {liveSettings.localBoardOnly||boardHost.session&&!boardHost.online ? <p>{boardHost.chatEnabled?'按 Q 打开学生码，扫码后全程可发弹幕，答题会自动切换。':'在湾区路线图点“邀请学生”。老师扫码配对后，可在手机选稿。'}授课电脑和手机需接入同一可互访网络。</p> : <TeacherPanelLiveSection
                manual={isLessonProject&&!boardHost.canChoose ? live.manual : undefined}
                liveReady={live.ready}
                liveActive={live.active}
                liveError={live.error}
                starting={classroomStarting}
                onStartSession={handleClassroomStartSession}
                onEndSession={endClassroom}
                joinUrl={live.joinUrl}
                localJoinUrl={live.localJoinUrl}
                roomId={live.roomId}
                voteCount={live.voteCount}
                currentChoices={live.currentChoices}
                voteCountsByChoice={live.voteCountsByChoice}
                votingOpen={live.votingOpen}
                settings={liveSettings}
              />}
            </section>
          </aside>
        </>
      )}
      {!isClassroom && (
      <header className="player-toolbar">
        <div className="player-toolbar-transport">
          <button
            type="button"
            className={`btn${playbackPaused ? ' btn-primary' : ''}`}
            title="空格键"
            onClick={togglePlaybackPause}
          >
            {playbackPaused ? '继续' : '暂停'}
          </button>
          <span className="player-toolbar-shortcut-hint">← → 前进后退 · 空格 暂停/继续</span>
        </div>
        <span className="player-toolbar-divider" aria-hidden />
        <button type="button" className="btn" onClick={handleExitPreview}>
          退出预览
        </button>
        <button type="button" className="btn" onClick={() => playNode(currentNodeId)}>
          重新播放当前节点
        </button>
        <button
          type="button"
          className="btn"
          disabled={!previewPrevNodeId}
          title={previewPrevNodeId ? '主流程上一节点' : '已是主流程起点'}
          onClick={() => previewPrevNodeId && void playNode(previewPrevNodeId)}
        >
          后退
        </button>
        <button
          type="button"
          className="btn"
          disabled={!previewNextNodeId}
          title={previewNextNodeId ? '主流程下一节点' : '已是主流程终点'}
          onClick={() => previewNextNodeId && void playNode(previewNextNodeId)}
        >
          前进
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
        {!liveSettings.localBoardOnly && (!boardHost.session||boardHost.online) && live.ready && (
          <>
            <span className="player-toolbar-divider" aria-hidden />
            {!live.active ? (
              <button type="button" className="btn" disabled={classroomStarting} onClick={() => void handleClassroomStartSession()}>
                开启现场
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setLiveHostPanelVisible((v) => !v)}
                >
                  {liveHostPanelVisible ? '隐藏二维码' : '显示二维码'}
                </button>
                <button type="button" className="btn" onClick={endClassroom}>
                  结束现场
                </button>
              </>
            )}
          </>
        )}
        {!isClassroom && layoutContextNode && (
          <>
            <span className="player-toolbar-divider" aria-hidden />
            <div className="player-toolbar-layout-group">
              {!layoutEditMode ? (
                <button type="button" className="btn" onClick={handleEnterLayoutEdit}>
                  布局编辑
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-primary" onClick={handleSaveLayout}>
                    保存布局
                  </button>
                  <button type="button" className="btn" onClick={handleExitLayoutEdit}>
                    退出编辑
                  </button>
                  {layoutEditSession?.dirty && (
                    <span className="player-toolbar-layout-dirty">未保存</span>
                  )}
                  <button
                    type="button"
                    className={`btn ${showLayoutGuides ? 'btn-primary' : ''}`}
                    onClick={() => setShowLayoutGuides((v) => !v)}
                  >
                    辅助线
                  </button>
                  {layoutBlockTypes.map(({ type, short }) => (
                    <button
                      key={type}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleAddLayoutBlock(type)}
                    >
                      +{short}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={!selectedContextBlockId}
                    onClick={handleDeleteLayoutBlock}
                  >
                    删除选中
                  </button>
                  <span className="player-toolbar-layout-hint">
                    Ctrl+Z/Y 撤销重做 · Ctrl+C/V/X 复制粘贴剪切 · Del 删除 · 方向键微调 · Ctrl+S 保存 · Esc 退出
                  </span>
                </>
              )}
            </div>
          </>
        )}
        {!isClassroom && <span className="player-status">{status}</span>}
        {!isClassroom && live.active && live.votingOpen && (
          <span className="player-live-vote-hint">观众投票中 · {live.voteCount} 票（仅供参考）</span>
        )}
        {!isClassroom && live.active && live.error && (
          <span className="player-live-error-hint" title={live.error}>
            现场异常
          </span>
        )}
      </header>
      )}

      {!isClassroom && live.active && live.joinUrl && liveHostPanelVisible && (
        <LiveSessionHostPanel
          joinUrl={live.joinUrl}
          localJoinUrl={live.localJoinUrl}
          roomId={live.roomId}
          voteCount={live.voteCount}
          currentChoices={live.currentChoices}
          voteCountsByChoice={live.voteCountsByChoice}
          votingOpen={live.votingOpen}
          settings={liveSettings}
          error={live.error}
          onHidePanel={() => setLiveHostPanelVisible(false)}
          onEndSession={endClassroom}
        />
      )}

      {!isClassroom && live.active && !liveHostPanelVisible && (
        <button
          type="button"
          className="live-host-panel-fab"
          onClick={() => setLiveHostPanelVisible(true)}
          aria-label="显示现场互动面板"
        >
          现场
        </button>
      )}

      <div
        className={`player-stage${stageClickAdvance ? ' player-stage-clickable' : ''}${playbackPaused ? ' is-playback-paused' : ''}`}
        style={{ backgroundColor: stageBackground }}
        onPointerDown={() => {
          void stageMediaRef.current?.tryResumeWithSound();
          void resumeActiveAudios(activeAudios.current);
        }}
        onClick={
          stageClickAdvance
            ? () => {
                if (imageClickAdvance) void advanceFromImage();
                else if (videoClickAdvance) void advanceFromVideo();
                else void advanceFromAnalytics();
              }
            : undefined
        }
        onKeyDown={
          stageClickAdvance
            ? (e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (imageClickAdvance) void advanceFromImage();
                  else if (videoClickAdvance) void advanceFromVideo();
                  else void advanceFromAnalytics();
                }
              }
            : undefined
        }
        role={stageClickAdvance ? 'button' : undefined}
        tabIndex={stageClickAdvance ? 0 : undefined}
      >
        <PlayerStageMedia ref={stageMediaRef} onVideoEnded={() => void handleEnded()} />
        {!transitioning && !layoutEditMode && pageWall && (
          <ResponseDock key={currentNode.id} feed={live.danmakuFeed} online={!!live.roomId} />
        )}
        {lesson && !layoutEditMode && (!transitioning || (lesson.kind === 'bayAtlas' && lesson.mode === 'transit')) && (
          <LessonStage key={lesson.kind === 'bayAtlas' && lesson.mode === 'transit' ? 'transit' : lessonVisit}
            lesson={lesson} feed={live.danmakuFeed} rounds={live.voteRounds}
            course={project} jump={id => void playNode(id)} boardHost={boardHost}
            online={!!live.roomId} resolveAsset={resolveMediaUrl}
            onContinue={() => void advanceFromImage()} />
        )}
        {currentNode?.type === 'LiveAnalytics' && !transitioning && (
          <LiveAnalyticsStage
            manual={live.manual.enabled}
            project={project}
            nodeData={currentNode.data as LiveAnalyticsNodeData}
            danmaku={live.danmaku}
            voteRounds={live.voteRounds}
            sessionMetrics={live.sessionMetrics}
            liveActive={live.active}
            onContinue={analyticsClickAdvance ? () => void advanceFromAnalytics() : undefined}
          />
        )}
        {!hasCurrentImageMedia &&
          currentNode?.type !== 'Failed' &&
          currentNode?.type !== 'End' &&
          currentNode?.type !== 'LiveAnalytics' && (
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

        <div className={`player-overlay-viewport ${layoutEditMode ? 'is-layout-edit' : ''}`}>
          <div ref={overlayFrameRef} className="player-overlay-frame">
            {layoutEditMode && layoutContextNode ? (
              <PreviewOverlayEditor
                blocks={layoutBlocks}
                imageUrls={layoutImageUrls}
                frameHeight={overlayFrameHeight}
                showGuides={showLayoutGuides}
                selectedBlockId={selectedContextBlockId}
                onSelectBlock={selectContextBlock}
                onPatchBlock={handleLayoutPatch}
              />
            ) : (
            <div className="overlay-layer" style={transitioning ? { visibility: 'hidden' } : undefined}>
          {overlayImages.map((img) => {
            const d = img.data as {
              x?: number;
              y?: number;
              width?: number;
              height?: number;
              opacity?: number;
              cornerRadius?: number;
              edgeSoftness?: number;
              kenBurns?: import('../types/project').KenBurnsSettings;
            };
            return (
              <ContextOverlayImage
                key={img.id}
                src={imageUrls[img.id]}
                rect={{
                  x: d.x ?? 0,
                  y: d.y ?? 0,
                  width: d.width ?? 0.3,
                  height: d.height ?? 0.3,
                }}
                opacity={d.opacity ?? 1}
                cornerRadius={d.cornerRadius}
                edgeSoftness={d.edgeSoftness}
                kenBurns={d.kenBurns}
                frameHeight={overlayFrameHeight}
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
          <MediaToggleLayers
            blocks={visibleMediaToggleBlocks}
            activeIds={activeMediaToggles}
            mediaUrls={mediaToggleUrls}
          />
          {visibleMediaToggleBlocks.map((block) => {
            const d = block.data as {
              label?: string;
              buttonRect?: { x: number; y: number; width: number; height: number };
              buttonStyle?: import('../types/project').ButtonStyle;
            };
            const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
            const style = d.buttonStyle ?? {};
            const isActive = activeMediaToggles.has(block.id);
            const liveVotes =
              live.active && live.votingOpen && liveSettings.showVoteBadges && blockParticipatesInVote(block)
                ? (live.voteCountsByChoice.get(block.id) ?? 0)
                : null;
            return (
              <button
                key={block.id}
                type="button"
                className={`${getChoiceButtonClassName(style)} media-toggle-btn${isActive ? ' is-active' : ''}${liveVotes !== null ? ' choice-btn-live-vote' : ''}`}
                style={{
                  position: 'absolute',
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.width * 100}%`,
                  height: `${rect.height * 100}%`,
                  overflow: 'visible',
                  zIndex: 5,
                  ...buildChoiceButtonStyle(style, scaleOverlayFontSize(style.fontSize ?? 16, overlayFrameHeight)),
                }}
                onClick={() => void handleMediaToggle(block)}
                title={liveVotes !== null ? `观众 ${liveVotes} 票（仅供参考）` : undefined}
              >
                {d.label ?? '播放'}
                {liveVotes !== null && <span className="choice-live-vote-badge">{liveVotes}</span>}
              </button>
            );
          })}
          {branchUiVisible &&
            visibleBlocks.map((block) => {
              if (block.type === 'MediaToggleBlock') return null;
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
                return (
                  <HotspotButton
                    key={block.id}
                    label={d.label ?? '热区'}
                    hotspotStyle={d.hotspotStyle}
                    shape={d.shape}
                    hotspotPath={d.hotspotPath}
                    hitMaskUrl={hotspotMaskUrls[block.id] ?? null}
                    rect={rect}
                    frameWidth={overlayFrameWidth}
                    frameHeight={overlayFrameHeight}
                    popOutContent={hotspotPopOutContents[block.id] ?? null}
                    resolveAudioUrl={(path) =>
                      dirHandle ? createObjectUrl(dirHandle, path) : Promise.resolve(null)
                    }
                    onClick={() => handleChoice(block)}
                  />
                );
              }
              const d = block.data as {
                decisionText?: string;
                buttonRect?: { x: number; y: number; width: number; height: number };
                buttonStyle?: import('../types/project').ButtonStyle;
              };
              const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
              const style = d.buttonStyle ?? {};
              const choiceIndex = visibleBlocks.slice(0, visibleBlocks.indexOf(block)).filter((b) => b.type === 'VideoBlock').length;
              const liveVotes =
                live.active && live.votingOpen && liveSettings.showVoteBadges && blockParticipatesInVote(block)
                  ? (live.voteCountsByChoice.get(block.id) ?? 0)
                  : null;
              return (
                <button
                  key={block.id}
                  type="button"
                  className={`${getChoiceButtonClassName(style)}${liveVotes !== null ? ' choice-btn-live-vote' : ''}`}
                  style={{
                    position: 'absolute',
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.width * 100}%`,
                    height: `${rect.height * 100}%`,
                    overflow: 'visible',
                    zIndex: 5,
                    ...buildChoiceButtonStyle(style, scaleOverlayFontSize(style.fontSize ?? 16, overlayFrameHeight)),
                    animationDelay: getChoiceButtonEnterDelay(choiceIndex),
                  }}
                  onClick={() => handleChoice(block)}
                  title={liveVotes !== null ? `观众 ${liveVotes} 票（仅供参考）` : undefined}
                >
                  {d.decisionText ?? '选项'}
                  {liveVotes !== null && <span className="choice-live-vote-badge">{liveVotes}</span>}
                </button>
              );
            })}
            </div>
            )}
          </div>
        </div>
        {boardHost.chatRoom&&!boardHost.online&&<BoardDanmaku key={boardHost.chatRoom.id} room={boardHost.chatRoom} settings={liveSettings}/>}
        {live.active &&
          <DanmakuOverlay key={live.roomId || 'local'} classroom={isLessonProject}
            feed={live.danmakuFeed} settings={liveSettings} />}
      </div>
      {isClassroom && (!isLessonProject || showClassroomStatus(status)) && (
        <div id="status" className="player-status player-status--classroom">
          {status}
          {live.active && live.votingOpen && (
            <span className="player-live-vote-hint"> · 观众投票中 · {live.voteCount} 票</span>
          )}
        </div>
      )}
    </div>
  );
}
