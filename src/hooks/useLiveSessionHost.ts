import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useClassroomRecords } from './useClassroomRecords';
import { computeLiveSessionMetrics, type LiveVoteRoundSnapshot } from '../lib/liveAnalytics';
import {
  clearLiveQuestion,
  closeLiveRoom,
  createLiveRoom,
  openLiveRoom,
  isLiveSessionCloudbaseReady,
  publishLiveQuestion,
  watchLiveDanmaku,
  watchLiveSessionAnalytics,
  watchLiveVotes,
} from '../lib/liveSessionCloudbase';
import { buildAudienceJoinUrl, buildAudienceJoinUrlLocal } from '../lib/audienceJoinUrl';
import {
  buildLiveQuestionId,
  countVotesByChoice,
  isDanmakuKnown,
  registerDanmakuKnown,
  type LiveChoiceOption,
  type LiveDanmakuDoc,
  type LiveVoteDoc,
} from '../lib/liveSessionTypes';
import { explainCloudbaseNetworkError } from '../lib/cloudbaseErrors';
import type { FmvProjectNode } from '../types/project';

function snapshotRound(
  nodeId: string,
  nodeTitle: string,
  questionId: string,
  choices: LiveChoiceOption[],
  votes: LiveVoteDoc[],
): LiveVoteRoundSnapshot {
  const counts = countVotesByChoice(choices, votes);
  const voteCounts: Record<string, number> = {};
  counts.forEach((v, k) => {
    voteCounts[k] = v;
  });
  return {
    nodeId,
    nodeTitle,
    questionId,
    choices,
    voteCounts,
    totalVotes: votes.length,
  };
}

export interface LiveSessionHostOptions {
  cloudBoard?:boolean;
  danmakuQuickPhrases: string[];
  liveRoomMode?: 'random' | 'fixed';
  fixedLiveRoomId?: string;
}

