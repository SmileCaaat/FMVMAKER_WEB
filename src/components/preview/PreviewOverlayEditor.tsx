import { useCallback, useEffect, useRef, useState } from 'react';
import type { ButtonStyle, ContextEmbeddedBlock, HotspotStyle } from '../../types/project';
import { buildChoiceButtonStyle } from '../../lib/buttonStyleRuntime';
import { buildHotspotEditorVisualStyle } from '../../lib/hotspotStyleRuntime';
import { getContextBlockColor, getEmbeddedBlockLabel } from '../../lib/contextBlocks';
import { resizeRectKeepAspect } from '../../lib/mediaToggleRuntime';
import {
  blockLayoutResizable,
  clamp01,
  clampRect,
  getEmbeddedBlockMediaRect,
  getEmbeddedBlockRect,
  patchEmbeddedBlockMediaRect,
  patchEmbeddedBlockRect,
  snapLayoutRect,
} from '../../lib/overlayBlockLayout';
import { scaleOverlayFontSize } from '../../lib/overlayLayout';
import {
  buildOverlayImageContentStyle,
  computeOverlayImageBorderRadiusPx,
  overlayFrameWidthFromHeight,
} from '../../lib/overlayImageRuntime';
import type { KenBurnsSettings } from '../../types/project';

function toPercent(value: number) {
  return `${value * 100}%`;
}

interface PreviewOverlayEditorProps {
  blocks: ContextEmbeddedBlock[];
  imageUrls: Record<string, string>;
  frameHeight: number;
  showGuides: boolean;
  selectedBlockId: string | null;
  onSelectBlock: (blockId: string | null) => void;
  onPatchBlock: (blockId: string, patch: Record<string, unknown>) => void;
}

