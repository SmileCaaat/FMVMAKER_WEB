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
const TAU = Math.PI * 2;

function truncateLabel(label: string, maxLen: number): string {
  return label.length > maxLen ? `${label.slice(0, maxLen)}…` : label;
}

function polar(cx: number, cy: number, r: number, angle: number) {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

/** SVG 弧在扫过整圈时起终点重合会塌成细线，需拆成两个半弧 */
function annulusSectorPath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  a0: number,
  a1: number,
): string {
  let sweep = a1 - a0;
  while (sweep <= 0) sweep += TAU;
  if (sweep >= TAU - 1e-5) {
    const mid = a0 + Math.PI;
    const p0 = polar(cx, cy, rOuter, a0);
    const pm = polar(cx, cy, rOuter, mid);
    const pi0 = polar(cx, cy, rInner, a0);
    const pim = polar(cx, cy, rInner, mid);
    return [
      `M ${p0.x} ${p0.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${pm.x} ${pm.y}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${p0.x} ${p0.y}`,
      `L ${pi0.x} ${pi0.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${pim.x} ${pim.y}`,
      `A ${rInner} ${rInner} 0 1 0 ${pi0.x} ${pi0.y}`,
      'Z',
    ].join(' ');
  }
  const large = sweep > Math.PI ? 1 : 0;
  const p0 = polar(cx, cy, rOuter, a0);
  const p1 = polar(cx, cy, rOuter, a1);
  const pi1 = polar(cx, cy, rInner, a1);
  const pi0 = polar(cx, cy, rInner, a0);
  return `M ${p0.x} ${p0.y} A ${rOuter} ${rOuter} 0 ${large} 1 ${p1.x} ${p1.y} L ${pi1.x} ${pi1.y} A ${rInner} ${rInner} 0 ${large} 0 ${pi0.x} ${pi0.y} Z`;
}

function voteScaleBase(data: VoteChartDatum[], totalVotes: number): number {
  const sumValues = data.reduce((s, d) => s + d.value, 0);
  return Math.max(1, totalVotes, sumValues, ...data.map((d) => d.value));
}

export default function VoteChartView({ title, data, preset, totalVotes }: VoteChartViewProps) {
  const scaleBase = useMemo(() => voteScaleBase(data, totalVotes), [data, totalVotes]);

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
    const slices = data.map((d, i) => {
      const isLast = i === data.length - 1;
      const portion =
        totalVotes > 0
          ? d.value / totalVotes
          : data.length === 1
            ? 1
            : 1 / data.length;
      const start = acc;
      acc = isLast ? 1 : acc + portion;
      const a0 = start * TAU - Math.PI / 2;
      const a1 = acc * TAU - Math.PI / 2;
      const path =
        portion > 0 ? annulusSectorPath(cx, cy, r, ri, a0, a1) : '';
      const pct = totalVotes > 0 ? Math.round((d.value / totalVotes) * 1000) / 10 : 0;
      return { ...d, path, pct };
    });

    return (
      <div className="vote-chart-block">
        <h4 className="vote-chart-title">{title}</h4>
        <p className="vote-chart-meta">共 {totalVotes} 票</p>
        <div className="vote-chart-donut-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} className="vote-chart-svg" role="img" aria-label={title}>
            {slices
              .filter((s) => s.path)
              .map((s) => (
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
            const h = d.value > 0 ? Math.max(8, (d.value / scaleBase) * chartH) : 0;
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
          const w = d.value > 0 ? Math.max(8, (d.value / scaleBase) * chartW) : 0;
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