export function useLiveSessionHost(projectName: string, options: LiveSessionHostOptions) {
  const manual = useClassroomRecords();
  const danmakuQuickPhrases = options.danmakuQuickPhrases;
  const liveRoomMode = options.liveRoomMode ?? 'random';
  const fixedLiveRoomId = options.fixedLiveRoomId ?? '';
  const [active, setActive] = useState(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [sessionStart,setSessionStart]=useState(0);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [localJoinUrl, setLocalJoinUrl] = useState<string | null>(null);
  const [votes, setVotes] = useState<LiveVoteDoc[]>([]);
  const [danmaku, setDanmaku] = useState<LiveDanmakuDoc[]>([]);
  const [danmakuFeed, setDanmakuFeed] = useState<LiveDanmakuDoc[]>([]);
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [currentChoices, setCurrentChoices] = useState<LiveChoiceOption[]>([]);
  const [voteRounds, setVoteRounds] = useState<LiveVoteRoundSnapshot[]>([]);
  const [presenceUserIds, setPresenceUserIds] = useState<string[]>([]);
  const [allVotes, setAllVotes] = useState<LiveVoteDoc[]>([]);
  const [error, setError] = useState<string | null>(null);

  const activeRoundRef = useRef<{
    nodeId: string;
    nodeTitle: string;
    questionId: string;
    choices: LiveChoiceOption[];
  } | null>(null);

  const finalizeActiveRound = useCallback((latestVotes: LiveVoteDoc[]) => {
    const round = activeRoundRef.current;
    if (!round) return;
    const snap = snapshotRound(
      round.nodeId,
      round.nodeTitle,
      round.questionId,
      round.choices,
      latestVotes,
    );
    setVoteRounds((prev) => {
      const without = prev.filter((r) => r.questionId !== round.questionId);
      return [...without, snap];
    });
    activeRoundRef.current = null;
  }, []);

  const startSession = useCallback(async () => {
    if (!isLiveSessionCloudbaseReady()) {
      setError('未配置 CloudBase：编辑器请填写 .env.local；独立包请用编辑器重新打包');
      return;
    }
    try {
      setError(null);
      const started=Date.now();
      const id =
        liveRoomMode === 'fixed' && fixedLiveRoomId
          ? await openLiveRoom(fixedLiveRoomId, projectName, danmakuQuickPhrases, started)
          : await createLiveRoom(projectName, danmakuQuickPhrases, started);
      setSessionStart(started);
      setRoomId(id);
      setJoinUrl(buildAudienceJoinUrl(id));
      setLocalJoinUrl(buildAudienceJoinUrlLocal(id));
      setActive(true);
      setDanmaku([]);
      setDanmakuFeed([]);
      setVoteRounds([]);
      setPresenceUserIds([]);
      setAllVotes([]);
      activeRoundRef.current = null;
      return {id,started,joinUrl:buildAudienceJoinUrl(id)};
    } catch (e) {
      setError(explainCloudbaseNetworkError(e, '开启现场'));
    }
  }, [projectName, danmakuQuickPhrases, liveRoomMode, fixedLiveRoomId]);

  const endSession = useCallback(async () => {
    if (roomId) {
      try {
        await closeLiveRoom(roomId);
      } catch {
        /* ignore */
      }
    }
    setActive(false);
    setRoomId(null);
    setJoinUrl(null);
    setLocalJoinUrl(null);
    setVotes([]);
    setDanmaku([]);
    setDanmakuFeed([]);
    setQuestionId(null);
    setCurrentChoices([]);
    setVoteRounds([]);
    setPresenceUserIds([]);
    setAllVotes([]);
    activeRoundRef.current = null;
  }, [roomId]);

  useEffect(() => {
    if (!active || !roomId) return;
    const sub = watchLiveDanmaku(roomId, ({ all, appended }) => {
      setDanmaku(all);
      if (appended.length > 0) {
        setDanmakuFeed((prev) => {
          const seen = new Set<string>();
          for (const doc of prev) registerDanmakuKnown(doc, seen);
          const unique = appended.filter((doc) => !isDanmakuKnown(doc, seen));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }
    },sessionStart);
    return () => sub.close();
  }, [active, roomId, sessionStart]);

  useEffect(() => {
    if (!active || !roomId) return;
    const sub = watchLiveSessionAnalytics(roomId, ({ presenceUserIds: ids, allVotes: votes }) => {
      setPresenceUserIds(ids);
      setAllVotes(votes);
    },options.cloudBoard);
    return () => sub.close();
  }, [active, roomId,options.cloudBoard]);

  useEffect(() => {
    if (!active || !roomId || !questionId) {
      setVotes([]);
      return;
    }
    const sub = watchLiveVotes(roomId, questionId, setVotes);
    return () => sub.close();
  }, [active, roomId, questionId]);

  useEffect(() => {
    const round = activeRoundRef.current;
    if (!round || round.questionId !== questionId) return;
    const snap = snapshotRound(round.nodeId, round.nodeTitle, round.questionId, round.choices, votes);
    setVoteRounds((prev) => {
      const without = prev.filter((r) => r.questionId !== round.questionId);
      return [...without, snap];
    });
  }, [votes, questionId]);

  const beginAudienceVote = useCallback(
    async (nodeId: string, nodeTitle: string, blocks: FmvProjectNode[]): Promise<boolean> => {
      if (!active || !roomId) return false;
      const choices: LiveChoiceOption[] = blocks.map((b) => ({
        blockId: b.id,
        label:
          (b.data as { decisionText?: string; label?: string }).decisionText ??
          (b.data as { label?: string }).label ??
          '选项',
      }));
      if (!choices.length) return false;

      if (activeRoundRef.current && questionId) {
        finalizeActiveRound(votes);
      }

      const qid = buildLiveQuestionId(nodeId);
      try {
        setError(null);
        await publishLiveQuestion(roomId, {
          questionId: qid,
          nodeId,
          choices,
        });
        setQuestionId(qid);
        setCurrentChoices(choices);
        setVotes([]);
        activeRoundRef.current = {
          nodeId,
          nodeTitle: nodeTitle.trim() || nodeId,
          questionId: qid,
          choices,
        };
        return true;
      } catch (e) {
        setError(explainCloudbaseNetworkError(e, '发布观众投票'));
        return false;
      }
    },
    [active, roomId, questionId, votes, finalizeActiveRound],
  );

  const finishAudienceVote = useCallback(async () => {
    if (!roomId) return;
    finalizeActiveRound(votes);
    await clearLiveQuestion(roomId);
    setQuestionId(null);
    setCurrentChoices([]);
    setVotes([]);
  }, [roomId, votes, finalizeActiveRound]);

  const voteCountsByChoice = useMemo(
    () => countVotesByChoice(currentChoices, votes),
    [currentChoices, votes],
  );

  const votingOpen = Boolean(questionId);

  const sessionMetrics = useMemo(
    () => computeLiveSessionMetrics(presenceUserIds, allVotes, danmaku),
    [presenceUserIds, allVotes, danmaku],
  );

  return {
    ready: isLiveSessionCloudbaseReady(),
    active,
    roomId,
    sessionStart,
    allVotes,
    joinUrl,
    localJoinUrl,
    votes,
    danmaku,
    danmakuFeed,
    questionId,
    currentChoices,
    voteRounds,
    sessionMetrics,
    votingOpen,
    voteCount: votes.length,
    error,
    startSession,
    endSession,
    beginAudienceVote,
    finishAudienceVote,
    voteCountsByChoice,
    manual: manual.controls,
    ...manual.session,
  };
}
