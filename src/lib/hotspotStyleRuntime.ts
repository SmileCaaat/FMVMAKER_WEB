import type { CSSProperties } from 'react';
import type { HotspotHoverEffect, HotspotStyle, RectPercent } from '../types/project';
import { DEFAULT_HOTSPOT_STYLE } from '../types/project';
import { buildHotspotShapeButtonStyle, resolveHotspotShape } from './hotspotShapeRuntime';

export type ResolvedHotspotStyle = Required<Omit<HotspotStyle, 'hoverSound'> & { hoverSound: string }>;

const HOVER_EFFECTS = new Set<HotspotHoverEffect>([
  'none',
  'softGlow',
  'edgeOnly',
  'brighten',
  'dim',
  'pulseSoft',
  'popOut',
  'popOutGlow',
]);

const HOVER_CURSORS = new Set<import('../types/project').HotspotHoverCursor>([
  'pointer',
  'default',
  'zoom-in',
  'grab',
  'crosshair',
]);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function resolveHotspotStyle(style: HotspotStyle | undefined): ResolvedHotspotStyle {
  const hoverEffect =
    style?.hoverEffect && HOVER_EFFECTS.has(style.hoverEffect)
      ? style.hoverEffect
      : DEFAULT_HOTSPOT_STYLE.hoverEffect;
  const hoverCursor =
    style?.hoverCursor && HOVER_CURSORS.has(style.hoverCursor)
      ? style.hoverCursor
      : DEFAULT_HOTSPOT_STYLE.hoverCursor;

  return {
    cornerRadius: style?.cornerRadius ?? DEFAULT_HOTSPOT_STYLE.cornerRadius,
    edgeSoftness: style?.edgeSoftness ?? DEFAULT_HOTSPOT_STYLE.edgeSoftness,
    hoverEffect,
    hoverIntensity: clamp(style?.hoverIntensity ?? DEFAULT_HOTSPOT_STYLE.hoverIntensity, 0, 1),
    hoverTint: style?.hoverTint?.trim() || DEFAULT_HOTSPOT_STYLE.hoverTint,
    hoverDelayMs: Math.max(0, style?.hoverDelayMs ?? DEFAULT_HOTSPOT_STYLE.hoverDelayMs),
    showLabelOnHover: style?.showLabelOnHover ?? DEFAULT_HOTSPOT_STYLE.showLabelOnHover,
    hoverCursor,
    hoverSound: style?.hoverSound?.trim() ?? DEFAULT_HOTSPOT_STYLE.hoverSound,
    hoverSoundVolume: clamp(style?.hoverSoundVolume ?? DEFAULT_HOTSPOT_STYLE.hoverSoundVolume, 0, 1),
    clickRipple: style?.clickRipple ?? DEFAULT_HOTSPOT_STYLE.clickRipple,
    popOutSource: (() => {
      const raw = (style?.popOutSource ?? DEFAULT_HOTSPOT_STYLE.popOutSource) as string;
      if (raw === 'image' || raw === 'imageBlock') return 'image';
      if (raw === 'video' || raw === 'videoBlock') return 'video';
      return 'background';
    })(),
    popOutImage: style?.popOutImage?.trim() ?? DEFAULT_HOTSPOT_STYLE.popOutImage,
    popOutVideo: style?.popOutVideo?.trim() ?? DEFAULT_HOTSPOT_STYLE.popOutVideo,
    popOutPreset:
      style?.popOutPreset && style.popOutPreset in { subtle: 1, normal: 1, strong: 1 }
        ? style.popOutPreset
        : DEFAULT_HOTSPOT_STYLE.popOutPreset,
  };
}

export function hexToRgbChannels(hex: string): string {
  const normalized = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    return `${r}, ${g}, ${b}`;
  }
  return '255, 255, 255';
}

export function getHotspotRectPixelSize(rect: RectPercent, frameWidth: number, frameHeight: number) {
  return {
    width: rect.width * frameWidth,
    height: rect.height * frameHeight,
  };
}

export function computeHotspotBorderRadiusPx(
  cornerRadius: number,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
): number {
  const { width, height } = getHotspotRectPixelSize(rect, frameWidth, frameHeight);
  return cornerRadius * Math.min(width, height) * 0.5;
}

export function computeHotspotFeatherPx(
  edgeSoftness: number,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
): number {
  const { width, height } = getHotspotRectPixelSize(rect, frameWidth, frameHeight);
  return edgeSoftness * Math.min(width, height) * 0.45;
}

