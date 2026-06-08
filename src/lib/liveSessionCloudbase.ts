import { ensureCloudbaseAuth, getCloudbaseDb, isCloudbaseConfigured } from './cloudbase';
import type {
  LiveChoiceOption,
  LiveDanmakuDoc,
  LivePresenceDoc,
  LiveRoomDoc,
  LiveVoteDoc,
} from './liveSessionTypes';
import { generateLiveRoomId, getOrCreateAudienceUserId } from './liveSessionTypes';

export function isLiveSessionCloudbaseReady(): boolean {
  return isCloudbaseConfigured();
}

function firstDoc<T>(data: unknown): T | null {
  if (!data) return null;
  if (Array.isArray(data)) return (data[0] as T | undefined) ?? null;
  return data as T;
}

export async function createLiveRoom(
  projectName: string,
  danmakuQuickPhrases?: string[],
): Promise<string> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const roomId = generateLiveRoomId();
  const doc: LiveRoomDoc = {
    status: 'idle',
    currentQuestionId: '',
    currentNodeId: '',
    choices: [],
    voteDeadline: 0,
    projectName,
    ...(danmakuQuickPhrases?.length ? { danmakuQuickPhrases } : {}),
    createdAt: Date.now(),
  };
  await db.collection('live_rooms').doc(roomId).set(doc);
  return roomId;
}

export async function closeLiveRoom(roomId: string): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  await db.collection('live_rooms').doc(roomId).update({
    status: 'closed',
    currentQuestionId: '',
    choices: [],
    voteDeadline: 0,
  });
}

export async function publishLiveQuestion(
  roomId: string,
  payload: {
    questionId: string;
    nodeId: string;
    choices: LiveChoiceOption[];
  },
): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  await db.collection('live_rooms').doc(roomId).update({
    status: 'voting',
    currentQuestionId: payload.questionId,
    currentNodeId: payload.nodeId,
    choices: payload.choices,
    voteDeadline: 0,
  });
}

export async function clearLiveQuestion(roomId: string): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  await db.collection('live_rooms').doc(roomId).update({
    status: 'idle',
    currentQuestionId: '',
    choices: [],
    voteDeadline: 0,
  });
}

export async function submitLiveVote(
  roomId: string,
  questionId: string,
  choiceBlockId: string,
): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const userId = getOrCreateAudienceUserId();
  const docId = `${roomId}_${questionId}_${userId}`;
  const doc: LiveVoteDoc = {
    roomId,
    questionId,
    userId,
    choiceBlockId,
    createdAt: Date.now(),
  };
  await db.collection('live_votes').doc(docId).set(doc);
}

export async function recordAudiencePresence(roomId: string): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const userId = getOrCreateAudienceUserId();
  const docId = `${roomId}_${userId}`;
  const doc: LivePresenceDoc = {
    roomId,
    userId,
    joinedAt: Date.now(),
  };
  await db.collection('live_presence').doc(docId).set(doc);
}

export async function sendLiveDanmaku(roomId: string, text: string): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const userId = getOrCreateAudienceUserId();
  const doc: LiveDanmakuDoc = {
    roomId,
    userId,
    text: text.trim().slice(0, 50),
    createdAt: Date.now(),
  };
  await db.collection('live_danmaku').add(doc);
}

async function fetchLiveRoom(roomId: string): Promise<LiveRoomDoc | null> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_rooms').doc(roomId).get();
  return firstDoc<LiveRoomDoc>(res.data);
}

/** 仅按 roomId 查询，避免复合索引；客户端按 questionId 过滤 */
async function fetchLiveVotes(roomId: string, questionId: string): Promise<LiveVoteDoc[]> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_votes').where({ roomId }).get();
  const list = (res.data ?? []) as LiveVoteDoc[];
  return list.filter((v) => v.questionId === questionId);
}

async function fetchLiveDanmaku(roomId: string): Promise<LiveDanmakuDoc[]> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_danmaku').where({ roomId }).get();
  const list = (res.data ?? []) as LiveDanmakuDoc[];
  return list.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

