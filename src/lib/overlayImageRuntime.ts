import type { CSSProperties } from 'react';
import type { KenBurnsSettings, RectPercent } from '../types/project';
import {
  buildHotspotFeatherMaskValue,
  computeHotspotBorderRadiusPx,
  computeHotspotFeatherPx,
} from './hotspotStyleRuntime';
import { applyKenBurnsToElement, getKenBurnsCss } from './kenBurns';

export function clampEdgeSoftness(value: number | undefined): number {
  return Math.min(1, Math.max(0, value ?? 0));
}

export function overlayFrameWidthFromHeight(frameHeight: number): number {
  return (frameHeight * 16) / 9;
}

export function buildOverlayImageFeatherMask(
  edgeSoftness: number | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
): string | undefined {
  const softness = clampEdgeSoftness(edgeSoftness);
  if (softness <= 0) return undefined;
  const featherPx = computeHotspotFeatherPx(softness, rect, frameWidth, frameHeight);
  const widthPx = rect.width * frameWidth;
  const heightPx = rect.height * frameHeight;
  return buildHotspotFeatherMaskValue(featherPx, widthPx, heightPx);
}

export function buildOverlayImageFeatherStyle(
  edgeSoftness: number | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
): CSSProperties {
  const mask = buildOverlayImageFeatherMask(edgeSoftness, rect, frameWidth, frameHeight);
  if (!mask) return {};
  return {
    WebkitMaskImage: mask,
    maskImage: mask,
    WebkitMaskComposite: 'source-in',
    maskComposite: 'intersect',
  };
}

export function clampCornerRadius(value: number | undefined): number {
  return Math.min(0.5, Math.max(0, value ?? 0));
}

export function computeOverlayImageBorderRadiusPx(
  cornerRadius: number | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
): number {
  return computeHotspotBorderRadiusPx(clampCornerRadius(cornerRadius), rect, frameWidth, frameHeight);
}

export function buildOverlayImageViewportStyle(
  rect: RectPercent,
  opacity?: number,
  cornerRadius?: number,
  frameWidth?: number,
  frameHeight?: number,
): CSSProperties {
  const radiusPx =
    frameWidth && frameHeight
      ? computeOverlayImageBorderRadiusPx(cornerRadius, rect, frameWidth, frameHeight)
      : 0;
  return {
    position: 'absolute',
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.width * 100}%`,
    height: `${rect.height * 100}%`,
    opacity: opacity ?? 1,
    overflow: 'hidden',
    ...(radiusPx > 0 ? { borderRadius: radiusPx } : {}),
  };
}

export function buildOverlayImageContentStyle(
  edgeSoftness: number | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
  kenBurns?: KenBurnsSettings,
): CSSProperties {
  return {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
    transformOrigin: 'center center',
    ...getKenBurnsCss(kenBurns),
    ...buildOverlayImageFeatherStyle(edgeSoftness, rect, frameWidth, frameHeight),
  };
}

export function applyOverlayImageFeatherToElement(
  el: HTMLElement,
  edgeSoftness: number | undefined,
  rect: RectPercent,
  frameWidth: number,
  frameHeight: number,
) {
  const mask = buildOverlayImageFeatherMask(edgeSoftness, rect, frameWidth, frameHeight);
  if (mask) {
    el.style.setProperty('-webkit-mask-image', mask);
    el.style.setProperty('mask-image', mask);
    el.style.setProperty('-webkit-mask-composite', 'source-in');
    el.style.setProperty('mask-composite', 'intersect');
  } else {
    el.style.removeProperty('-webkit-mask-image');
    el.style.removeProperty('mask-image');
    el.style.removeProperty('-webkit-mask-composite');
    el.style.removeProperty('mask-composite');
  }
}

export function mountContextOverlayImage(
  container: HTMLElement,
  options: {
    src: string;
    rect: RectPercent;
    opacity?: number;
    cornerRadius?: number;
    edgeSoftness?: number;
    kenBurns?: KenBurnsSettings;
    frameHeight: number;
  },
) {
  const frameWidth = overlayFrameWidthFromHeight(options.frameHeight);
  const viewport = document.createElement('div');
  viewport.className = 'overlay-image-viewport';
  const viewportStyle = buildOverlayImageViewportStyle(
    options.rect,
    options.opacity,
    options.cornerRadius,
    frameWidth,
    options.frameHeight,
  );
  viewport.style.position = 'absolute';
  viewport.style.left = String(viewportStyle.left);
  viewport.style.top = String(viewportStyle.top);
  viewport.style.width = String(viewportStyle.width);
  viewport.style.height = String(viewportStyle.height);
  viewport.style.opacity = String(viewportStyle.opacity);
  viewport.style.overflow = 'hidden';
  if (viewportStyle.borderRadius != null) {
    viewport.style.borderRadius =
      typeof viewportStyle.borderRadius === 'number'
        ? `${viewportStyle.borderRadius}px`
        : String(viewportStyle.borderRadius);
  }

  const img = document.createElement('img');
  img.className = 'overlay-image';
  img.src = options.src;
  img.alt = '';
  img.style.width = '100%';
  img.style.height = '100%';
  img.style.objectFit = 'contain';
  img.style.display = 'block';
  img.style.transformOrigin = 'center center';
  applyOverlayImageFeatherToElement(img, options.edgeSoftness, options.rect, frameWidth, options.frameHeight);
  applyKenBurnsToElement(img, options.kenBurns);

  viewport.appendChild(img);
  container.appendChild(viewport);
}
