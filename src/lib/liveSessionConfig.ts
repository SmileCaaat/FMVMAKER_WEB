import { normalizeLiveRoomId, type LiveRoomMode } from './liveSessionTypes';

export type DanmakuSpeedPreset = 'slowest' | 'slow' | 'medium' | 'fast';
export type DanmakuDensityPreset = 'low' | 'medium' | 'high';
export type DanmakuFontSizePreset = 'medium' | 'large' | 'xlarge' | 'xxlarge';
export type DanmakuFontWeightPreset = 'normal' | 'bold';
export type { LiveRoomMode };

/** 观众端一键弹幕（课堂常用语），可在现场配置中修改 */
export const DEFAULT_DANMAKU_QUICK_PHRASES: readonly string[] = [
  '老师，可以补充历史背景吗？',
  '麻烦讲讲当时的时代环境～',
  '能否补充相关史实案例？',
  '想了解事件的历史意义',
  '老师，麻烦梳理慢一些',
  '感念先辈艰苦奋斗',
  '铭记历史不负韶华',
  '学史明理受益匪浅',
];

export interface LiveSessionSettings {
  /** 仅运行本机点选课堂，打包时不写入云配置。 */
  localBoardOnly?: boolean;
  /** Publish linked, multi-column course questions in the same CloudBase room as comments. */
  cloudBoard?: boolean;
  /** 弹幕飘过画面的时长：最慢 / 慢 / 中 / 快 */
  danmakuSpeed?: DanmakuSpeedPreset;
  /** 按观众区分颜色；关闭则统一白色 */
  danmakuColored?: boolean;
  /** 是否在主持画面显示弹幕 */
  showDanmaku?: boolean;
  /** 选项按钮上显示实时票数角标 */
  showVoteBadges?: boolean;
  /** 右侧面板显示分项票数 */
  showVoteTallyInPanel?: boolean;
  /** 同屏弹幕条数 */
  danmakuDensity?: DanmakuDensityPreset;
  /** 飘屏弹幕字号：中 / 大 / 特大 / 超大 */
  danmakuFontSize?: DanmakuFontSizePreset;
  /** 飘屏弹幕字重：标准 / 粗体 */
  danmakuFontWeight?: DanmakuFontWeightPreset;
  /** 观众页弹幕快捷语（每条最多 50 字，最多 12 条） */
  danmakuQuickPhrases?: string[];
  /** 每次开课新建房间，或复用固定房间编号 */
  liveRoomMode?: LiveRoomMode;
  /** 固定房间编号（liveRoomMode 为 fixed 时使用） */
  fixedLiveRoomId?: string;
}

export const DEFAULT_LIVE_SESSION_SETTINGS: Required<LiveSessionSettings> = {
  localBoardOnly: false,
  cloudBoard: false,
  danmakuSpeed: 'medium',
  danmakuColored: true,
  showDanmaku: true,
  showVoteBadges: true,
  showVoteTallyInPanel: true,
  danmakuDensity: 'medium',
  danmakuFontSize: 'medium',
  danmakuFontWeight: 'normal',
  danmakuQuickPhrases: [...DEFAULT_DANMAKU_QUICK_PHRASES],
  liveRoomMode: 'random',
  fixedLiveRoomId: '',
};

export type RequiredLiveSessionSettings = Required<LiveSessionSettings>;

const MAX_QUICK_PHRASES = 12;
const MAX_PHRASE_LEN = 50;

/** 规范化快捷弹幕列表（去空、截长、限条数） */
export function normalizeDanmakuQuickPhrases(phrases: string[] | undefined | null): string[] {
  if (!phrases?.length) return [...DEFAULT_DANMAKU_QUICK_PHRASES];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of phrases) {
    const text = raw.trim().slice(0, MAX_PHRASE_LEN);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= MAX_QUICK_PHRASES) break;
  }
  return out.length > 0 ? out : [...DEFAULT_DANMAKU_QUICK_PHRASES];
}

export function mergeLiveSessionSettings(
  patch?: LiveSessionSettings | null,
): RequiredLiveSessionSettings {
  const merged = { ...DEFAULT_LIVE_SESSION_SETTINGS, ...patch };
  return {
    ...merged,
    danmakuQuickPhrases: normalizeDanmakuQuickPhrases(
      patch?.danmakuQuickPhrases ?? merged.danmakuQuickPhrases,
    ),
    liveRoomMode:
      patch?.liveRoomMode === 'fixed' || patch?.liveRoomMode === 'random'
        ? patch.liveRoomMode
        : merged.liveRoomMode ?? DEFAULT_LIVE_SESSION_SETTINGS.liveRoomMode,
    fixedLiveRoomId:
      patch?.fixedLiveRoomId !== undefined
        ? normalizeLiveRoomId(patch.fixedLiveRoomId) ?? ''
        : normalizeLiveRoomId(merged.fixedLiveRoomId ?? '') ?? '',
  };
}

export function danmakuAnimationSeconds(speed: DanmakuSpeedPreset): number {
  switch (speed) {
    case 'slowest':
      return 18;
    case 'slow':
      return 12;
    case 'fast':
      return 5;
    default:
      return 8;
  }
}

export function danmakuMaxVisible(density: DanmakuDensityPreset): number {
  switch (density) {
    case 'low':
      return 10;
    case 'high':
      return 24;
    default:
      return 18;
  }
}

export function danmakuFontSizeCss(size: DanmakuFontSizePreset): string {
  switch (size) {
    case 'large':
      return 'clamp(18px, 2.8vw, 26px)';
    case 'xlarge':
      return 'clamp(22px, 3.4vw, 32px)';
    case 'xxlarge':
      return 'clamp(28px, 4.5vw, 42px)';
    default:
      return 'clamp(14px, 2.2vw, 20px)';
  }
}

export function danmakuFontWeightCss(weight: DanmakuFontWeightPreset): number {
  return weight === 'bold' ? 700 : 400;
}

/** 观众端前 N 次弹幕不限频（进入房间后累计） */
export const AUDIENCE_DANMAKU_FREE_SENDS = 2;

/** 观众端高频发送时的最小间隔（毫秒） */
export const AUDIENCE_DANMAKU_MIN_INTERVAL_MS = 5000;

/** 若处于冷却中，返回带倒计时的提示文案；否则返回 null */
export function audienceDanmakuCooldownHint(
  sendCount: number,
  lastSentAt: number | null,
  now = Date.now(),
): string | null {
  if (sendCount < AUDIENCE_DANMAKU_FREE_SENDS) return null;
  if (lastSentAt == null) return null;
  const remaining = AUDIENCE_DANMAKU_MIN_INTERVAL_MS - (now - lastSentAt);
  if (remaining <= 0) return null;
  const sec = Math.ceil(remaining / 1000);
  return `发送太频繁，请 ${sec} 秒后再发`;
}

export function audienceDanmakuSendAllowed(
  sendCount: number,
  lastSentAt: number | null,
  now = Date.now(),
): boolean {
  return audienceDanmakuCooldownHint(sendCount, lastSentAt, now) === null;
}
