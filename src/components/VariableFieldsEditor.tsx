import { useProjectStore } from '../store/useProjectStore';
import type { GameVariableDefinition, VariableCompareOp, VariableCondition, VariableEffect } from '../types/project';
import { VARIABLE_COMPARE_LABELS } from '../lib/variableRuntime';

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

export function ProjectVariablesEditor() {
  const variables = useProjectStore((s) => s.variables);
  const setProjectVariables = useProjectStore((s) => s.setProjectVariables);

  const update = (next: GameVariableDefinition[]) => setProjectVariables(next);

  const addVariable = () => {
    const id = `var_${crypto.randomUUID().slice(0, 6)}`;
    update([...variables, { id, name: '新变量', defaultValue: 0 }]);
  };

  const patchVariable = (index: number, patch: Partial<GameVariableDefinition>) => {
    update(variables.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  };

  const removeVariable = (index: number) => {
    update(variables.filter((_, i) => i !== index));
  };

  return (
    <div className="variable-editor-section">
      <div className="variable-editor-header">
        <span>数值变量（评分 / 好感）</span>
        <button type="button" className="btn btn-sm" onClick={addVariable}>
          + 变量
        </button>
      </div>
      {variables.length === 0 ? (
        <p className="hint">暂无变量。添加后可在选项上配置条件与增减，并在 End 页展示结算。</p>
      ) : (
        <ul className="variable-editor-list">
          {variables.map((v, index) => (
            <li key={v.id} className="variable-editor-row">
              <div className="variable-editor-row-main">
                <span className="variable-editor-id" title="内部 ID，创建后不可修改">
                  {v.id}
                </span>
                <div className="variable-editor-fields">
                  <input
                    value={v.name}
                    onChange={(e) => patchVariable(index, { name: e.target.value })}
                    placeholder="变量名"
                  />
                  <input
                    type="number"
                    step={1}
                    value={v.defaultValue ?? 0}
                    onChange={(e) => patchVariable(index, { defaultValue: parseFloat(e.target.value) || 0 })}
                    title="初始值"
                  />
                </div>
              </div>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => removeVariable(index)}>
                删
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VariableEffectsEditor({
  effects,
  onChange,
}: {
  effects?: VariableEffect[];
  onChange: (effects: VariableEffect[]) => void;
}) {
  const variables = useProjectStore((s) => s.variables);
  const list = effects ?? [];

  if (variables.length === 0) {
    return <p className="hint">请先在 Start 节点属性中定义项目变量。</p>;
  }

  const patch = (index: number, patchEffect: Partial<VariableEffect>) => {
    onChange(list.map((e, i) => (i === index ? { ...e, ...patchEffect } : e)));
  };

  return (
    <Field label="变量变化（点击选项时评分 / 增减）">
      <div className="variable-effects-editor">
        {list.map((effect, index) => (
          <div key={index} className="variable-effect-row">
            <select
              value={effect.variableId}
              onChange={(e) => patch(index, { variableId: e.target.value })}
            >
              <option value="">— 变量 —</option>
              {variables.map((v) => (
                <option key={v.id} value={v.id} title={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <select value={effect.op} onChange={(e) => patch(index, { op: e.target.value as VariableEffect['op'] })}>
              <option value="add">增加</option>
              <option value="set">设为</option>
            </select>
            <input
              type="number"
              step={1}
              value={effect.value}
              onChange={(e) => patch(index, { value: parseFloat(e.target.value) || 0 })}
            />
            <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange(list.filter((_, i) => i !== index))}>
              删
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onChange([...list, { variableId: variables[0]?.id ?? '', op: 'add', value: 1 }])}
        >
          + 添加变化
        </button>
      </div>
    </Field>
  );
}

export function VariableConditionsEditor({
  conditions,
  onChange,
}: {
  conditions?: VariableCondition[];
  onChange: (conditions: VariableCondition[]) => void;
}) {
  const variables = useProjectStore((s) => s.variables);
  const list = conditions ?? [];

  if (variables.length === 0) {
    return null;
  }

  const patch = (index: number, patchCondition: Partial<VariableCondition>) => {
    onChange(list.map((c, i) => (i === index ? { ...c, ...patchCondition } : c)));
  };

  return (
    <Field label="变量条件（全部满足才显示）">
      <div className="variable-effects-editor">
        {list.map((condition, index) => (
          <div key={index} className="variable-effect-row">
            <select
              value={condition.variableId}
              onChange={(e) => patch(index, { variableId: e.target.value })}
            >
              <option value="">— 变量 —</option>
              {variables.map((v) => (
                <option key={v.id} value={v.id} title={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <select
              value={condition.op}
              onChange={(e) => patch(index, { op: e.target.value as VariableCompareOp })}
            >
              {(Object.keys(VARIABLE_COMPARE_LABELS) as VariableCompareOp[]).map((op) => (
                <option key={op} value={op}>
                  {VARIABLE_COMPARE_LABELS[op]}
                </option>
              ))}
            </select>
            <input
              type="number"
              step={1}
              value={condition.value}
              onChange={(e) => patch(index, { value: parseFloat(e.target.value) || 0 })}
            />
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onChange(list.filter((_, i) => i !== index))}
            >
              删
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() =>
            onChange([
              ...list,
              { variableId: variables[0]?.id ?? '', op: 'gte', value: 0 },
            ])
          }
        >
          + 添加条件
        </button>
      </div>
    </Field>
  );
}
