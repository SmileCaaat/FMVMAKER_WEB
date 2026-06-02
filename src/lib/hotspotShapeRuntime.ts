import type { CSSProperties } from 'react';
import type { HotspotPoint, HotspotShape, RectPercent } from '../types/project';
import { DEFAULT_HOTSPOT_PATH } from '../types/project';

const SHAPES = new Set<HotspotShape>(['rect', 'ellipse', 'path', 'mask']);

export function resolveHotspotShape(shape: HotspotShape | undefined): HotspotShape {
  if (shape && SHAPES.has(shape)) return shape;
  return 'rect';
}

export function normalizeHotspotPath(path: HotspotPoint[] | undefined): HotspotPoint[] {
  if (!path?.length) return DEFAULT_HOTSPOT_PATH.map((p) => ({ ...p }));
  return path.map((p) => ({
    x: Math.min(1, Math.max(0, p.x)),
    y: Math.min(1, Math.max(0, p.y)),
  }));
}

export function buildHotspotShapeClipPath(
  shape: HotspotShape | undefined,
  path: HotspotPoint[] | undefined,
  shapeOverride?: HotspotShape,
): string | undefined {
  const resolved = shapeOverride ?? resolveHotspotShape(shape);
  if (resolved === 'rect') return undefined;
  if (resolved === 'ellipse') return 'ellipse(50% 50% at 50% 50%)';
  if (resolved === 'path') {
    const points = normalizeHotspotPath(path);
    if (points.length < 3) return undefined;
    const pairs = points.map((p) => `${(p.x * 100).toFixed(2)}% ${(p.y * 100).toFixed(2)}%`);
    return `polygon(${pairs.join(', ')})`;
  }
  return undefined;
}

export function buildHotspotShapeMaskStyle(hitMaskUrl: string | null | undefined): CSSProperties {
  if (!hitMaskUrl) return {};
  return {
    WebkitMaskImage: `url(${hitMaskUrl})`,
    maskImage: `url(${hitMaskUrl})`,
    WebkitMaskSize: '100% 100%',
    maskSize: '100% 100%',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  };
}

export function buildHotspotShapeButtonStyle(
  shape: HotspotShape | undefined,
  path: HotspotPoint[] | undefined,
  hitMaskUrl: string | null | undefined,
): CSSProperties {
  const resolved = resolveHotspotShape(shape);
  const clipPath = buildHotspotShapeClipPath(shape, path);
  const style: CSSProperties = {};

  if (resolved === 'ellipse') {
    style.borderRadius = '50%';
  }

  if (clipPath) {
    style.clipPath = clipPath;
    style.WebkitClipPath = clipPath;
  }

  if (resolved === 'mask' && hitMaskUrl) {
    Object.assign(style, buildHotspotShapeMaskStyle(hitMaskUrl));
  }

  return style;
}

export function pointInHotspotPath(localX: number, localY: number, path: HotspotPoint[] | undefined): boolean {
  const points = normalizeHotspotPath(path);
  if (points.length < 3) return true;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect = yi > localY !== yj > localY && localX < ((xj - xi) * (localY - yi)) / (yj - yi + 0.000001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInHotspotEllipse(localX: number, localY: number): boolean {
  const dx = localX - 0.5;
  const dy = localY - 0.5;
  return dx * dx + dy * dy <= 0.25;
}

export function pointInHotspotShape(
  localX: number,
  localY: number,
  shape: HotspotShape | undefined,
  path: HotspotPoint[] | undefined,
): boolean {
  const resolved = resolveHotspotShape(shape);
  if (localX < 0 || localX > 1 || localY < 0 || localY > 1) return false;
  if (resolved === 'ellipse') return pointInHotspotEllipse(localX, localY);
  if (resolved === 'path') return pointInHotspotPath(localX, localY, path);
  return true;
}

export function buildHotspotEditorShapeOverlayStyle(
  shape: HotspotShape | undefined,
  path: HotspotPoint[] | undefined,
  hitMaskUrl: string | null | undefined,
): CSSProperties {
  const resolved = resolveHotspotShape(shape);
  const overlay: CSSProperties = {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
  };

  const clipPath = buildHotspotShapeClipPath(resolved, path);
  if (clipPath) {
    overlay.clipPath = clipPath;
    overlay.WebkitClipPath = clipPath;
  }
  if (resolved === 'ellipse') {
    overlay.borderRadius = '50%';
  }
  if (resolved === 'mask' && hitMaskUrl) {
    Object.assign(overlay, buildHotspotShapeMaskStyle(hitMaskUrl));
  }
  return overlay;
}

export function framePointToPathPoint(
  frameX: number,
  frameY: number,
  rect: RectPercent,
): HotspotPoint | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = (frameX - rect.x) / rect.width;
  const y = (frameY - rect.y) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

export const HOTSPOT_SHAPE_LABELS: Record<HotspotShape, string> = {
  rect: '矩形',
  ellipse: '椭圆',
  path: '钢笔路径',
  mask: 'Alpha 蒙版',
};
