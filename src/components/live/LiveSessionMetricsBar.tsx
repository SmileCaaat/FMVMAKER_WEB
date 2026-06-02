import { formatParticipationRate, type LiveSessionMetrics } from '../../lib/liveAnalytics';

interface LiveSessionMetricsBarProps {
  metrics: LiveSessionMetrics;
}

export default function LiveSessionMetricsBar({ metrics }: LiveSessionMetricsBarProps) {
  const items = [
    { label: '到场总人数', value: String(metrics.totalAttendance) },
    { label: '投票参与人数', value: String(metrics.voteParticipants) },
    { label: '弹幕量', value: String(metrics.danmakuCount) },
    { label: '投票参与率', value: formatParticipationRate(metrics.voteParticipationRate) },
    { label: '弹幕参与率', value: formatParticipationRate(metrics.danmakuParticipationRate) },
  ];

  return (
    <section className="live-analytics-metrics" aria-label="现场数据概览">
      {items.map((item) => (
        <div key={item.label} className="live-analytics-metric-card">
          <span className="live-analytics-metric-value">{item.value}</span>
          <span className="live-analytics-metric-label">{item.label}</span>
        </div>
      ))}
    </section>
  );
}
