import type { BoardTask } from '../types/flowBoard';

export type LiveRoomStatus = 'idle' | 'voting' | 'closed';

export interface LiveChoiceOption {
  blockId: string;
  label: string;
}

export interface LiveRoomDoc {
  status: LiveRoomStatus;
  currentQuestionId: string;
  currentNodeId: string;
  choices: LiveChoiceOption[];
  /** New audience clients display all columns. Older clients see the current single choice. */
  board?: (BoardTask & {key:string})|null;
  voteDeadline: number;
  projectName?: string;
  /** 观众页弹幕快捷语（创建房间时由主持端写入） */
  danmakuQuickPhrases?: string[];
  createdAt: number;
}

export interface LiveVoteDoc {
  roomId: string;
  questionId: string;
  userId: string;
  choiceBlockId: string;
  choiceNote?: string;
  createdAt: number;
}

export interface LiveDanmakuDoc {
  /** Room creation time from the host, independent of the audience device clock. */
  sessionStart?: number;
  /** CloudBase 文档 ID，用于弹幕去重与稳定 key */
  _id?: string;
  roomId: string;
  userId: string;
  text: string;
  createdAt: number;
}

/** 统一 CloudBase 文档 ID（兼容 _id / id 字段） */
export function normalizeDanmakuDoc(raw: LiveDanmakuDoc & { id?: string }): LiveDanmakuDoc {
  const _id = raw._id ?? raw.id;
  return _id ? { ...raw, _id } : raw;
}

/** 无 _id 时的内容指纹（与 watch / get 两种来源对齐） */
export function danmakuAliasKey(doc: LiveDanmakuDoc): string {
  const normalized = normalizeDanmakuDoc(doc);
  return `${normalized.createdAt ?? 0}-${normalized.userId ?? ''}-${normalized.text ?? ''}`;
}

/** 弹幕唯一键（优先 _id，避免同毫秒重复触发重播） */
export function danmakuDocKey(doc: LiveDanmakuDoc): string {
  const normalized = normalizeDanmakuDoc(doc);
  if (normalized._id) return normalized._id;
  return danmakuAliasKey(normalized);
}

export function isDanmakuKnown(doc: LiveDanmakuDoc, known: Set<string>): boolean {
  const normalized = normalizeDanmakuDoc(doc);
  return known.has(danmakuDocKey(normalized)) || known.has(danmakuAliasKey(normalized));
}

export function registerDanmakuKnown(doc: LiveDanmakuDoc, known: Set<string>): void {
  const normalized = normalizeDanmakuDoc(doc);
  known.add(danmakuDocKey(normalized));
  known.add(danmakuAliasKey(normalized));
}

/** 观众进入房间签到（用于统计到场人数） */
export interface LivePresenceDoc {
  roomId: string;
  userId: string;
  joinedAt: number;
}

export function buildLiveQuestionId(nodeId: string): string {
  return `${nodeId}-${Date.now()}`;
}

export { buildAudienceJoinUrl, buildAudienceJoinUrlLocal, hasAudiencePublicUrl } from './audienceJoinUrl';

export function getOrCreateAudienceUserId(): string {
  const key = 'fmv_audience_user_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `aud-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function generateLiveRoomId(): string {
  return `fmv-${Math.random().toString(36).slice(2, 10)}`;
}

/** 课堂房间编号模式：每次随机新建，或复用固定编号 */
export type LiveRoomMode = 'random' | 'fixed';

/** 规范化并校验房间编号（自动补 fmv- 前缀，仅小写字母数字与连字符） */
export function normalizeLiveRoomId(raw: string): string | null {
  const compact = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (!compact) return null;
  const id = compact.startsWith('fmv-') ? compact : `fmv-${compact}`;
  if (id.length < 5 || id.length > 36) return null;
  if (!/^fmv-[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(id)) return null;
  return id;
}

/** 各选项得票数 */
export function countVotesByChoice(
  choices: LiveChoiceOption[],
  votes: LiveVoteDoc[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of choices) {
    counts.set(c.blockId, 0);
  }
  for (const v of votes) {
    counts.set(v.choiceBlockId, (counts.get(v.choiceBlockId) ?? 0) + 1);
  }
  return counts;
}
