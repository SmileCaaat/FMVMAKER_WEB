import { useState } from 'react';
import type { Node } from '@xyflow/react';
import {
  LIVE_ANALYTICS_THEME_OPTIONS,
  LIVE_CHART_PRESET_OPTIONS,
  WORD_CLOUD_LAYOUT_OPTIONS,
} from '../../lib/liveAnalytics';
import { isFlowContextType } from '../../lib/contextNodeTypes';
import { useProjectStore } from '../../store/useProjectStore';
import type {
  LiveAnalyticsNodeData,
  LiveAnalyticsThemePreset,
  LiveChartPreset,
  LiveVoteStatBlockConfig,
  WordCloudLayoutPreset,
} from '../../types/project';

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

export default function LiveAnalyticsForm({
  node,
  update,
}: {
  node: Node;
  update: (data: Record<string, unknown>) => void;
}) {
  const nodes = useProjectStore((s) => s.nodes);
  const data = node.data as LiveAnalyticsNodeData;
  const theme = data.themePreset ?? 'chinaRed';
  const layout = data.wordCloudLayout ?? 'horizontalRows';
  const blocks = data.voteStatBlocks ?? [];

  const contextCandidates = nodes.filter((n) => isFlowContextType(n.type as string));

  const toggleBlock = (contextNodeId: string) => {
    const exists = blocks.find((b) => b.contextNodeId === contextNodeId);
    if (exists) {
      update({
        voteStatBlocks: blocks.filter((b) => b.contextNodeId !== contextNodeId),
      });
      return;
    }
    const next: LiveVoteStatBlockConfig = {
      contextNodeId,
      chartPreset: 'barHorizontal',
    };
    update({ voteStatBlocks: [...blocks, next] });
  };

  const setBlockChart = (contextNodeId: string, chartPreset: LiveChartPreset) => {
    update({
      voteStatBlocks: blocks.map((b) =>
        b.contextNodeId === contextNodeId ? { ...b, chartPreset } : b,
      ),
    });
  };

  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const reorderBlocks = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    update({ voteStatBlocks: next });
  };

  const selectedIds = new Set(blocks.map((b) => b.contextNodeId));
  const unselectedCandidates = contextCandidates.filter((ctx) => !selectedIds.has(ctx.id));

  const resolveContextTitle = (contextNodeId: string) => {
    const ctx = contextCandidates.find((n) => n.id === contextNodeId);
    if (!ctx) return contextNodeId;
    return (ctx.data as { title?: string }).title?.trim() || contextNodeId;
  };

  return (
    <>
      <Field label="节点标题">
        <input
          value={data.title ?? ''}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="现场统计"
        />
      </Field>

      <fieldset className="live-config-fieldset">
        <legend>页面主题</legend>
        <div className="live-config-segmented live-config-segmented--wrap">
          {LIVE_ANALYTICS_THEME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`btn btn-sm${theme === opt.id ? ' btn-primary' : ''}`}
              onClick={() => update({ themePreset: opt.id as LiveAnalyticsThemePreset })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="live-config-fieldset">
        <legend>词云排版</legend>
        <div className="live-config-segmented live-config-segmented--wrap">
          {WORD_CLOUD_LAYOUT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`btn btn-sm${layout === opt.id ? ' btn-primary' : ''}`}
              onClick={() => update({ wordCloudLayout: opt.id as WordCloudLayoutPreset })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="live-config-fieldset">
        <legend>投票统计块</legend>
        <p className="hint">
          勾选要展示的 Context 节点；图表标题使用该节点的「标题」字段。已添加项可拖动调整展示顺序。
        </p>
        {contextCandidates.length === 0 && (
          <p className="hint">画布中暂无 VideoContext / ImageContext 节点</p>
        )}
        {blocks.length > 0 && (
          <>
            <p className="hint live-analytics-order-hint">展示顺序（拖动 ⋮⋮ 调整）</p>
            <ul className="live-analytics-block-order">
              {blocks.map((block, index) => {
                const ctx = contextCandidates.find((n) => n.id === block.contextNodeId);
                const ctxTitle = resolveContextTitle(block.contextNodeId);
                return (
                  <li
                    key={block.contextNodeId}
                    className={`live-analytics-block-order-item${
                      dragFromIndex === index ? ' is-dragging' : ''
                    }${dragOverIndex === index ? ' is-drag-over' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragFromIndex !== null && dragFromIndex !== index) {
                        setDragOverIndex(index);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverIndex === index) setDragOverIndex(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from =
                        dragFromIndex ??
                        Number.parseInt(e.dataTransfer.getData('text/plain'), 10);
                      if (!Number.isNaN(from)) reorderBlocks(from, index);
                      setDragFromIndex(null);
                      setDragOverIndex(null);
                    }}
                  >
                    <span
                      className="live-analytics-drag-handle"
                      draggable
                      title="拖动调整顺序"
                      aria-label="拖动调整顺序"
                      onDragStart={(e) => {
                        setDragFromIndex(index);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(index));
                      }}
                      onDragEnd={() => {
                        setDragFromIndex(null);
                        setDragOverIndex(null);
                      }}
                    >
                      ⋮⋮
                    </span>
                    <span className="live-analytics-block-order-title">
                      {ctxTitle}
                      {ctx && <span className="node-type-tag">{ctx.type}</span>}
                    </span>
                    <select
                      value={block.chartPreset}
                      onChange={(e) =>
                        setBlockChart(block.contextNodeId, e.target.value as LiveChartPreset)
                      }
                    >
                      {LIVE_CHART_PRESET_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm live-analytics-block-remove"
                      title="移除此统计项"
                      onClick={() => toggleBlock(block.contextNodeId)}
                    >
                      移除
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {unselectedCandidates.length > 0 && (
          <>
            <p className="hint">添加统计项</p>
            <ul className="live-analytics-block-picker">
              {unselectedCandidates.map((ctx) => {
                const ctxTitle = (ctx.data as { title?: string }).title?.trim() || ctx.id;
                return (
                  <li key={ctx.id} className="live-analytics-block-picker-item">
                    <label className="live-config-check">
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={() => toggleBlock(ctx.id)}
                      />
                      {ctxTitle}
                      <span className="node-type-tag">{ctx.type}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </fieldset>

      <Field label="离开方式">
        <select
          value={data.advanceMode ?? 'click'}
          onChange={(e) => update({ advanceMode: e.target.value })}
        >
          <option value="click">点击继续</option>
          <option value="auto">自动继续</option>
        </select>
      </Field>
      {(data.advanceMode ?? 'click') === 'auto' && (
        <Field label="自动停留（秒）">
          <input
            type="number"
            min={2}
            max={120}
            value={data.autoAdvanceSeconds ?? 12}
            onChange={(e) => update({ autoAdvanceSeconds: Number(e.target.value) })}
          />
        </Field>
      )}
    </>
  );
}