async function fetchRoomPresenceUserIds(roomId: string): Promise<string[]> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_presence').where({ roomId }).get();
  const list = (res.data ?? []) as LivePresenceDoc[];
  return [...new Set(list.map((d) => d.userId).filter(Boolean))];
}

export async function fetchAllRoomVotes(roomId: string): Promise<LiveVoteDoc[]> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_votes').where({ roomId }).get();
  return (res.data ?? []) as LiveVoteDoc[];
}

export function watchLiveSessionAnalytics(
  roomId: string,
  onUpdate: (payload: { presenceUserIds: string[]; allVotes: LiveVoteDoc[] }) => void,
): { close: () => void } {
  let closed = false;

  const refresh = () => {
    if (closed) return;
    void Promise.all([fetchRoomPresenceUserIds(roomId), fetchAllRoomVotes(roomId)])
      .then(([presenceUserIds, allVotes]) => onUpdate({ presenceUserIds, allVotes }))
      .catch((e) => console.error('watchLiveSessionAnalytics', e));
  };

  refresh();
  const interval = window.setInterval(refresh, 2500);

  return {
    close() {
      closed = true;
      window.clearInterval(interval);
    },
  };
}

export function watchLiveRoom(
  roomId: string,
  onRoom: (room: LiveRoomDoc | null) => void,
): { close: () => void } {
  let closed = false;
  let watcher: { close: () => void } | null = null;

  const poll = () => {
    void fetchLiveRoom(roomId)
      .then(onRoom)
      .catch((e) => console.error('fetchLiveRoom', e));
  };

  poll();
  const interval = window.setInterval(poll, 2000);

  void (async () => {
    try {
      await ensureCloudbaseAuth();
      if (closed) return;
      const db = getCloudbaseDb();
      watcher = db
        .collection('live_rooms')
        .doc(roomId)
        .watch({
          onChange(snapshot) {
            const doc = firstDoc<LiveRoomDoc>(snapshot.docs);
            if (doc) onRoom(doc);
            else poll();
          },
          onError(err) {
            console.error('watchLiveRoom', err);
          },
        });
    } catch (e) {
      console.error(e);
    }
  })();

  return {
    close() {
      closed = true;
      window.clearInterval(interval);
      watcher?.close();
    },
  };
}

export function watchLiveVotes(
  roomId: string,
  questionId: string,
  onVotes: (votes: LiveVoteDoc[]) => void,
): { close: () => void } {
  let closed = false;
  let watcher: { close: () => void } | null = null;

  const refresh = () => {
    if (closed) return;
    void fetchLiveVotes(roomId, questionId)
      .then(onVotes)
      .catch((e) => console.error('fetchLiveVotes', e));
  };

  refresh();
  const interval = window.setInterval(refresh, 2000);

  void (async () => {
    try {
      await ensureCloudbaseAuth();
      if (closed) return;
      const db = getCloudbaseDb();
      watcher = db
        .collection('live_votes')
        .where({ roomId })
        .watch({
          onChange() {
            refresh();
          },
          onError(err) {
            console.error('watchLiveVotes', err);
          },
        });
    } catch (e) {
      console.error(e);
    }
  })();

  return {
    close() {
      closed = true;
      window.clearInterval(interval);
      watcher?.close();
    },
  };
}

export function watchLiveDanmaku(
  roomId: string,
  onList: (items: LiveDanmakuDoc[]) => void,
): { close: () => void } {
  let closed = false;
  let watcher: { close: () => void } | null = null;

  const refresh = () => {
    if (closed) return;
    void fetchLiveDanmaku(roomId)
      .then(onList)
      .catch((e) => console.error('fetchLiveDanmaku', e));
  };

  refresh();
  const interval = window.setInterval(refresh, 5000);

  void (async () => {
    try {
      await ensureCloudbaseAuth();
      if (closed) return;
      const db = getCloudbaseDb();
      watcher = db
        .collection('live_danmaku')
        .where({ roomId })
        .watch({
          onChange() {
            refresh();
          },
          onError(err) {
            console.error('watchLiveDanmaku', err);
          },
        });
    } catch (e) {
      console.error(e);
    }
  })();

  return {
    close() {
      closed = true;
      window.clearInterval(interval);
      watcher?.close();
    },
  };
}
