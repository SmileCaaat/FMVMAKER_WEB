import { useCallback, useEffect, useRef, useState } from 'react';
import type { ButtonStyle, HotspotPoint, HotspotShape, HotspotStyle, RectPercent } from '../types/project';
import { buildChoiceButtonStyle, resolveButtonMotion } from '../lib/buttonStyleRuntime';
import { buildHotspotEditorVisualStyle } from '../lib/hotspotStyleRuntime';
import {
  buildHotspotEditorShapeOverlayStyle,
  framePointToPathPoint,
  normalizeHotspotPath,
  resolveHotspotShape,
} from '../lib/hotspotShapeRuntime';
import { scaleOverlayFontSize } from '../lib/overlayLayout';
import {
  buildOverlayImageContentStyle,
  computeOverlayImageBorderRadiusPx,
  overlayFrameWidthFromHeight,
} from '../lib/overlayImageRuntime';
import type { KenBurnsSettings } from '../types/project';
import { cn } from '@/lib/utils';

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toPercent(value: number) {
  return `${value * 100}%`;
}

function formatPercent(value: number) {
  return `${Math.round(value * 1000) / 10}%`;
}

export type InspectorPreviewMode = 'image' | 'text' | 'button' | 'hotspot';

interface InspectorStagePreviewProps {
  mode: InspectorPreviewMode;
  rect: RectPercent;
  onRectChange?: (rect: RectPercent) => void;
  onTextPositionChange?: (x: number, y: number) => void;
  imageUrl?: string | null;
  opacity?: number;
  cornerRadius?: number;
  edgeSoftness?: number;
  kenBurns?: KenBurnsSettings;
  text?: string;
  textColor?: string;
  fontSize?: number;
  buttonLabel?: string;
  buttonStyle?: ButtonStyle;
  hotspotLabel?: string;
  hotspotStyle?: HotspotStyle;
  shape?: HotspotShape;
  hotspotPath?: HotspotPoint[];
  hitMaskUrl?: string | null;
  onPathChange?: (path: HotspotPoint[]) => void;
}