export function buildHotspotFeatherMaskValue(
  featherPx: number,
  widthPx: number,
  heightPx: number,
): string | undefined {
  if (featherPx <= 0.5 || widthPx <= 0 || heightPx <= 0) return undefined;
  const fx = Math.min((featherPx / widthPx) * 100, 49);
  const fy = Math.min((featherPx / heightPx) * 100, 49);
  const right = 100 - fx;
  const bottom = 100 - fy;
  return `linear-gradient(to right, transparent 0%, #000 ${fx.toFixed(2)}%, #000 ${right.toFixed(2)}%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 ${fy.toFixed(2)}%, #000 ${bottom.toFixed(2)}%, transparent 100%)`;
}

const HOVER_EFFECT_CLASS: Record<HotspotHoverEffect, string | null> = {
  none: null,
  softGlow: 'hotspot-button--soft-glow',
  edgeOnly: 'hotspot-button--edge-only',
  brighten: 'hotspot-button--brighten',
  dim: 'hotspot-button--dim',
  pulseSoft: 'hotspot-button--pulse-soft',
  popOut: 'hotspot-button--pop-out',
  popOutGlow: 'hotspot-button--pop-out hotspot-button--soft-glow',
};

export function getHotspotButtonClassName(style: HotspotStyle | undefined): string {
  const resolved = resolveHotspotStyle(style);
  const classes = ['hotspot-button'];
  const effect = resolved.hoverEffect;
  const hasGlow =
    effect === 'softGlow' ||
    effect === 'edgeOnly' ||
    effect === 'brighten' ||
    effect === 'dim' ||
    effect === 'pulseSoft' ||
    effect === 'popOutGlow';
  if (hasGlow) classes.push('hotspot-button--has-hover');
  if (effect === 'popOut' || effect === 'popOutGlow') classes.push('hotspot-button--pop-out-mode');
  const effectClass = HOVER_EFFECT_CLASS[effect];
  if (effectClass) classes.push(...effectClass.split(' ').filter(Boolean));
  if (resolved.showLabelOnHover) classes.push('hotspot-button--show-label');
  if (resolved.clickRipple) classes.push('hotspot-button--click-ripple');
  return classes.join(' ');
}

export function buildHotspotCssVariables(style: HotspotStyle | undefined): Record<string, string> {
  const resolved = resolveHotspotStyle(style);
  return {
    '--hotspot-hover-intensity': String(resolved.hoverIntensity),
    '--hotspot-hover-delay': `${resolved.hoverDelayMs}ms`,
    '--hotspot-tint-rgb': hexToRgbChannels(resolved.hoverTint),
  };
}

export function buildHotspotButtonStyle(
  style: HotspotStyle | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
  shape?: import('../types/project').HotspotShape,
  path?: import('../types/project').HotspotPoint[],
  hitMaskUrl?: string | null,
): CSSProperties {
  const resolved = resolveHotspotStyle(style);
  const { width, height } = getHotspotRectPixelSize(rect, frameWidth, frameHeight);
  const borderRadius =
    resolveHotspotShape(shape) === 'ellipse'
      ? '50%'
      : computeHotspotBorderRadiusPx(resolved.cornerRadius, rect, frameWidth, frameHeight);
  const featherPx = computeHotspotFeatherPx(resolved.edgeSoftness, rect, frameWidth, frameHeight);
  const mask = buildHotspotFeatherMaskValue(featherPx, width, height);

  const css: CSSProperties = {
    position: 'absolute',
    borderRadius: typeof borderRadius === 'number' ? borderRadius : borderRadius,
    cursor: resolved.hoverCursor,
    ...buildHotspotCssVariables(style),
    ...buildHotspotShapeButtonStyle(shape, path, hitMaskUrl),
  };

  if (typeof borderRadius === 'number') {
    css.borderRadius = borderRadius;
  }

  if (mask) {
    css['--hotspot-feather-mask' as string] = mask;
  }

  return css;
}

export function buildHotspotEditorVisualStyle(
  style: HotspotStyle | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
  shape?: import('../types/project').HotspotShape,
  path?: import('../types/project').HotspotPoint[],
  hitMaskUrl?: string | null,
): CSSProperties {
  const resolved = resolveHotspotStyle(style);
  const { width, height } = getHotspotRectPixelSize(rect, frameWidth, frameHeight);
  const borderRadius =
    resolveHotspotShape(shape) === 'ellipse'
      ? '50%'
      : computeHotspotBorderRadiusPx(resolved.cornerRadius, rect, frameWidth, frameHeight);
  const featherPx = computeHotspotFeatherPx(resolved.edgeSoftness, rect, frameWidth, frameHeight);
  const mask = buildHotspotFeatherMaskValue(featherPx, width, height);

  const visual: CSSProperties = {
    borderRadius: typeof borderRadius === 'number' ? borderRadius : borderRadius,
    background: 'rgba(249, 115, 22, 0.32)',
    border: 'none',
    boxShadow: 'inset 0 0 0 1px rgba(249, 115, 22, 0.72)',
    ...buildHotspotCssVariables(style),
    ...buildHotspotShapeButtonStyle(shape, path, hitMaskUrl),
  };

  if (mask) {
    const featherMask = mask;
    if (visual.WebkitMaskImage) {
      visual.WebkitMaskImage = `${featherMask}, ${visual.WebkitMaskImage}`;
      visual.maskImage = `${featherMask}, ${visual.maskImage}`;
    } else {
      visual.WebkitMaskImage = featherMask;
      visual.maskImage = featherMask;
      visual.WebkitMaskComposite = 'source-in';
      visual.maskComposite = 'intersect';
    }
  }

  return visual;
}

