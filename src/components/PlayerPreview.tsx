import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createObjectUrl } from '../lib/fileSystem';
import { playOneShotSound, resolveClickSoundForBlock } from '../lib/buttonClickRuntime';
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
  getIdleVideo,
  getMainVideo,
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
  getImageAdvanceMode,
  getImageAutoAdvanceMs,
  getImagePageStyle,
  getImagePath,
  imageAdvanceOnAuto,
  imageAdvanceOnClick,
} from '../lib/imagePageRuntime';
import { useProjectStore } from '../store/useProjectStore';
import KenBurnsImage from './player/KenBurnsImage';
import type { FmvProjectNode, ImageFit, InventoryItem, KenBurnsSettings } from '../types/project';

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
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [imagePageSrc, setImagePageSrc] = useState<string | null>(null);
  const [imagePageFit, setImagePageFit] = useState<ImageFit>('cover');
  const [imagePageBg, setImagePageBg] = useState('#000000');
  const [imagePageKenBurns, setImagePageKenBurns] = useState<KenBurnsSettings | undefined>();
  const [loop, setLoop] = useState(false);
  const [showChoices, setShowChoices] = useState(false);
  const [overlayImages, setOverlayImages] = useState<FmvProjectNode[]>([]);
  const [overlayTexts, setOverlayTexts] = useState<FmvProjectNode[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [inventory, setInventory] = useState<Set<string>>(new Set());
  const [ownedItems, setOwnedItems] = useState<Map<string, InventoryItem & { wasUsed?: boolean }>>(new Map());
  const [status, setStatus] = useState('');
  const [jumpTarget, setJumpTarget] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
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

  const imageClickAdvance =
    currentNode &&
    isImagePageNodeType(currentNode.type) &&
    imagePageSrc &&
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

  const loadImagePage = useCallback(
    async (node: FmvProjectNode) => {
      const style = getImagePageStyle(node);
      setImagePageFit(style.fit);
      setImagePageBg(style.backgroundColor);
      setImagePageKenBurns(style.kenBurns);
      const path = getImagePath(node);
      if (!dirHandle || !path) {
        setImagePageSrc(null);
        return;
      }
      const url = await createObjectUrl(dirHandle, path);
      if (url) {
        urlCache.current.push(url);
        setImagePageSrc(url);
      }
    },
    [dirHandle],
  );

  const loadVideo = useCallback(
    async (path: string, shouldLoop: boolean) => {
      if (!dirHandle || !path) {
        setVideoSrc(null);
        return;
      }
      setImagePageSrc(null);
      const url = await createObjectUrl(dirHandle, path);
      if (url) {
        urlCache.current.push(url);
        setVideoSrc(url);
        setLoop(shouldLoop);
      }
    },
    [dirHandle],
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
      if (node.type === 'End') {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setShowChoices(false);
        setVideoSrc(null);
        setImagePageSrc(null);
        await syncNodeAudio(node, 'main');
        setStatus('到达结束节点');
        return;
      }
      if (isImagePageNodeType(node.type)) {
        setCurrentNodeId(nodeId);
        setPhase('main');
        setVideoSrc(null);
        setStatus(`${node.type === 'ImageContext' ? '图片上下文' : '图片'}: ${(node.data as { title?: string }).title ?? node.type}`);
        await loadImagePage(node);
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
        setVideoSrc(null);
        setImagePageSrc(null);
        await syncNodeAudio(node, 'main');
        const next = resolveNextAfterVideo(project, node);
        if (next) await playNode(next);
        return;
      }

      setCurrentNodeId(nodeId);
      setPhase('main');
      setShowChoices(false);
      setImagePageSrc(null);
      setStatus(`播放: ${(node.data as { title?: string }).title ?? node.type}`);

      const mainPath = getMainVideo(node);
      await loadVideo(mainPath, isLoopingMain(node));
      await updateOverlays(node, 'main');
      await syncNodeAudio(node, 'main');

      if (node.type === 'VideoContext' && isLoopingMain(node)) {
        setShowChoices(true);
      }
    },
    [project, loadVideo, loadImagePage, updateOverlays, syncNodeAudio],
  );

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
    if (!node || !isImagePageNodeType(node.type) || !imagePageSrc) return;
    if (node.type === 'ImageContext' && contextHasInteractiveBlocks(buildContextNode(project, node))) return;
    const mode = getImageAdvanceMode(node);
    if (!imageAdvanceOnAuto(mode)) return;
    const timer = window.setTimeout(() => {
      void advanceFromImageRef.current();
    }, getImageAutoAdvanceMs(node));
    return () => window.clearTimeout(timer);
  }, [project, currentNodeId, imagePageSrc]);

  useEffect(() => {
    const entry = resolveEntryNodeId(project);
    void playNode(entry);
    return () => revokeUrls();
  }, []);

  const handleEnded = useCallback(async () => {
    const node = getNodeById(project, currentNodeId);
    if (!node) return;

    if (phase === 'main' && hasIdleLoop(node)) {
      setPhase('idle');
      const idlePath = getIdleVideo(node);
      await loadVideo(idlePath, true);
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
  }, [project, currentNodeId, phase, loadVideo, updateOverlays, playNode, syncNodeAudio]);

  const handleChoice = useCallback(
    async (block: FmvProjectNode) => {
      if (!canShowInteractiveBlock(block, inventory, ownedItems)) return;

      const click = resolveClickSoundForBlock(block, project);
      if (click && dirHandle) {
        void playOneShotSound(click.path, click.volume, (path) => createObjectUrl(dirHandle, path));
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
    [project, dirHandle, inventory, ownedItems, playNode],
  );

  const visibleBlocks = useMemo(() => {
    const node = getNodeById(project, currentNodeId);
    if (!node || !isFlowContextType(node.type) || !showChoices) return [];
    const ctx = buildContextNode(project, node);
    return [...ctx.blocks.videoBlocks, ...ctx.blocks.hotspotBlocks].filter((b) =>
      canShowInteractiveBlock(b, inventory, ownedItems),
    );
  }, [project, currentNodeId, inventory, ownedItems, showChoices]);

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
        style={imagePageSrc ? { backgroundColor: imagePageBg } : undefined}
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
        {videoSrc ? (
          <video
            ref={videoRef}
            key={videoSrc}
            className="player-video"
            src={videoSrc}
            autoPlay
            playsInline
            loop={loop}
            onEnded={loop ? undefined : handleEnded}
          />
        ) : imagePageSrc ? (
          <KenBurnsImage
            key={imagePageSrc}
            src={imagePageSrc}
            fit={imagePageFit}
            backgroundColor={imagePageBg}
            kenBurns={imagePageKenBurns}
          />
        ) : (
          <div className="player-placeholder">无视频 / 已结束</div>
        )}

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
                  fontSize: d.fontSize ?? 24,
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
                    fontSize: style.fontSize ?? 16,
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
  );
}