export default function PreviewOverlayEditor({
  blocks,
  imageUrls,
  frameHeight,
  showGuides,
  selectedBlockId,
  onSelectBlock,
  onPatchBlock,
}: PreviewOverlayEditorProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(640);
  const liveRectsRef = useRef<Record<string, ReturnType<typeof getEmbeddedBlockRect>>>({});
  const [drag, setDrag] = useState<{
    blockId: string;
    target: 'button' | 'media';
    kind: 'move' | 'resize';
    pointerId: number;
    startRect: ReturnType<typeof getEmbeddedBlockRect>;
    startPointer: { x: number; y: number };
  } | null>(null);
  const [draftRects, setDraftRects] = useState<Record<string, ReturnType<typeof getEmbeddedBlockRect>>>({});

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const syncWidth = () => setFrameWidth(el.clientWidth || 640);
    const observer = new ResizeObserver(syncWidth);
    observer.observe(el);
    syncWidth();
    return () => observer.disconnect();
  }, []);

  const pointerToNormalized = useCallback((clientX: number, clientY: number) => {
    const bounds = frameRef.current?.getBoundingClientRect();
    if (!bounds) return { x: 0, y: 0 };
    return {
      x: clamp01((clientX - bounds.left) / bounds.width),
      y: clamp01((clientY - bounds.top) / bounds.height),
    };
  }, []);

  const getRect = useCallback(
    (block: ContextEmbeddedBlock, target: 'button' | 'media' = 'button') => {
      const key = target === 'media' ? `${block.id}__media` : block.id;
      if (draftRects[key]) return draftRects[key];
      return target === 'media' ? getEmbeddedBlockMediaRect(block) : getEmbeddedBlockRect(block);
    },
    [draftRects],
  );

  useEffect(() => {
    setDraftRects({});
    liveRectsRef.current = {};
  }, [blocks]);

  useEffect(() => {
    if (!drag) return;

    const block = blocks.find((b) => b.id === drag.blockId);
    if (!block) return;

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const point = pointerToNormalized(event.clientX, event.clientY);
      const dx = point.x - drag.startPointer.x;
      const dy = point.y - drag.startPointer.y;
      const start = drag.startRect;
      let next = start;

      const draftKey = drag.target === 'media' ? `${drag.blockId}__media` : drag.blockId;

      if (drag.kind === 'move') {
        if (block.type === 'TextBlock') {
          next = { ...start, x: clamp01(start.x + dx), y: clamp01(start.y + dy) };
        } else {
          next = {
            ...start,
            x: clamp01(start.x + dx),
            y: clamp01(start.y + dy),
          };
          next.x = Math.min(next.x, 1 - next.width);
          next.y = Math.min(next.y, 1 - next.height);
        }
        next = snapLayoutRect(next, showGuides, 'move');
      } else if (block.type === 'MediaToggleBlock' && drag.target === 'media') {
        next = resizeRectKeepAspect(start, dx, dy);
        next = snapLayoutRect(next, showGuides, 'resize');
      } else {
        next = clampRect({
          ...start,
          width: start.width + dx,
          height: start.height + dy,
        });
        next = snapLayoutRect(next, showGuides, 'resize');
      }

      liveRectsRef.current[draftKey] = next;
      setDraftRects((prev) => ({ ...prev, [draftKey]: next }));
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const draftKey = drag.target === 'media' ? `${drag.blockId}__media` : drag.blockId;
      const finalRect = liveRectsRef.current[draftKey] ?? drag.startRect;
      if (drag.target === 'media' && block.type === 'MediaToggleBlock') {
        onPatchBlock(drag.blockId, patchEmbeddedBlockMediaRect(block, finalRect));
      } else {
        onPatchBlock(drag.blockId, patchEmbeddedBlockRect(block, finalRect));
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [blocks, drag, onPatchBlock, pointerToNormalized, showGuides]);

  const beginDrag = (
    block: ContextEmbeddedBlock,
    kind: 'move' | 'resize',
    event: React.PointerEvent,
    target: 'button' | 'media' = 'button',
  ) => {
    if (kind === 'resize' && target === 'button' && !blockLayoutResizable(block.type)) return;
    event.preventDefault();
    event.stopPropagation();
    onSelectBlock(block.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      blockId: block.id,
      target,
      kind,
      pointerId: event.pointerId,
      startRect: getRect(block, target),
      startPointer: pointerToNormalized(event.clientX, event.clientY),
    });
  };

  return (
    <div
      ref={frameRef}
      className="preview-layout-editor"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onSelectBlock(null);
      }}
    >
      {showGuides && <div className="preview-layout-guides" aria-hidden />}

      {blocks.map((block) => {
        const rect = getRect(block);
        const selected = selectedBlockId === block.id;
        const color = getContextBlockColor(block.type);
        const label = getEmbeddedBlockLabel(block);

        if (block.type === 'ImageBlock') {
          const d = block.data as {
            opacity?: number;
            cornerRadius?: number;
            edgeSoftness?: number;
            kenBurns?: KenBurnsSettings;
          };
          const src = imageUrls[block.id];
          const overlayFrameWidth = overlayFrameWidthFromHeight(frameHeight);
          const borderRadiusPx = computeOverlayImageBorderRadiusPx(
            d.cornerRadius,
            rect,
            overlayFrameWidth,
            frameHeight,
          );
          const imageStyle = buildOverlayImageContentStyle(
            d.edgeSoftness,
            rect,
            overlayFrameWidth,
            frameHeight,
            d.kenBurns,
          );
          return (
            <div
              key={block.id}
              className={`preview-layout-item preview-layout-image ${selected ? 'is-selected' : ''}`}
              style={{
                left: toPercent(rect.x),
                top: toPercent(rect.y),
                width: toPercent(rect.width),
                height: toPercent(rect.height),
                opacity: d.opacity ?? 1,
                outlineColor: color,
                ...(borderRadiusPx > 0 ? { borderRadius: borderRadiusPx } : {}),
              }}
              onPointerDown={(event) => beginDrag(block, 'move', event)}
            >
              <span className="preview-layout-badge" style={{ background: color }}>
                图片
              </span>
              {src ? <img src={src} alt="" draggable={false} style={imageStyle} /> : <span className="preview-layout-placeholder">图片</span>}
              <span className="preview-layout-handle" onPointerDown={(event) => beginDrag(block, 'resize', event)} />
            </div>
          );
        }

        if (block.type === 'TextBlock') {
          const d = block.data as { text?: string; fontSize?: number; color?: string };
          return (
            <div
              key={block.id}
              className={`preview-layout-item preview-layout-text ${selected ? 'is-selected' : ''}`}
              style={{
                left: toPercent(rect.x),
                top: toPercent(rect.y),
                color: d.color ?? '#fff',
                fontSize: scaleOverlayFontSize(d.fontSize ?? 24, frameHeight),
                outlineColor: color,
              }}
              onPointerDown={(event) => beginDrag(block, 'move', event)}
            >
              <span className="preview-layout-badge" style={{ background: color }}>
                文字
              </span>
              {d.text || '文字内容'}
            </div>
          );
        }

        if (block.type === 'VideoBlock') {
          const d = block.data as { decisionText?: string; buttonStyle?: ButtonStyle };
          const style = d.buttonStyle ?? {};
          return (
            <div
              key={block.id}
              className={`preview-layout-item preview-layout-button ${selected ? 'is-selected' : ''}`}
              style={{
                left: toPercent(rect.x),
                top: toPercent(rect.y),
                width: toPercent(rect.width),
                height: toPercent(rect.height),
                outlineColor: color,
                ...buildChoiceButtonStyle(style, scaleOverlayFontSize(style.fontSize ?? 16, frameHeight)),
              }}
              onPointerDown={(event) => beginDrag(block, 'move', event)}
            >
              <span className="preview-layout-badge" style={{ background: color }}>
                选项
              </span>
              {d.decisionText || '选项'}
              <span className="preview-layout-handle" onPointerDown={(event) => beginDrag(block, 'resize', event)} />
            </div>
          );
        }

        if (block.type === 'MediaToggleBlock') {
          const d = block.data as { label?: string; buttonStyle?: ButtonStyle };
          const style = d.buttonStyle ?? {};
          const mediaRect = getRect(block, 'media');
          return (
            <div key={block.id} className="preview-layout-media-toggle-group">
              <div
                className={`preview-layout-item preview-layout-media-target ${selected ? 'is-selected' : ''}`}
                style={{
                  left: toPercent(mediaRect.x),
                  top: toPercent(mediaRect.y),
                  width: toPercent(mediaRect.width),
                  height: toPercent(mediaRect.height),
                  outlineColor: color,
                }}
                onPointerDown={(event) => beginDrag(block, 'move', event, 'media')}
              >
                <span className="preview-layout-badge" style={{ background: color }}>
                  媒体
                </span>
                <span className="preview-layout-placeholder">播放区域</span>
                <span
                  className="preview-layout-handle"
                  onPointerDown={(event) => beginDrag(block, 'resize', event, 'media')}
                />
              </div>
              <div
                className={`preview-layout-item preview-layout-button ${selected ? 'is-selected' : ''}`}
                style={{
                  left: toPercent(rect.x),
                  top: toPercent(rect.y),
                  width: toPercent(rect.width),
                  height: toPercent(rect.height),
                  outlineColor: color,
                  ...buildChoiceButtonStyle(style, scaleOverlayFontSize(style.fontSize ?? 16, frameHeight)),
                }}
                onPointerDown={(event) => beginDrag(block, 'move', event)}
              >
                <span className="preview-layout-badge" style={{ background: color }}>
                  非跳转
                </span>
                {d.label || '播放'}
                <span className="preview-layout-handle" onPointerDown={(event) => beginDrag(block, 'resize', event)} />
              </div>
            </div>
          );
        }

        const d = block.data as {
          label?: string;
          hotspotStyle?: HotspotStyle;
          shape?: import('../../types/project').HotspotShape;
          hotspotPath?: import('../../types/project').HotspotPoint[];
          hitMask?: string;
        };
        return (
          <div
            key={block.id}
            className={`preview-layout-item preview-layout-hotspot ${selected ? 'is-selected' : ''}`}
            style={{
              left: toPercent(rect.x),
              top: toPercent(rect.y),
              width: toPercent(rect.width),
              height: toPercent(rect.height),
              outlineColor: color,
              ...buildHotspotEditorVisualStyle(
                d.hotspotStyle,
                rect,
                frameWidth,
                frameHeight,
                d.shape,
                d.hotspotPath,
                null,
              ),
            }}
            onPointerDown={(event) => beginDrag(block, 'move', event)}
          >
            <span className="preview-layout-badge" style={{ background: color }}>
              热区
            </span>
            {d.label || label}
            <span className="preview-layout-handle" onPointerDown={(event) => beginDrag(block, 'resize', event)} />
          </div>
        );
      })}
    </div>
  );
}
