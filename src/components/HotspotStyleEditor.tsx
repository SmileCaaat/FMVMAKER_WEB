import { useMemo } from 'react';
import {
  CUSTOM_HOTSPOT_PRESET_ID,
  DEFAULT_HOTSPOT_STYLE_PRESETS,
  resolveActiveHotspotPresetId,
} from '../lib/hotspotStylePresets';
import {
  HOTSPOT_HOVER_CURSOR_LABELS,
  HOTSPOT_HOVER_EFFECT_LABELS,
  resolveHotspotStyle,
} from '../lib/hotspotStyleRuntime';
import { useProjectStore } from '../store/useProjectStore';
import { POP_OUT_PRESET_LABELS, POP_OUT_SOURCE_LABELS, usesPopOutEffect } from '../lib/hotspotPopOutRuntime';
import type { HotspotHoverCursor, HotspotHoverEffect, HotspotPopOutPreset, HotspotPopOutSource, HotspotStyle } from '../types/project';

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

interface HotspotStyleEditorProps {
  style: HotspotStyle | undefined;
  presetId?: string;
  showPopOutOptions?: boolean;
  /** ImageContext 支持底图裁切；VideoContext 仅支持热区内播图/视频 */
  popOutBackgroundSupported?: boolean;
  onChange: (patch: { hotspotStyle?: HotspotStyle; hotspotStylePresetId?: string }) => void;
}