export default function InspectorStagePreview({
  mode,
  rect,
  onRectChange,
  onTextPositionChange,
  imageUrl,
  opacity = 1,
  cornerRadius = 0,
  edgeSoftness = 0,
  kenBurns,
  text = '',
  textColor = '#ffffff',
  fontSize = 24,
  buttonLabel = '选项',
  buttonStyle,
  hotspotLabel = '热区',
  hotspotStyle,
  shape,
  hotspotPath,
  hitMaskUrl,
  onPathChange,
}: InspectorStagePreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(160);
  const [stageWidth, setStageWidth] = useState(284);
  const [drag, setDrag] = useState<
    | {
        kind: 'move' | 'resize';
        pointerId: number;
        startRect: RectPercent;
        startPointer: { x: number; y: number };
      }
    | null
  >(null);
  const [pathDrag, setPathDrag] = useState<
    | {
        index: number;
        pointerId: number;
        startPath: HotspotPoint[];
      }
    | null
  >(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setStageHeight(el.clientHeight || 160);
      setStageWidth(el.clientWidth || 284);
    });
    observer.observe(el);
    setStageHeight(el.clientHeight || 160);
    setStageWidth(el.clientWidth || 284);
    return () => observer.disconnect();
  }, []);

  const pointerToNormalized = useCallback((clientX: number, clientY: number) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return { x: 0, y: 0 };
    return {
      x: clamp((clientX - bounds.left) / bounds.width, 0, 1),
      y: clamp((clientY - bounds.top) / bounds.height, 0, 1),
    };
  }, []);

  useEffect(() => {
    if (!drag) return;

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const point = pointerToNormalized(event.clientX, event.clientY);
      const dx = point.x - drag.startPointer.x;
      const dy = point.y - drag.startPointer.y;
      const start = drag.startRect;

      if (drag.kind === 'move') {
        if (mode === 'text') {
          const nextX = clamp(start.x + dx, 0, 1);
          const nextY = clamp(start.y + dy, 0, 1);
          onRectChange?.({ ...start, x: nextX, y: nextY });
          onTextPositionChange?.(nextX, nextY);
          return;
        }

        const next = {
          ...start,
          x: clamp(start.x + dx, 0, 1 - start.width),
          y: clamp(start.y + dy, 0, 1 - start.height),
        };
        onRectChange?.(next);
        return;
      }

      onRectChange?.({
        ...start,
        width: clamp(start.width + dx, 0.05, 1 - start.x),
        height: clamp(start.height + dy, 0.05, 1 - start.y),
      });
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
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
  }, [drag, mode, onRectChange, onTextPositionChange, pointerToNormalized]);

  useEffect(() => {
    if (!pathDrag) return;

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pathDrag.pointerId) return;
      const point = pointerToNormalized(event.clientX, event.clientY);
      const nextPoint = framePointToPathPoint(point.x, point.y, rect);
      if (!nextPoint) return;
      const nextPath = pathDrag.startPath.map((item, index) =>
        index === pathDrag.index ? nextPoint : item,
      );
      onPathChange?.(nextPath);
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pathDrag.pointerId) return;
      setPathDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [pathDrag, onPathChange, pointerToNormalized, rect]);

  const beginDrag = (kind: 'move' | 'resize', event: React.PointerEvent) => {
    if (kind === 'resize' && mode === 'text') return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      kind,
      pointerId: event.pointerId,
      startRect: { ...rect },
      startPointer: pointerToNormalized(event.clientX, event.clientY),
    });
  };

  const beginPathVertexDrag = (index: number, event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setPathDrag({
      index,
      pointerId: event.pointerId,
      startPath: normalizeHotspotPath(hotspotPath),
    });
  };

  const scaledFontSize = scaleOverlayFontSize(fontSize, stageHeight);
  const scaledButtonFontSize = scaleOverlayFontSize(buttonStyle?.fontSize ?? 16, stageHeight);
  const overlayFrameWidth = overlayFrameWidthFromHeight(stageHeight);
  const overlayImageStyle = buildOverlayImageContentStyle(
    edgeSoftness,
    rect,
    overlayFrameWidth,
    stageHeight,
    kenBurns,
  );
  const overlayImageRadiusPx = computeOverlayImageBorderRadiusPx(
    cornerRadius,
    rect,
    overlayFrameWidth,
    stageHeight,
  );

  const style = buttonStyle ?? {};
  const motion = resolveButtonMotion(style);
  const canResize = mode !== 'text';
  const previewButtonStyle =
    mode === 'button'
      ? {
          ...buildChoiceButtonStyle(style, scaledButtonFontSize),
          left: toPercent(rect.x),
          top: toPercent(rect.y),
          width: toPercent(rect.width),
          height: toPercent(rect.height),
        }
      : null;
  const pathPoints = normalizeHotspotPath(hotspotPath);
  const shapeResolved = resolveHotspotShape(shape);

  return (
    <div className="inspector-preview">
      <div className="inspector-preview-header">
        <span>画面预览</span>
        <span className="inspector-preview-meta">
          X {formatPercent(rect.x)} · Y {formatPercent(rect.y)}
          {canResize ? ` · 宽 ${formatPercent(rect.width)} · 高 ${formatPercent(rect.height)}` : ''}
        </span>
      </div>

      <div ref={stageRef} className="inspector-preview-stage">
        <div className="inspector-preview-grid" aria-hidden />

        {mode === 'image' && (
          <div
            className="inspector-preview-item inspector-preview-image"
            style={{
              left: toPercent(rect.x),
              top: toPercent(rect.y),
              width: toPercent(rect.width),
              height: toPercent(rect.height),
              opacity,
              ...(overlayImageRadiusPx > 0 ? { borderRadius: overlayImageRadiusPx } : {}),
            }}
            onPointerDown={(event) => beginDrag('move', event)}
          >
            {imageUrl ? (
              <img src={imageUrl} alt="" draggable={false} style={overlayImageStyle} />
            ) : (
              <span className="inspector-preview-placeholder">图片</span>
            )}
            <span className="inspector-preview-handle" onPointerDown={(event) => beginDrag('resize', event)} />
          </div>
        )}

        {mode === 'text' && (
          <div
            className="inspector-preview-item inspector-preview-text"
            style={{
              left: toPercent(rect.x),
              top: toPercent(rect.y),
              color: textColor,
              fontSize: scaledFontSize,
            }}
            onPointerDown={(event) => beginDrag('move', event)}
          >
            {text || '文字内容'}
          </div>
        )}

        {mode === 'button' && previewButtonStyle && (
          <div
            className={cn('inspector-preview-item inspector-preview-button', motion !== 'none' && `choice-button--${motion}`)}
            style={previewButtonStyle}
            onPointerDown={(event) => beginDrag('move', event)}
          >
            {buttonLabel || '选项'}
            <span className="inspector-preview-handle" onPointerDown={(event) => beginDrag('resize', event)} />
          </div>
        )}

        {mode === 'hotspot' && (
          <>
            <div
              className="inspector-preview-item inspector-preview-hotspot"
              style={{
                left: toPercent(rect.x),
                top: toPercent(rect.y),
                width: toPercent(rect.width),
                height: toPercent(rect.height),
                ...buildHotspotEditorVisualStyle(
                  hotspotStyle,
                  rect,
                  stageWidth,
                  stageHeight,
                  shape,
                  hotspotPath,
                  hitMaskUrl,
                ),
              }}
              onPointerDown={(event) => beginDrag('move', event)}
            >
              <div
                className="inspector-preview-hotspot-shape"
                style={buildHotspotEditorShapeOverlayStyle(shape, hotspotPath, hitMaskUrl)}
                aria-hidden
              />
              {hotspotLabel || '热区'}
              <span className="inspector-preview-handle" onPointerDown={(event) => beginDrag('resize', event)} />
            </div>
            {shapeResolved === 'path' &&
              pathPoints.map((point, index) => (
                <span
                  key={index}
                  className="inspector-hotspot-path-vertex"
                  style={{
                    left: toPercent(rect.x + point.x * rect.width),
                    top: toPercent(rect.y + point.y * rect.height),
                  }}
                  onPointerDown={(event) => beginPathVertexDrag(index, event)}
                />
              ))}
          </>
        )}
      </div>

      <p className="hint inspector-preview-hint">
        在预览区拖拽移动{canResize ? '，拖拽右下角调整大小' : ''}
        {mode === 'hotspot' && shapeResolved === 'path' ? '；拖拽橙色圆点调整路径' : ''}
      </p>
    </div>
  );
}