export function setHotspotRippleOrigin(element: HTMLElement, event: PointerEvent) {
  const bounds = element.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return;
  const x = ((event.clientX - bounds.left) / bounds.width) * 100;
  const y = ((event.clientY - bounds.top) / bounds.height) * 100;
  element.style.setProperty('--hotspot-ripple-x', `${x}%`);
  element.style.setProperty('--hotspot-ripple-y', `${y}%`);
}

export function applyHotspotButtonDom(
  btn: HTMLButtonElement,
  style: HotspotStyle | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
  label?: string,
  options?: {
    shape?: import('../types/project').HotspotShape;
    path?: import('../types/project').HotspotPoint[];
    hitMaskUrl?: string | null;
  },
) {
  const resolved = resolveHotspotStyle(style);
  btn.className = getHotspotButtonClassName(style);
  btn.title = label ?? '热区';

  const computed = buildHotspotButtonStyle(
    style,
    rect,
    frameWidth,
    frameHeight,
    options?.shape,
    options?.path,
    options?.hitMaskUrl,
  );
  if (typeof computed.borderRadius === 'number') {
    btn.style.borderRadius = `${computed.borderRadius}px`;
  } else if (typeof computed.borderRadius === 'string') {
    btn.style.borderRadius = computed.borderRadius;
  }
  btn.style.cursor = String(computed.cursor ?? 'pointer');

  const shapeStyleMap: Array<[string, keyof CSSProperties]> = [
    ['clip-path', 'clipPath'],
    ['-webkit-clip-path', 'WebkitClipPath'],
    ['-webkit-mask-image', 'WebkitMaskImage'],
    ['mask-image', 'maskImage'],
    ['-webkit-mask-size', 'WebkitMaskSize'],
    ['mask-size', 'maskSize'],
    ['-webkit-mask-repeat', 'WebkitMaskRepeat'],
    ['mask-repeat', 'maskRepeat'],
    ['-webkit-mask-position', 'WebkitMaskPosition'],
    ['mask-position', 'maskPosition'],
  ];
  for (const [cssName, key] of shapeStyleMap) {
    const value = computed[key];
    if (typeof value === 'string' && value) {
      btn.style.setProperty(cssName, value);
    }
  }

  for (const [key, value] of Object.entries(buildHotspotCssVariables(style))) {
    btn.style.setProperty(key, value);
  }

  const mask = computed['--hotspot-feather-mask' as keyof CSSProperties];
  if (typeof mask === 'string') {
    btn.style.setProperty('--hotspot-feather-mask', mask);
  } else {
    btn.style.removeProperty('--hotspot-feather-mask');
  }

  const existingLabel = btn.querySelector('.hotspot-button-label');
  if (resolved.showLabelOnHover) {
    const labelEl = existingLabel ?? document.createElement('span');
    labelEl.className = 'hotspot-button-label';
    labelEl.textContent = label?.trim() || '热区';
    if (!existingLabel) btn.appendChild(labelEl);
  } else if (existingLabel) {
    existingLabel.remove();
  }
}

export function resolveHotspotHoverSound(
  style: HotspotStyle | undefined,
): { path: string; volume: number } | null {
  const resolved = resolveHotspotStyle(style);
  if (!resolved.hoverSound) return null;
  return { path: resolved.hoverSound, volume: resolved.hoverSoundVolume };
}

export const HOTSPOT_HOVER_EFFECT_LABELS: Record<HotspotHoverEffect, string> = {
  none: '无',
  softGlow: '柔和光晕',
  edgeOnly: '细边光',
  brighten: '区域提亮',
  dim: '区域压暗',
  pulseSoft: '轻柔呼吸',
  popOut: '区域突出',
  popOutGlow: '突出 + 光晕',
};

export const HOTSPOT_HOVER_CURSOR_LABELS: Record<
  import('../types/project').HotspotHoverCursor,
  string
> = {
  pointer: '手型',
  default: '默认',
  'zoom-in': '放大镜',
  grab: '抓取',
  crosshair: '十字',
};
