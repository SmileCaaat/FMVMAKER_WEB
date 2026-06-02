import { useMemo } from 'react';
import type { WordCloudItem } from '../../lib/liveAnalytics';
import type { WordCloudLayoutPreset } from '../../types/project';

interface WordCloudViewProps {
  items: WordCloudItem[];
  layout: WordCloudLayoutPreset;
}

function fontSize(weight: number, max: number, min: number): number {
  if (max <= min) return 16;
  const t = (weight - min) / (max - min);
  return 13 + t * 14;
}

export default function WordCloudView({ items, layout }: WordCloudViewProps) {
  const styled = useMemo(() => {
    if (!items.length) return [];
    const max = items[0]?.weight ?? 1;
    const min = items[items.length - 1]?.weight ?? 1;
    return items.map((item, i) => ({
      ...item,
      fontSize: fontSize(item.weight, max, min),
      rank: i + 1,
    }));
  }, [items]);

  if (!styled.length) {
    return <p className="live-analytics-empty">暂无弹幕，等待观众发送…</p>;
  }

  const layoutClass =
    layout === 'denseGrid'
      ? 'word-cloud--grid'
      : layout === 'scatter'
        ? 'word-cloud--scatter'
        : 'word-cloud--rows';

  return (
    <>
      <p className="live-analytics-wordcloud-note">按完整弹幕句子统计频次（课堂场景不做中文分词）</p>
      <div className={`word-cloud ${layoutClass}`}>
        {styled.map((item) => (
          <span
            key={item.text}
            className="word-cloud-tag"
            style={{ fontSize: `${item.fontSize}px` }}
            title={`出现 ${item.weight} 次`}
          >
            {item.text}
            {item.weight > 1 && <small>{item.weight}</small>}
          </span>
        ))}
      </div>
    </>
  );
}
