import type { CSSProperties } from 'react';
import type { KenBurnsSettings } from '../types/project';

export function normalizeKenBurns(settings?: KenBurnsSettings): KenBurnsSettings | null {
  if (!settings?.enabled) return null;
  return {
    enabled: true,
    durationSeconds: Math.max(1, settings.durationSeconds ?? 8),
    scaleFrom: settings.scaleFrom ?? 1,
    scaleTo: Math.max(settings.scaleFrom ?? 1, settings.scaleTo ?? 1.12),
    translateX: settings.translateX ?? 0,
    translateY: settings.translateY ?? 0,
  };
}

export function getKenBurnsCss(settings?: KenBurnsSettings): CSSProperties {
  const kb = normalizeKenBurns(settings);
  if (!kb) return {};
  return {
    animation: `fmv-ken-burns ${kb.durationSeconds}s ease-in-out infinite alternate`,
    ['--kb-scale-from' as string]: String(kb.scaleFrom),
    ['--kb-scale-to' as string]: String(kb.scaleTo),
    ['--kb-translate-x' as string]: `${kb.translateX}%`,
    ['--kb-translate-y' as string]: `${kb.translateY}%`,
  };
}

export function applyKenBurnsToElement(el: HTMLElement, settings?: KenBurnsSettings): void {
  const kb = normalizeKenBurns(settings);
  const props = ['--kb-scale-from', '--kb-scale-to', '--kb-translate-x', '--kb-translate-y'] as const;
  if (!kb) {
    el.style.animation = '';
    props.forEach((p) => el.style.removeProperty(p));
    return;
  }
  el.style.setProperty('--kb-scale-from', String(kb.scaleFrom));
  el.style.setProperty('--kb-scale-to', String(kb.scaleTo));
  el.style.setProperty('--kb-translate-x', `${kb.translateX}%`);
  el.style.setProperty('--kb-translate-y', `${kb.translateY}%`);
  el.style.animation = `fmv-ken-burns ${kb.durationSeconds}s ease-in-out infinite alternate`;
  el.style.transformOrigin = 'center center';
}
