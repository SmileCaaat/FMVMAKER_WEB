import { useMemo } from 'react';
import {
  buildVoteChartData,
  normalizeAnalyticsTheme,
  normalizeWordCloudLayout,
  resolveVoteRoundForNode,
  tokenizeDanmakuForWordCloud,
  type LiveSessionMetrics,
  type LiveVoteRoundSnapshot,
} from '../../lib/liveAnalytics';
import type { LiveDanmakuDoc } from '../../lib/liveSessionTypes';
import type { FmvProject, LiveAnalyticsNodeData } from '../../types/project';
import LiveSessionMetricsBar from './LiveSessionMetricsBar';
import VoteChartView from './VoteChartView';
import WordCloudView from './WordCloudView';
import ClassroomReview from '../lesson/ClassroomReview';

interface LiveAnalyticsStageProps {
  manual?: boolean;
  project: FmvProject;
  nodeData: LiveAnalyticsNodeData;
  danmaku: LiveDanmakuDoc[];
  voteRounds: LiveVoteRoundSnapshot[];
  sessionMetrics: LiveSessionMetrics;
  liveActive: boolean;
  onContinue?: () => void;
}

export default function LiveAnalyticsStage({
  manual,
  project,
  nodeData,
  danmaku,
  voteRounds,
  sessionMetrics,
  liveActive,
  onContinue,
}: LiveAnalyticsStageProps) {
  const theme = normalizeAnalyticsTheme(nodeData.themePreset);
  const layout = normalizeWordCloudLayout(nodeData.wordCloudLayout);
  const blocks = nodeData.voteStatBlocks ?? [];

  const wordItems = useMemo(
    () => tokenizeDanmakuForWordCloud(danmaku.map((d) => d.text)),
    [danmaku],
  );

  const chartSections = useMemo(() => {
    return blocks.map((block) => {
      const ctx = project.nodes.find((n) => n.id === block.contextNodeId);
      const title =
        (ctx?.data as { title?: string }).title?.trim() ||
        ctx?.type ||
        block.contextNodeId;
      const round = resolveVoteRoundForNode(voteRounds, block.contextNodeId);
      const choices = round?.choices ?? [];
      const voteCounts = round?.voteCounts ?? {};
      const data = buildVoteChartData(choices, voteCounts);
      return {
        key: block.contextNodeId,
        title,
        data,
        preset: block.chartPreset,
        totalVotes: round?.totalVotes ?? 0,
        missing: !round,
      };
    });
  }, [blocks, project.nodes, voteRounds]);

  if (nodeData.classroomRecap) {
    return <ClassroomReview recap={nodeData.classroomRecap} sections={chartSections}
      words={wordItems} messages={danmaku.length} manual={manual}
      metrics={liveActive ? sessionMetrics : undefined} onContinue={onContinue} />;
  }

  return (
    <div className={`live-analytics-stage theme-${theme}`}>
      <div className="live-analytics-stage-inner">
        <header className="live-analytics-stage-header">
          <h2>{nodeData.title?.trim() || '现场统计'}</h2>
          {!liveActive && (
            <p className="live-analytics-warn">预览提示：请先在工具栏「开启现场」并完成互动后再查看数据</p>
          )}
        </header>

        <LiveSessionMetricsBar metrics={sessionMetrics} />

        <section className="live-analytics-panel live-analytics-panel--cloud">
          <h3>弹幕词云</h3>
          <p className="live-analytics-panel-hint">汇总本场全部观众弹幕</p>
          <WordCloudView items={wordItems} layout={layout} />
        </section>

        {chartSections.length > 0 ? (
          <section className="live-analytics-panel live-analytics-panel--charts">
            <h3>投票统计</h3>
            <div
              className={`live-analytics-charts${chartSections.length === 1 ? ' is-single' : ''}`}
            >
              {chartSections.map((sec) => (
                <div key={sec.key} className="live-analytics-chart-card">
                  {sec.missing && liveActive && (
                    <p className="live-analytics-chart-missing">该环节尚未投票或未到该题</p>
                  )}
                  <VoteChartView
                    title={sec.title}
                    data={sec.data}
                    preset={sec.preset}
                    totalVotes={sec.totalVotes}
                  />
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="live-analytics-panel live-analytics-panel--charts">
            <h3>投票统计</h3>
            <p className="live-analytics-empty">
              请在属性面板中添加要展示的 Context 节点统计块
            </p>
          </section>
        )}

        {onContinue && (
          <footer className="live-analytics-stage-footer">
            <button type="button" className="btn btn-primary live-analytics-continue" onClick={onContinue}>
              继续
            </button>
            <span className="live-analytics-continue-hint">或点击画面继续</span>
          </footer>
        )}
      </div>
    </div>
  );
}
