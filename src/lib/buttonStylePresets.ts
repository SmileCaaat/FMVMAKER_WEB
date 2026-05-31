import type { ButtonStyle, ButtonStylePreset } from '../types/project';

export const CUSTOM_STYLE_PRESET_ID = 'custom';

export const DEFAULT_BUTTON_STYLE_PRESETS: ButtonStylePreset[] = [
  {
    id: 'preset_primary',
    name: '主色按钮',
    builtIn: true,
    style: { backgroundColor: '#2563eb', color: '#ffffff', borderRadius: 8, fontSize: 16, motion: 'lift' },
  },
  {
    id: 'preset_danger',
    name: '强调红',
    builtIn: true,
    style: { backgroundColor: '#dc2626', color: '#ffffff', borderRadius: 8, fontSize: 16, motion: 'lift' },
  },
  {
    id: 'preset_outline',
    name: '透明描边',
    builtIn: true,
    style: {
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      color: '#ffffff',
      borderRadius: 999,
      fontSize: 15,
      borderColor: 'rgba(255, 255, 255, 0.45)',
      borderWidth: 1,
      motion: 'glow',
    },
  },
  {
    id: 'preset_soft',
    name: '柔和圆角',
    builtIn: true,
    style: { backgroundColor: '#8b5cf6', color: '#ffffff', borderRadius: 16, fontSize: 18, motion: 'pulse' },
  },
  {
    id: 'preset_minimal',
    name: '简约白',
    builtIn: true,
    style: { backgroundColor: '#f8fafc', color: '#0f172a', borderRadius: 6, fontSize: 14, motion: 'lift' },
  },
  {
    id: 'preset_glass',
    name: '玻璃拟态',
    builtIn: true,
    style: {
      backgroundColor: 'rgba(255, 255, 255, 0.12)',
      color: '#ffffff',
      borderRadius: 12,
      fontSize: 16,
      borderColor: 'rgba(255, 255, 255, 0.28)',
      borderWidth: 1,
      motion: 'glow',
    },
  },
];

export function mergeButtonStylePresets(existing?: ButtonStylePreset[]): ButtonStylePreset[] {
  const custom = (existing ?? []).filter((p) => !p.builtIn && !DEFAULT_BUTTON_STYLE_PRESETS.some((d) => d.id === p.id));
  return [...DEFAULT_BUTTON_STYLE_PRESETS, ...custom];
}

export function createButtonStylePresetId(): string {
  return `preset_${crypto.randomUUID().slice(0, 8)}`;
}

export function findButtonStylePreset(
  presets: ButtonStylePreset[],
  id: string | undefined,
): ButtonStylePreset | null {
  if (!id || id === CUSTOM_STYLE_PRESET_ID) return null;
  return presets.find((p) => p.id === id) ?? null;
}

export function stylesEqual(a: ButtonStyle | undefined, b: ButtonStyle | undefined): boolean {
  const left = a ?? {};
  const right = b ?? {};
  return (
    (left.backgroundColor ?? '#2563eb') === (right.backgroundColor ?? '#2563eb') &&
    (left.color ?? '#ffffff') === (right.color ?? '#ffffff') &&
    (left.borderRadius ?? 8) === (right.borderRadius ?? 8) &&
    (left.fontSize ?? 16) === (right.fontSize ?? 16) &&
    (left.borderColor ?? '') === (right.borderColor ?? '') &&
    (left.borderWidth ?? 0) === (right.borderWidth ?? 0) &&
    (left.motion ?? 'lift') === (right.motion ?? 'lift')
  );
}

export function resolveActivePresetId(
  presets: ButtonStylePreset[],
  style: ButtonStyle | undefined,
  presetId: string | undefined,
): string {
  if (presetId && presetId !== CUSTOM_STYLE_PRESET_ID) {
    const preset = findButtonStylePreset(presets, presetId);
    if (preset && stylesEqual(style, preset.style)) return preset.id;
  }
  const matched = presets.find((p) => stylesEqual(style, p.style));
  return matched?.id ?? CUSTOM_STYLE_PRESET_ID;
}
