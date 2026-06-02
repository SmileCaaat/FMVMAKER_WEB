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
        <p className="hint">勾选要展示的 Context 节点；图表标题使用该节点的「标题」字段。</p>
        {contextCandidates.length === 0 && (
          <p className="hint">画布中暂无 VideoContext / ImageContext 节点</p>
        )}
        <ul className="live-analytics-block-picker">
          {contextCandidates.map((ctx) => {
            const selected = blocks.find((b) => b.contextNodeId === ctx.id);
            const ctxTitle = (ctx.data as { title?: string }).title?.trim() || ctx.id;
            return (
              <li key={ctx.id} className="live-analytics-block-picker-item">
                <label className="live-config-check">
                  <input
                    type="checkbox"
                    checked={Boolean(selected)}
                    onChange={() => toggleBlock(ctx.id)}
                  />
                  {ctxTitle}
                  <span className="node-type-tag">{ctx.type}</span>
                </label>
                {selected && (
                  <select
                    value={selected.chartPreset}
                    onChange={(e) => setBlockChart(ctx.id, e.target.value as LiveChartPreset)}
                  >
                    {LIVE_CHART_PRESET_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            );
          })}
        </ul>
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
