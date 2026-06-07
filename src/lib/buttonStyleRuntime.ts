import type { CSSProperties } from 'react';
import type { ButtonMotion, ButtonStyle } from '../types/project';

const DEFAULT_STYLE: Required<Pick<ButtonStyle, 'backgroundColor' | 'color' | 'borderRadius' | 'fontSize' | 'motion'>> = {
  backgroundColor: '#2563eb',
  color: '#ffffff',
  borderRadius: 8,
  fontSize: 16,
  motion: 'lift',
};

export function resolveButtonMotion(style: ButtonStyle | undefined): ButtonMotion {
  return style?.motion ?? DEFAULT_STYLE.motion;
}

export function getChoiceButtonClassName(style: ButtonStyle | undefined): string {
  const motion = resolveButtonMotion(style);
  const classes = ['choice-button', 'choice-button-enter'];
  if (motion !== 'none') classes.push(`choice-button--${motion}`);
  return classes.join(' ');
}

export function buildChoiceButtonStyle(style: ButtonStyle | undefined, fontSizePx: number): CSSProperties {
  const s = { ...DEFAULT_STYLE, ...style };
  const borderWidth = s.borderWidth ?? 0;
  return {
    backgroundColor: s.backgroundColor,
    color: s.color,
    borderRadius: s.borderRadius,
    fontSize: fontSizePx,
    border: borderWidth > 0 ? `${borderWidth}px solid ${s.borderColor ?? 'rgba(255,255,255,0.35)'}` : undefined,
  };
}

export function getChoiceButtonEnterDelay(index: number): string {
  return `${index * 70}ms`;
}

export function applyChoiceButtonDom(
  btn: HTMLButtonElement,
  style: ButtonStyle | undefined,
  fontSizePx: number,
  enterIndex = 0,
  extraClassNames = '',
) {
  const extra = extraClassNames.trim();
  btn.className = extra ? `${getChoiceButtonClassName(style)} ${extra}` : getChoiceButtonClassName(style);
  const computed = buildChoiceButtonStyle(style, fontSizePx);
  btn.style.backgroundColor = String(computed.backgroundColor);
  btn.style.color = String(computed.color);
  btn.style.borderRadius = `${computed.borderRadius}px`;
  btn.style.fontSize = `${fontSizePx}px`;
  btn.style.border = computed.border ? String(computed.border) : '';
  btn.style.animationDelay = getChoiceButtonEnterDelay(enterIndex);
}

export const BUTTON_MOTION_LABELS: Record<ButtonMotion, string> = {
  none: '无',
  lift: '悬停上浮',
  glow: '悬停光晕',
  pulse: '轻微呼吸',
};
