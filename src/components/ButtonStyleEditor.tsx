import { useMemo, useState } from 'react';
import { CUSTOM_STYLE_PRESET_ID, resolveActivePresetId } from '../lib/buttonStylePresets';
import { useProjectStore } from '../store/useProjectStore';
import { BUTTON_MOTION_LABELS } from '../lib/buttonStyleRuntime';
import type { ButtonMotion, ButtonStyle } from '../types/project';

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

interface ButtonStyleEditorProps {
  style: ButtonStyle;
  presetId?: string;
  onChange: (patch: { buttonStyle?: ButtonStyle; buttonStylePresetId?: string }) => void;
}

export default function ButtonStyleEditor({ style, presetId, onChange }: ButtonStyleEditorProps) {
  const presets = useProjectStore((s) => s.buttonStylePresets);
  const addButtonStylePreset = useProjectStore((s) => s.addButtonStylePreset);
  const removeButtonStylePreset = useProjectStore((s) => s.removeButtonStylePreset);
  const [newPresetName, setNewPresetName] = useState('');

  const activePresetId = useMemo(
    () => resolveActivePresetId(presets, style, presetId),
    [presets, style, presetId],
  );

  const applyPreset = (id: string) => {
    if (id === CUSTOM_STYLE_PRESET_ID) {
      onChange({ buttonStylePresetId: CUSTOM_STYLE_PRESET_ID });
      return;
    }
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    onChange({ buttonStylePresetId: preset.id, buttonStyle: { ...preset.style } });
  };

  const patchStyle = (patch: Partial<ButtonStyle>) => {
    onChange({
      buttonStylePresetId: CUSTOM_STYLE_PRESET_ID,
      buttonStyle: { ...style, ...patch },
    });
  };

  const saveCurrentAsPreset = () => {
    const name = newPresetName.trim() || `样式 ${presets.filter((p) => !p.builtIn).length + 1}`;
    const id = addButtonStylePreset(name, style);
    onChange({ buttonStylePresetId: id, buttonStyle: { ...style } });
    setNewPresetName('');
  };

  return (
    <div className="button-style-editor">
      <Field label="样式预设">
        <select value={activePresetId} onChange={(e) => applyPreset(e.target.value)}>
          <option value={CUSTOM_STYLE_PRESET_ID}>自定义</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="button-style-preset-grid">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`button-style-preset-chip ${activePresetId === preset.id ? 'active' : ''}`}
            onClick={() => applyPreset(preset.id)}
            title={preset.name}
          >
            <span
              className="button-style-preset-sample"
              style={{
                backgroundColor: preset.style.backgroundColor ?? '#2563eb',
                color: preset.style.color ?? '#ffffff',
                borderRadius: preset.style.borderRadius ?? 8,
                fontSize: Math.max(10, (preset.style.fontSize ?? 16) * 0.75),
              }}
            >
              Aa
            </span>
            <span className="button-style-preset-name">{preset.name}</span>
            {!preset.builtIn && (
              <span
                className="button-style-preset-remove"
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  removeButtonStylePreset(preset.id);
                  if (activePresetId === preset.id) {
                    onChange({ buttonStylePresetId: CUSTOM_STYLE_PRESET_ID });
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    removeButtonStylePreset(preset.id);
                  }
                }}
              >
                ×
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="button-style-fields">
        <Field label="背景色">
          <input
            type="color"
            value={style.backgroundColor?.startsWith('#') ? style.backgroundColor : '#2563eb'}
            onChange={(e) => patchStyle({ backgroundColor: e.target.value })}
          />
        </Field>
        <Field label="文字色">
          <input
            type="color"
            value={style.color?.startsWith('#') ? style.color : '#ffffff'}
            onChange={(e) => patchStyle({ color: e.target.value })}
          />
        </Field>
        <Field label={`圆角 (${style.borderRadius ?? 8}px)`}>
          <input
            type="range"
            min={0}
            max={32}
            step={1}
            value={style.borderRadius ?? 8}
            onChange={(e) => patchStyle({ borderRadius: parseInt(e.target.value, 10) })}
          />
        </Field>
        <Field label={`字号 (${style.fontSize ?? 16}px)`}>
          <input
            type="range"
            min={10}
            max={36}
            step={1}
            value={style.fontSize ?? 16}
            onChange={(e) => patchStyle({ fontSize: parseInt(e.target.value, 10) })}
          />
        </Field>
        <Field label="描边色">
          <input
            type="color"
            value={style.borderColor?.startsWith('#') ? style.borderColor : '#ffffff'}
            onChange={(e) => patchStyle({ borderColor: e.target.value, borderWidth: style.borderWidth || 1 })}
          />
        </Field>
        <Field label={`描边宽度 (${style.borderWidth ?? 0}px)`}>
          <input
            type="range"
            min={0}
            max={4}
            step={1}
            value={style.borderWidth ?? 0}
            onChange={(e) => patchStyle({ borderWidth: parseInt(e.target.value, 10) })}
          />
        </Field>
        <Field label="动效">
          <select
            value={style.motion ?? 'lift'}
            onChange={(e) => patchStyle({ motion: e.target.value as ButtonMotion })}
          >
            {(Object.keys(BUTTON_MOTION_LABELS) as ButtonMotion[]).map((key) => (
              <option key={key} value={key}>
                {BUTTON_MOTION_LABELS[key]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="button-style-save-row">
        <input
          type="text"
          value={newPresetName}
          placeholder="新样式名称"
          onChange={(e) => setNewPresetName(e.target.value)}
        />
        <button type="button" className="btn btn-sm" onClick={saveCurrentAsPreset}>
          保存为样式
        </button>
      </div>
    </div>
  );
}
