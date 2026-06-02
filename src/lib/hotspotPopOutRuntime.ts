import type { CSSProperties } from 'react';
import type {
  HotspotPoint,
  HotspotPopOutPreset,
  HotspotStyle,
  ImageFit,
  RectPercent,
} from '../types/project';
import { DEFAULT_HOTSPOT_STYLE } from '../types/project';
import { cssObjectFit } from './imagePageRuntime';
import { resolveHotspotStyle } from './hotspotStyleRuntime';
import { buildHotspotShapeClipPath, buildHotspotShapeMaskStyle, resolveHotspotShape } from './hotspotShapeRuntime';

export interface PopOutPresetValues {
  scale: number;
  liftPx: number;
  shadowOpacity: number;
  brightness: number;
}

export const POP_OUT_PRESET_VALUES: Record<HotspotPopOutPreset, PopOutPresetValues> = {
  subtle: { scale: 1.03, liftPx: 1, shadowOpacity: 0.22, brightness: 1.04 },
  normal: { scale: 1.05, liftPx: 3, shadowOpacity: 0.45, brightness: 1.08 },
  strong: { scale: 1.08, liftPx: 6, shadowOpacity: 0.62, brightness: 1.12 },
};

export const POP_OUT_PRESET_LABELS: Record<HotspotPopOutPreset, string> = {
  subtle: '轻微',
  normal: '标准',
  strong: '明显',
};

export type HotspotPopOutContentKind = 'background' | 'image' | 'video';

export interface HotspotPopOutSpec {
  kind: HotspotPopOutContentKind;
  /** Assets 相对路径；background 模式可为空（用舞台 URL） */
  assetPath?: string;
  fit?: ImageFit;
}

export interface HotspotPopOutContent {
  kind: HotspotPopOutContentKind;
  url: string;
  fit?: ImageFit;
}

export function resolvePopOutPreset(style: HotspotStyle | undefined): HotspotPopOutPreset {
  const preset = style?.popOutPreset ?? DEFAULT_HOTSPOT_STYLE.popOutPreset;
  if (preset in POP_OUT_PRESET_VALUES) return preset;
  return 'normal';
}

export function getPopOutPresetValues(style: HotspotStyle | undefined): PopOutPresetValues {
  return POP_OUT_PRESET_VALUES[resolvePopOutPreset(style)];
}

export function usesPopOutEffect(style: HotspotStyle | undefined): boolean {
  const effect = resolveHotspotStyle(style).hoverEffect;
  return effect === 'popOut' || effect === 'popOutGlow';
}

export function usesPopOutGlow(style: HotspotStyle | undefined): boolean {
  return resolveHotspotStyle(style).hoverEffect === 'popOutGlow';
}

export function buildPopOutCssVariables(style: HotspotStyle | undefined): Record<string, string> {
  const preset = getPopOutPresetValues(style);
  return {
    '--hotspot-pop-scale': String(preset.scale),
    '--hotspot-pop-lift': `${preset.liftPx}px`,
    '--hotspot-pop-brightness': String(preset.brightness),
    '--hotspot-pop-shadow': String(preset.shadowOpacity),
  };
}

export function buildBackgroundPopOutLayerStyle(
  style: HotspotStyle | undefined,
  shape: import('../types/project').HotspotShape | undefined,
  path: HotspotPoint[] | undefined,
  hitMaskUrl: string | null | undefined,
): CSSProperties {
  const resolvedShape = resolveHotspotShape(shape);
  const clipPath = buildHotspotShapeClipPath(shape, path);

  return {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    clipPath: clipPath && resolvedShape !== 'mask' ? clipPath : undefined,
    WebkitClipPath: clipPath && resolvedShape !== 'mask' ? clipPath : undefined,
    ...(resolvedShape === 'mask' && hitMaskUrl ? buildHotspotShapeMaskStyle(hitMaskUrl) : {}),
    ...buildPopOutCssVariables(style),
  };
}

/** 底图裁切：对齐舞台背景 */
export function buildBackgroundPopOutImageStyle(rect: RectPercent, imageFit: ImageFit): CSSProperties {
  const rw = Math.max(rect.width, 0.0001);
  const rh = Math.max(rect.height, 0.0001);
  return {
    position: 'absolute',
    left: `${(-rect.x / rw) * 100}%`,
    top: `${(-rect.y / rh) * 100}%`,
    width: `${(1 / rw) * 100}%`,
    height: `${(1 / rh) * 100}%`,
    objectFit: cssObjectFit(imageFit),
    pointerEvents: 'none',
    userSelect: 'none',
  };
}

/** 热区内联图片/视频：铺满热区形状 */
export function buildHotspotInlineMediaStyle(fit: ImageFit = 'contain'): CSSProperties {
  return {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: cssObjectFit(fit),
    pointerEvents: 'none',
    userSelect: 'none',
  };
}

export function resolvePopOutSource(style: HotspotStyle | undefined): import('../types/project').HotspotPopOutSource {
  const raw = (style?.popOutSource ?? DEFAULT_HOTSPOT_STYLE.popOutSource) as string;
  if (raw === 'image' || raw === 'imageBlock') return 'image';
  if (raw === 'video' || raw === 'videoBlock') return 'video';
  return 'background';
}

export const POP_OUT_SOURCE_LABELS: Record<
  import('../types/project').HotspotPopOutSource,
  string
> = {
  background: '底图裁切（热区内）',
  image: '关联图片（热区内播放）',
  video: '关联视频（热区内播放）',
};

export function resolveHotspotPopOutSpec(style: HotspotStyle | undefined): HotspotPopOutSpec | null {
  if (!usesPopOutEffect(style)) return null;
  const resolved = resolveHotspotStyle(style);
  const source = resolvePopOutSource(style);

  if (source === 'background') {
    return { kind: 'background', fit: 'cover' };
  }

  if (source === 'image') {
    if (!resolved.popOutImage) return null;
    return { kind: 'image', assetPath: resolved.popOutImage, fit: 'contain' };
  }

  if (!resolved.popOutVideo) return null;
  return { kind: 'video', assetPath: resolved.popOutVideo };
}

export function usesHotspotInlinePopOut(style: HotspotStyle | undefined): boolean {
  const source = resolvePopOutSource(style);
  return source === 'image' || source === 'video';
}
