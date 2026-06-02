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
  createdAt: number;
}

export interface LiveDanmakuDoc {
  roomId: string;
  userId: string;
  text: string;
  createdAt: number;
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
