import { useMemo } from 'react';
import type { VoteChartDatum } from '../../lib/liveAnalytics';
import type { LiveChartPreset } from '../../types/project';

interface VoteChartViewProps {
  title: string;
  data: VoteChartDatum[];
  preset: LiveChartPreset;
  totalVotes: number;
}

const W = 360;
const LABEL_COL = 108;
const CHART_RIGHT = 36;

function truncateLabel(label: string, maxLen: number): string {
  return label.length > maxLen ? `${label.slice(0, maxLen)}…` : label;
}

export default function VoteChartView({ title, data, preset, totalVotes }: VoteChartViewProps) {
  const max = useMemo(() => Math.max(1, ...data.map((d) => d.value)), [data]);

  if (!data.length) {
    return (
      <div className="vote-chart-block">
        <h4 className="vote-chart-title">{title}</h4>
        <p className="live-analytics-empty">未配置选项</p>
      </div>
    );
  }

  if (preset === 'donut') {
    const H = 220;
    const cx = W / 2;
    const cy = H / 2 - 8;
    const r = 78;
    const ri = 46;
    let acc = 0;
    const slices = data.map((d) => {
      const portion = totalVotes > 0 ? d.value / totalVotes : 1 / data.length;
      const start = acc;
      acc += portion;
      const a0 = start * Math.PI * 2 - Math.PI / 2;
      const a1 = acc * Math.PI * 2 - Math.PI / 2;
      const large = portion > 0.5 ? 1 : 0;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const xi0 = cx + ri * Math.cos(a1);
      const yi0 = cy + ri * Math.sin(a1);
      const xi1 = cx + ri * Math.cos(a0);
      const yi1 = cy + ri * Math.sin(a0);
      const path = `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} L ${xi0} ${yi0} A ${ri} ${ri} 0 ${large} 0 ${xi1} ${yi1} Z`;
      return { ...d, path, pct: Math.round(portion * 1000) / 10 };
    });

    return (
      <div className="vote-chart-block">
        <h4 className="vote-chart-title">{title}</h4>
        <p className="vote-chart-meta">共 {totalVotes} 票</p>
        <div className="vote-chart-donut-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} className="vote-chart-svg" role="img" aria-label={title}>
            {slices.map((s) => (
              <path key={s.label} d={s.path} fill={s.color} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
            ))}
            <text x={cx} y={cy - 4} textAnchor="middle" className="vote-chart-donut-center">
              {totalVotes}
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" className="vote-chart-donut-sub">
              总票
            </text>
          </svg>
        </div>
        <ul className="vote-chart-legend">
          {slices.map((d) => (
            <li key={d.label} title={d.label}>
              <span className="vote-chart-swatch" style={{ background: d.color }} />
              <span className="vote-chart-legend-label">{d.label}</span>
              <strong>
                {d.value}（{d.pct}%）
              </strong>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (preset === 'barVertical') {
    const H = 200;
    const chartH = H - 36;
    const gap = 10;
    const barW = Math.max(28, Math.floor((W - 32 - gap * (data.length - 1)) / data.length));
    return (
      <div className="vote-chart-block">
        <h4 className="vote-chart-title">{title}</h4>
        <p className="vote-chart-meta">共 {totalVotes} 票</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="vote-chart-svg" role="img" aria-label={title}>
          {data.map((d, i) => {
            const h = Math.max(2, (d.value / max) * chartH);
            const x = 16 + i * (barW + gap);
            const y = H - 28 - h;
            return (
              <g key={d.label}>
                <rect x={x} y={y} width={barW} height={h} fill={d.color} rx={5} />
                <text x={x + barW / 2} y={H - 10} textAnchor="middle" className="vote-chart-axis-label">
                  <title>{d.label}</title>
                  {truncateLabel(d.label, 5)}
                </text>
                <text x={x + barW / 2} y={y - 5} textAnchor="middle" className="vote-chart-value-label">
                  {d.value}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const rowH = 32;
  const chartW = W - LABEL_COL - CHART_RIGHT;
  const height = data.length * rowH + 12;
  return (
    <div className="vote-chart-block">
      <h4 className="vote-chart-title">{title}</h4>
      <p className="vote-chart-meta">共 {totalVotes} 票</p>
      <svg viewBox={`0 0 ${W} ${height}`} className="vote-chart-svg" role="img" aria-label={title}>
        {data.map((d, i) => {
          const w = Math.max(d.value > 0 ? 4 : 0, (d.value / max) * chartW);
          const y = i * rowH + 6;
          return (
            <g key={d.label}>
              <text x={0} y={y + 17} className="vote-chart-bar-label">
                <title>{d.label}</title>
                {truncateLabel(d.label, 8)}
              </text>
              <rect
                x={LABEL_COL}
                y={y}
                width={w}
                height={rowH - 10}
                fill={d.color}
                rx={5}
                opacity={d.value > 0 ? 1 : 0.25}
              />
              <text x={LABEL_COL + w + 8} y={y + 17} className="vote-chart-value-label">
                {d.value}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
