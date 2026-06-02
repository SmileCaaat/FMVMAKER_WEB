import type { HotspotStyle, HotspotStylePreset } from '../types/project';
import { DEFAULT_HOTSPOT_STYLE } from '../types/project';

export const CUSTOM_HOTSPOT_PRESET_ID = 'custom';

export const DEFAULT_HOTSPOT_STYLE_PRESETS: HotspotStylePreset[] = [
  {
    id: 'hotspot_preset_soft_glow',
    name: '柔和光晕',
    builtIn: true,
    style: {
      cornerRadius: 0.12,
      edgeSoftness: 0.35,
      hoverEffect: 'softGlow',
      hoverIntensity: 0.65,
      hoverTint: '#ffffff',
    },
  },
  {
    id: 'hotspot_preset_subtle_edge',
    name: '细边提示',
    builtIn: true,
    style: {
      cornerRadius: 0.1,
      edgeSoftness: 0.28,
      hoverEffect: 'edgeOnly',
      hoverIntensity: 0.5,
      hoverTint: '#ffffff',
    },
  },
  {
    id: 'hotspot_preset_brighten',
    name: '区域提亮',
    builtIn: true,
    style: {
      cornerRadius: 0.08,
      edgeSoftness: 0.4,
      hoverEffect: 'brighten',
      hoverIntensity: 0.55,
      hoverTint: '#ffffff',
    },
  },
  {
    id: 'hotspot_preset_dim',
    name: '区域压暗',
    builtIn: true,
    style: {
      cornerRadius: 0.08,
      edgeSoftness: 0.4,
      hoverEffect: 'dim',
      hoverIntensity: 0.5,
    },
  },
  {
    id: 'hotspot_preset_pulse_soft',
    name: '轻柔呼吸',
    builtIn: true,
    style: {
      cornerRadius: 0.14,
      edgeSoftness: 0.38,
      hoverEffect: 'pulseSoft',
      hoverIntensity: 0.6,
      hoverTint: '#ffffff',
    },
  },
  {
    id: 'hotspot_preset_warm',
    name: '暖色交互',
    builtIn: true,
    style: {
      cornerRadius: 0.12,
      edgeSoftness: 0.35,
      hoverEffect: 'softGlow',
      hoverIntensity: 0.7,
      hoverTint: '#fbbf24',
    },
  },
  {
    id: 'hotspot_preset_cool',
    name: '冷色交互',
    builtIn: true,
    style: {
      cornerRadius: 0.12,
      edgeSoftness: 0.35,
      hoverEffect: 'softGlow',
      hoverIntensity: 0.65,
      hoverTint: '#93c5fd',
    },
  },
  {
    id: 'hotspot_preset_tutorial',
    name: '教程引导',
    builtIn: true,
    style: {
      cornerRadius: 0.1,
      edgeSoftness: 0.32,
      hoverEffect: 'softGlow',
      hoverIntensity: 0.75,
      hoverTint: '#fde68a',
      showLabelOnHover: true,
      hoverDelayMs: 120,
    },
  },
  {
    id: 'hotspot_preset_explore',
    name: '探索放大镜',
    builtIn: true,
    style: {
      cornerRadius: 0.16,
      edgeSoftness: 0.42,
      hoverEffect: 'edgeOnly',
      hoverIntensity: 0.45,
      hoverTint: '#e2e8f0',
      hoverCursor: 'zoom-in',
    },
  },
  {
    id: 'hotspot_preset_stealth',
    name: '完全隐形',
    builtIn: true,
    style: {
      cornerRadius: 0.12,
      edgeSoftness: 0.35,
      hoverEffect: 'none',
      clickRipple: false,
    },
  },
];

export function findHotspotStylePreset(id: string | undefined): HotspotStylePreset | null {
  if (!id || id === CUSTOM_HOTSPOT_PRESET_ID) return null;
  return DEFAULT_HOTSPOT_STYLE_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function resolveActiveHotspotPresetId(
  style: HotspotStyle | undefined,
  presetId: string | undefined,
): string {
  if (presetId && presetId !== CUSTOM_HOTSPOT_PRESET_ID) {
    const preset = findHotspotStylePreset(presetId);
    if (preset) return preset.id;
  }
  const match = DEFAULT_HOTSPOT_STYLE_PRESETS.find((preset) => hotspotStylesEqual(preset.style, style));
  return match?.id ?? CUSTOM_HOTSPOT_PRESET_ID;
}

export function hotspotStylesEqual(a: HotspotStyle | undefined, b: HotspotStyle | undefined): boolean {
  const left = { ...DEFAULT_HOTSPOT_STYLE, ...a };
  const right = { ...DEFAULT_HOTSPOT_STYLE, ...b };
  return (
    left.cornerRadius === right.cornerRadius &&
    left.edgeSoftness === right.edgeSoftness &&
    left.hoverEffect === right.hoverEffect &&
    left.hoverIntensity === right.hoverIntensity &&
    left.hoverTint === right.hoverTint &&
    left.hoverDelayMs === right.hoverDelayMs &&
    left.showLabelOnHover === right.showLabelOnHover &&
    left.hoverCursor === right.hoverCursor &&
    left.hoverSound === right.hoverSound &&
    left.hoverSoundVolume === right.hoverSoundVolume &&
    left.clickRipple === right.clickRipple
  );
}
