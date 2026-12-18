import { useCallback, useState } from 'react';
import type { FmvProjectNode } from '../types/project';
import type { LiveVoteRoundSnapshot } from '../lib/liveAnalytics';
import type { LiveDanmakuDoc } from '../lib/liveSessionTypes';

/** Counts collected by a show of hands have no user identities. Never turn
 * them into individual votes, cloud writes or attendance numbers. */
export function useClassroomRecords() {
  const [enabled, setEnabled] = useState(false);
  const [messages, setMessages] = useState<LiveDanmakuDoc[]>([]);
  const [rounds, setRounds] = useState<LiveVoteRoundSnapshot[]>([]);
  const [page, setPage] = useState<string | null>(null);
  const current = rounds.find(r => r.nodeId === page);
  const start = () => setEnabled(true);
  const endSession = async () => {
    if ((messages.length || rounds.length) && !window.confirm('结束离线互动会清空本次记录，确定结束吗？')) return;
    setMessages([]);
    setRounds([]);
    setPage(null);
    setEnabled(false);
  };

  const recordResponse = (value: string) => {
    const text = value.trim().slice(0, 50);
    if (!text) return;
    const now = Date.now();
    setMessages(prev => [...prev, {
      _id: 'local-' + prev.length, createdAt: now, text, userId: '', roomId: '',
    }]);
  };
  const setTally = (blockId: string, count: number) => {
    setRounds(prev => prev.map(round => {
      if (round.nodeId !== page || !round.choices.some(choice => choice.blockId === blockId)) return round;
      const voteCounts = { ...round.voteCounts, [blockId]: Math.min(99999, Math.max(0, Math.trunc(count) || 0)) };
      return { ...round, voteCounts, totalVotes: Object.values(voteCounts).reduce((a,b) => a+b, 0) };
    }));
  };
  const beginAudienceVote = useCallback(async (nodeId: string, nodeTitle: string, blocks: FmvProjectNode[]) => {
    if (!blocks.length) return false;
    const choices = blocks.map(b => {
      const d = b.data as { label?: string; decisionText?: string };
      return { blockId: b.id, label: d.decisionText || d.label || '选项' };
    });
    setRounds(prev => prev.some(r => r.nodeId === nodeId) ? prev : [...prev, {
      nodeId, nodeTitle, questionId: nodeId, choices, voteCounts: {}, totalVotes: 0,
    }]);
    setPage(nodeId);
    return true;
  }, []);
  const finishAudienceVote = useCallback(async () => setPage(null), []);

  return {
    controls: { enabled, start, recordResponse, setTally, messageCount: messages.length },
    session: enabled ? {
      active: true, endSession, beginAudienceVote, finishAudienceVote, questionId: page,
      currentChoices: current?.choices ?? [], voteRounds: rounds, votingOpen: !!current,
      voteCount: current?.totalVotes ?? 0, voteCountsByChoice: new Map(Object.entries(current?.voteCounts ?? {})),
      danmaku: messages, danmakuFeed: messages,
    } : null,
  };
}

export type ClassroomRecords = ReturnType<typeof useClassroomRecords>['controls'];
