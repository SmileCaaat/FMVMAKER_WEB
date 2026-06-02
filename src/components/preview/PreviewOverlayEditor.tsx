import { useCallback, useEffect, useRef, useState } from 'react';
import type { ButtonStyle, ContextEmbeddedBlock, HotspotStyle } from '../../types/project';
import { buildChoiceButtonStyle } from '../../lib/buttonStyleRuntime';
import { buildHotspotEditorVisualStyle } from '../../lib/hotspotStyleRuntime';
import { getContextBlockColor, getEmbeddedBlockLabel } from '../../lib/contextBlocks';
import {
  blockLayoutResizable,
  clamp01,
  clampRect,
  getEmbeddedBlockRect,
  patchEmbeddedBlockRect,
  snapLayoutRect,
} from '../../lib/overlayBlockLayout';
import { scaleOverlayFontSize } from '../../lib/overlayLayout';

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
    (block: ContextEmbeddedBlock) => draftRects[block.id] ?? getEmbeddedBlockRect(block),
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
      } else {
        next = clampRect({
          ...start,
          width: start.width + dx,
          height: start.height + dy,
        });
        next = snapLayoutRect(next, showGuides, 'resize');
      }

      liveRectsRef.current[drag.blockId] = next;
      setDraftRects((prev) => ({ ...prev, [drag.blockId]: next }));
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const finalRect = liveRectsRef.current[drag.blockId] ?? drag.startRect;
      onPatchBlock(drag.blockId, patchEmbeddedBlockRect(block, finalRect));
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
  ) => {
    if (kind === 'resize' && !blockLayoutResizable(block.type)) return;
    event.preventDefault();
    event.stopPropagation();
    onSelectBlock(block.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      blockId: block.id,
      kind,
      pointerId: event.pointerId,
      startRect: getRect(block),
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
          const d = block.data as { opacity?: number };
          const src = imageUrls[block.id];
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
              }}
              onPointerDown={(event) => beginDrag(block, 'move', event)}
            >
              <span className="preview-layout-badge" style={{ background: color }}>
                图片
              </span>
              {src ? <img src={src} alt="" draggable={false} /> : <span className="preview-layout-placeholder">图片</span>}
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