export default function HotspotStyleEditor({
  style,
  presetId,
  showPopOutOptions = false,
  popOutBackgroundSupported = true,
  onChange,
}: HotspotStyleEditorProps) {
  const audioFiles = useProjectStore((s) => s.assets.audio);
  const imageFiles = useProjectStore((s) => s.assets.images);
  const videoFiles = useProjectStore((s) => s.assets.videos);
  const resolved = resolveHotspotStyle(style);
  const activePresetId = useMemo(
    () => resolveActiveHotspotPresetId(style, presetId),
    [style, presetId],
  );
  const hasHoverEffect = resolved.hoverEffect !== 'none';
  const hoverEffectOptions = (Object.keys(HOTSPOT_HOVER_EFFECT_LABELS) as HotspotHoverEffect[]).filter(
    (key) => showPopOutOptions || (key !== 'popOut' && key !== 'popOutGlow'),
  );
  const showPopOutFields = showPopOutOptions && usesPopOutEffect(resolved);
  const popOutSourceOptions = (
    Object.keys(POP_OUT_SOURCE_LABELS) as HotspotPopOutSource[]
  ).filter((source) => popOutBackgroundSupported || source !== 'background');
  const showPopOutImageField = showPopOutFields && resolved.popOutSource === 'image';
  const showPopOutVideoField = showPopOutFields && resolved.popOutSource === 'video';

  const patchStyle = (patch: Partial<HotspotStyle>) => {
    const next: HotspotStyle = { ...resolved, ...patch };
    if (!popOutBackgroundSupported && usesPopOutEffect(next) && next.popOutSource === 'background') {
      next.popOutSource = 'image';
    }
    onChange({
      hotspotStylePresetId: CUSTOM_HOTSPOT_PRESET_ID,
      hotspotStyle: next,
    });
  };

  const applyPreset = (id: string) => {
    if (id === CUSTOM_HOTSPOT_PRESET_ID) {
      onChange({ hotspotStylePresetId: CUSTOM_HOTSPOT_PRESET_ID });
      return;
    }
    const preset = DEFAULT_HOTSPOT_STYLE_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    onChange({
      hotspotStylePresetId: preset.id,
      hotspotStyle: { ...preset.style },
    });
  };

  return (
    <div className="hotspot-style-editor">
      <Field label="样式预设">
        <select value={activePresetId} onChange={(e) => applyPreset(e.target.value)}>
          <option value={CUSTOM_HOTSPOT_PRESET_ID}>自定义</option>
          {DEFAULT_HOTSPOT_STYLE_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="hotspot-style-preset-grid">
        {DEFAULT_HOTSPOT_STYLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`hotspot-style-preset-chip ${activePresetId === preset.id ? 'active' : ''}`}
            onClick={() => applyPreset(preset.id)}
            title={preset.name}
          >
            <span
              className="hotspot-style-preset-sample"
              style={{
                background:
                  preset.style.hoverEffect === 'dim'
                    ? 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.35), rgba(0,0,0,0))'
                    : `radial-gradient(circle at 50% 50%, ${preset.style.hoverTint ?? '#ffffff'}55, transparent)`,
              }}
            />
            <span className="hotspot-style-preset-name">{preset.name}</span>
          </button>
        ))}
      </div>

      <div className="hotspot-style-fields">
        <Field label={`圆角 (${Math.round(resolved.cornerRadius * 100)}%)`}>
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={Math.round(resolved.cornerRadius * 100)}
            onChange={(e) => patchStyle({ cornerRadius: parseInt(e.target.value, 10) / 100 })}
          />
        </Field>
        <Field label={`边缘羽化 (${Math.round(resolved.edgeSoftness * 100)}%)`}>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(resolved.edgeSoftness * 100)}
            onChange={(e) => patchStyle({ edgeSoftness: parseInt(e.target.value, 10) / 100 })}
          />
        </Field>
        <Field label="悬停效果">
          <select
            value={resolved.hoverEffect}
            onChange={(e) => patchStyle({ hoverEffect: e.target.value as HotspotHoverEffect })}
          >
            {(hoverEffectOptions).map((key) => (
              <option key={key} value={key}>
                {HOTSPOT_HOVER_EFFECT_LABELS[key]}
              </option>
            ))}
          </select>
        </Field>
        {hasHoverEffect && (
          <>
            <Field label={`悬停强度 (${Math.round(resolved.hoverIntensity * 100)}%)`}>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(resolved.hoverIntensity * 100)}
                onChange={(e) => patchStyle({ hoverIntensity: parseInt(e.target.value, 10) / 100 })}
              />
            </Field>
            <Field label="悬停色调">
              <input
                type="color"
                value={resolved.hoverTint.startsWith('#') ? resolved.hoverTint : '#ffffff'}
                onChange={(e) => patchStyle({ hoverTint: e.target.value })}
              />
            </Field>
            <Field label={`悬停延迟 (${resolved.hoverDelayMs}ms)`}>
              <input
                type="range"
                min={0}
                max={800}
                step={20}
                value={resolved.hoverDelayMs}
                onChange={(e) => patchStyle({ hoverDelayMs: parseInt(e.target.value, 10) })}
              />
            </Field>
          </>
        )}
        {showPopOutFields && (
          <>
            <Field label="突出来源">
              <select
                value={resolved.popOutSource}
                onChange={(e) => patchStyle({ popOutSource: e.target.value as HotspotPopOutSource })}
              >
                {popOutSourceOptions.map((source) => (
                  <option key={source} value={source}>
                    {POP_OUT_SOURCE_LABELS[source]}
                  </option>
                ))}
              </select>
            </Field>
            {!popOutBackgroundSupported && (
              <p className="hint">VideoContext 不支持底图裁切；可直接选 Assets 图片或视频，在热区形状内悬停播放。</p>
            )}
            {showPopOutImageField && (
              <Field label="热区图片">
                <select
                  value={resolved.popOutImage}
                  onChange={(e) => patchStyle({ popOutImage: e.target.value })}
                >
                  <option value="">— 选择图片 —</option>
                  {imageFiles.map((image) => (
                    <option key={image} value={image}>
                      {image}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {showPopOutVideoField && (
              <Field label="热区视频">
                <select
                  value={resolved.popOutVideo}
                  onChange={(e) => patchStyle({ popOutVideo: e.target.value })}
                >
                  <option value="">— 选择视频 —</option>
                  {videoFiles.map((video) => (
                    <option key={video} value={video}>
                      {video}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="突出强度">
              <div className="hotspot-pop-out-preset-row">
                {(Object.keys(POP_OUT_PRESET_LABELS) as HotspotPopOutPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-sm ${resolved.popOutPreset === preset ? 'btn-primary' : ''}`}
                    onClick={() => patchStyle({ popOutPreset: preset })}
                  >
                    {POP_OUT_PRESET_LABELS[preset]}
                  </button>
                ))}
              </div>
            </Field>
          </>
        )}
        <Field label="悬停光标">
          <select
            value={resolved.hoverCursor}
            onChange={(e) => patchStyle({ hoverCursor: e.target.value as HotspotHoverCursor })}
          >
            {(Object.keys(HOTSPOT_HOVER_CURSOR_LABELS) as HotspotHoverCursor[]).map((key) => (
              <option key={key} value={key}>
                {HOTSPOT_HOVER_CURSOR_LABELS[key]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="悬停显示名称">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={resolved.showLabelOnHover}
              onChange={(e) => patchStyle({ showLabelOnHover: e.target.checked })}
            />
            <span>悬停时在热区内显示 label</span>
          </label>
        </Field>
        <Field label="点击涟漪">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={resolved.clickRipple}
              onChange={(e) => patchStyle({ clickRipple: e.target.checked })}
            />
            <span>点击时显示涟漪反馈</span>
          </label>
        </Field>
        <Field label="悬停音效">
          <select
            value={resolved.hoverSound}
            onChange={(e) => patchStyle({ hoverSound: e.target.value })}
          >
            <option value="">— 无 —</option>
            {audioFiles.map((audio) => (
              <option key={audio} value={audio}>
                {audio}
              </option>
            ))}
          </select>
        </Field>
        {resolved.hoverSound && (
          <Field label={`悬停音量 (${Math.round(resolved.hoverSoundVolume * 100)}%)`}>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(resolved.hoverSoundVolume * 100)}
              onChange={(e) => patchStyle({ hoverSoundVolume: parseInt(e.target.value, 10) / 100 })}
            />
          </Field>
        )}
      </div>
    </div>
  );
}
