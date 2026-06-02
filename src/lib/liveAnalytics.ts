import type { LiveChoiceOption, LiveDanmakuDoc, LiveVoteDoc } from './liveSessionTypes';
import type {
  LiveAnalyticsThemePreset,
  LiveChartPreset,
  LiveVoteStatBlockConfig,
  WordCloudLayoutPreset,
} from '../types/project';

export interface WordCloudItem {
  text: string;
  weight: number;
}

export interface VoteChartDatum {
  label: string;
  value: number;
  color: string;
}

export interface LiveVoteRoundSnapshot {
  nodeId: string;
  nodeTitle: string;
  questionId: string;
  choices: LiveChoiceOption[];
  voteCounts: Record<string, number>;
  totalVotes: number;
}

export interface LiveSessionMetrics {
  totalAttendance: number;
  voteParticipants: number;
  danmakuCount: number;
  danmakuParticipants: number;
  voteParticipationRate: number;
  danmakuParticipationRate: number;
}

const CHART_COLORS = [
  '#de2910',
  '#ff5252',
  '#ff9800',
  '#ffc107',
  '#e53935',
  '#f44336',
  '#ff7043',
  '#ffab40',
];

/** 不做中文分词：按「完整弹幕句子」统计重复次数（课堂场景更准确） */
export function tokenizeDanmakuForWordCloud(texts: string[]): WordCloudItem[] {
  const freq = new Map<string, number>();
  for (const raw of texts) {
    const text = raw.trim().slice(0, 50);
    if (text.length < 2) continue;
    freq.set(text, (freq.get(text) ?? 0) + 1);
  }
  return [...freq.entries()]
    .map(([text, weight]) => ({ text, weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 32);
}

export function normalizeWordCloudLayout(
  layout: WordCloudLayoutPreset | 'centerFocus' | undefined,
): WordCloudLayoutPreset {
  if (!layout || layout === 'centerFocus') return 'horizontalRows';
  return layout;
}

export function computeLiveSessionMetrics(
  presenceUserIds: string[],
  votes: LiveVoteDoc[],
  danmaku: LiveDanmakuDoc[],
): LiveSessionMetrics {
  const attendance = new Set(presenceUserIds.filter(Boolean));
  const voteUsers = new Set(votes.map((v) => v.userId).filter(Boolean));
  const danmakuUsers = new Set(danmaku.map((d) => d.userId).filter(Boolean));

  if (attendance.size === 0) {
    voteUsers.forEach((u) => attendance.add(u));
    danmakuUsers.forEach((u) => attendance.add(u));
  }

  const totalAttendance = attendance.size;
  const voteParticipants = voteUsers.size;
  const danmakuParticipants = danmakuUsers.size;
  const danmakuCount = danmaku.length;

  return {
    totalAttendance,
    voteParticipants,
    danmakuCount,
    danmakuParticipants,
    voteParticipationRate: totalAttendance > 0 ? voteParticipants / totalAttendance : 0,
    danmakuParticipationRate: totalAttendance > 0 ? danmakuParticipants / totalAttendance : 0,
  };
}

export function formatParticipationRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '0%';
  return `${Math.round(rate * 1000) / 10}%`;
}

export const WORD_CLOUD_LAYOUT_OPTIONS: { id: WordCloudLayoutPreset; label: string }[] = [
  { id: 'horizontalRows', label: '横向标签' },
  { id: 'scatter', label: '自由换行' },
  { id: 'denseGrid', label: '紧凑网格' },
];

export const LIVE_CHART_PRESET_OPTIONS: { id: LiveChartPreset; label: string }[] = [
  { id: 'barHorizontal', label: '横向柱状图' },
  { id: 'donut', label: '环形饼图' },
  { id: 'barVertical', label: '竖向条形图' },
];

export const LIVE_ANALYTICS_THEME_OPTIONS: { id: LiveAnalyticsThemePreset; label: string }[] = [
  { id: 'chinaRed', label: '中国红·浅底' },
  { id: 'darkInk', label: '墨夜课堂' },
  { id: 'lightPaper', label: '浅色宣纸' },
  { id: 'twilight', label: '暮色紫韵' },
];

export function normalizeAnalyticsTheme(
  theme: LiveAnalyticsThemePreset | undefined,
): LiveAnalyticsThemePreset {
  return theme ?? 'chinaRed';
}

export function buildVoteChartData(
  choices: LiveChoiceOption[],
  voteCounts: Record<string, number>,
): VoteChartDatum[] {
  return choices.map((c, i) => ({
    label: c.label,
    value: voteCounts[c.blockId] ?? 0,
    color: CHART_COLORS[i % CHART_COLORS.length] ?? '#de2910',
  }));
}

export function resolveVoteRoundForNode(
  rounds: LiveVoteRoundSnapshot[],
  nodeId: string,
): LiveVoteRoundSnapshot | null {
  for (let i = rounds.length - 1; i >= 0; i--) {
    if (rounds[i]?.nodeId === nodeId) return rounds[i] ?? null;
  }
  return null;
}

export function getChartColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length] ?? '#de2910';
}

export function defaultChartPresetForBlock(
  block: LiveVoteStatBlockConfig | undefined,
): LiveChartPreset {
  return block?.chartPreset ?? 'barHorizontal';
}
