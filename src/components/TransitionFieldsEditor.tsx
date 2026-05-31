import type { ReactNode } from 'react';
import type { NodeTransitionOverride, TransitionMode, TransitionModeOverride } from '../types/project';

const MODE_OPTIONS: { value: TransitionModeOverride; label: string }[] = [
  { value: 'inherit', label: '继承项目默认' },
  { value: 'none', label: '硬切' },
  { value: 'fadeBlack', label: '淡入淡出到黑' },
  { value: 'crossfade', label: '叠化' },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

export function ProjectTransitionEditor({
  transitionMode,
  transitionDurationMs,
  internalTransitionMode,
  internalTransitionDurationMs,
  onChange,
}: {
  transitionMode: TransitionMode;
  transitionDurationMs: number;
  internalTransitionMode: TransitionMode;
  internalTransitionDurationMs: number;
  onChange: (patch: {
    transitionMode?: TransitionMode;
    transitionDurationMs?: number;
    internalTransitionMode?: TransitionMode;
    internalTransitionDurationMs?: number;
  }) => void;
}) {
  return (
    <div className="variable-editor-section">
      <div className="variable-editor-header">
        <strong>镜头转场（项目默认）</strong>
      </div>
      <Field label="节点切换模式">
        <select
          value={transitionMode}
          onChange={(e) => onChange({ transitionMode: e.target.value as TransitionMode })}
        >
          <option value="fadeBlack">淡入淡出到黑</option>
          <option value="crossfade">叠化</option>
          <option value="none">硬切</option>
        </select>
      </Field>
      <Field label="切换时长 (ms)">
        <input
          type="number"
          min={0}
          max={5000}
          step={50}
          value={transitionDurationMs}
          onChange={(e) => onChange({ transitionDurationMs: parseInt(e.target.value, 10) || 0 })}
        />
      </Field>
      <Field label="同节点内切换（如 VideoContext → idle）">
        <select
          value={internalTransitionMode}
          onChange={(e) => onChange({ internalTransitionMode: e.target.value as TransitionMode })}
        >
          <option value="crossfade">叠化</option>
          <option value="fadeBlack">淡入淡出到黑</option>
          <option value="none">硬切</option>
        </select>
      </Field>
      <Field label="同节点内时长 (ms)">
        <input
          type="number"
          min={0}
          max={5000}
          step={50}
          value={internalTransitionDurationMs}
          onChange={(e) => onChange({ internalTransitionDurationMs: parseInt(e.target.value, 10) || 0 })}
        />
      </Field>
      <p className="hint">各媒体节点可单独覆盖进入/离开转场；选项跳转时使用源节点 exit + 目标节点 enter。</p>
    </div>
  );
}

export function NodeTransitionFieldsEditor({
  data,
  onChange,
}: {
  data: Record<string, unknown>;
  onChange: (patch: Partial<NodeTransitionOverride>) => void;
}) {
  const enterMode = (data.enterTransitionMode as TransitionModeOverride | undefined) ?? 'inherit';
  const exitMode = (data.exitTransitionMode as TransitionModeOverride | undefined) ?? 'inherit';
  const enterMs = data.enterTransitionMs as number | undefined;
  const exitMs = data.exitTransitionMs as number | undefined;

  return (
    <div className="variable-editor-section">
      <div className="variable-editor-header">
        <strong>转场覆盖</strong>
      </div>
      <Field label="进入模式">
        <select
          value={enterMode}
          onChange={(e) =>
            onChange({ enterTransitionMode: e.target.value as NodeTransitionOverride['enterTransitionMode'] })
          }
        >
          {MODE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="进入时长 (ms，留空=项目默认)">
        <input
          type="number"
          min={0}
          max={5000}
          step={50}
          value={enterMs ?? ''}
          placeholder="默认"
          onChange={(e) =>
            onChange({ enterTransitionMs: e.target.value === '' ? undefined : parseInt(e.target.value, 10) || 0 })
          }
        />
      </Field>
      <Field label="离开模式">
        <select
          value={exitMode}
          onChange={(e) =>
            onChange({ exitTransitionMode: e.target.value as NodeTransitionOverride['exitTransitionMode'] })
          }
        >
          {MODE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="离开时长 (ms，留空=项目默认)">
        <input
          type="number"
          min={0}
          max={5000}
          step={50}
          value={exitMs ?? ''}
          placeholder="默认"
          onChange={(e) =>
            onChange({ exitTransitionMs: e.target.value === '' ? undefined : parseInt(e.target.value, 10) || 0 })
          }
        />
      </Field>
    </div>
  );
}
