import { ensureCloudbaseAuth, getCloudbaseDb, isCloudbaseConfigured } from './cloudbase';
import type {
  LiveChoiceOption,
  LiveDanmakuDoc,
  LivePresenceDoc,
  LiveRoomDoc,
  LiveVoteDoc,
} from './liveSessionTypes';
import {
  generateLiveRoomId,
  getOrCreateAudienceUserId,
  isDanmakuKnown,
  normalizeDanmakuDoc,
  registerDanmakuKnown,
} from './liveSessionTypes';
import { normalizeDanmakuQuickPhrases } from './liveSessionConfig';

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
  sessionStart=Date.now(),
): Promise<string> {
  const roomId = generateLiveRoomId();
  await upsertLiveRoom(roomId, projectName, danmakuQuickPhrases, sessionStart);
  return roomId;
}

/** 使用指定编号开课（新建或复用同一 CloudBase 房间文档） */
export async function openLiveRoom(
  roomId: string,
  projectName: string,
  danmakuQuickPhrases?: string[],
  sessionStart=Date.now(),
): Promise<string> {
  await upsertLiveRoom(roomId, projectName, danmakuQuickPhrases, sessionStart);
  return roomId;
}

async function upsertLiveRoom(
  roomId: string,
  projectName: string,
  danmakuQuickPhrases?: string[],
  sessionStart=Date.now(),
): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const phrases = normalizeDanmakuQuickPhrases(danmakuQuickPhrases);
  const doc: LiveRoomDoc = {
    status: 'idle',
    currentQuestionId: '',
    currentNodeId: '',
    choices: [],
    voteDeadline: 0,
    projectName,
    danmakuQuickPhrases: phrases,
    createdAt: sessionStart,
  };
  await db.collection('live_rooms').doc(roomId).set(doc);
}

export async function closeLiveRoom(roomId: string): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  await db.collection('live_rooms').doc(roomId).update({
    status: 'closed',
    board: null,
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
    board?: LiveRoomDoc['board'];
    paused?: boolean;
  },
): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  await db.collection('live_rooms').doc(roomId).update({
    status: payload.paused?'idle':'voting',
    // A non-interactive slide sets board to null. A normal nested update
    // would try to write board.columns into that null field. Replace the
    // whole exercise so a previous round cannot leak its inquiry prompts.
    board: payload.board ? db.command.set(payload.board) : null,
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
    board: null,
    currentQuestionId: '',
    choices: [],
    voteDeadline: 0,
  });
}

export async function submitLiveVote(
  roomId: string,
  questionId: string,
  choiceBlockId: string,
  note?:string,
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
    ...(note?.trim()?{choiceNote:note.trim().slice(0,64)}:{}),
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

export async function sendLiveDanmaku(roomId: string, text: string, sessionStart?:number): Promise<void> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const userId = getOrCreateAudienceUserId();
  const doc: LiveDanmakuDoc = {
    roomId,
    userId,
    ...(sessionStart ? {sessionStart} : {}),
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
  const res = await db.collection('live_votes').where({ roomId }).limit(1000).get();
  const list = (res.data ?? []) as LiveVoteDoc[];
  return list.filter((v) => v.questionId === questionId);
}

async function fetchLiveDanmaku(roomId: string): Promise<LiveDanmakuDoc[]> {
  await ensureCloudbaseAuth();
  const db = getCloudbaseDb();
  const res = await db.collection('live_danmaku').where({ roomId }).limit(1000).get();
  const list = (res.data ?? []) as (LiveDanmakuDoc & { id?: string })[];
  return list
    .map(normalizeDanmakuDoc)
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export type LiveDanmakuUpdate = {
  /** 当前房间全部弹幕（统计用） */
  all: LiveDanmakuDoc[];
  /** 自上次回调以来新增的弹幕（展示用） */
  appended: LiveDanmakuDoc[];
};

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
  const result:LiveVoteDoc[]=[];
  for(let offset=0;offset<10000;offset+=100){
    const res=await db.collection('live_votes').where({roomId}).skip(offset).limit(100).get();
    const page=(res.data??[]) as LiveVoteDoc[];
    result.push(...page);
    if(page.length<100)break;
  }
  return result;
}

export function watchLiveSessionAnalytics(
  roomId: string,
  onUpdate: (payload: { presenceUserIds: string[]; allVotes: LiveVoteDoc[] }) => void,
  watchBoard=false,
): { close: () => void } {
  let closed = false;
  let loading=false, queued=false;
  let timer:number|undefined;
  let watcher:{close:()=>void}|undefined;
  const schedule=()=>{
    if(closed||timer!==undefined)return;
    timer=window.setTimeout(()=>{timer=undefined;refresh();},240);
  };
  const refresh = () => {
    if (closed) return;
    if(loading){queued=true;return;}
    loading=true;
    void Promise.all([fetchRoomPresenceUserIds(roomId), fetchAllRoomVotes(roomId)])
      .then(([presenceUserIds, allVotes]) => { if (!closed) onUpdate({ presenceUserIds, allVotes }); })
      .catch((e) => console.error('watchLiveSessionAnalytics', e))
      .finally(()=>{loading=false;if(queued){queued=false;schedule();}});
  };

  refresh();
  const interval = window.setInterval(refresh, 2500);
  if(watchBoard)void ensureCloudbaseAuth().then(()=>{
    if(!closed)watcher=getCloudbaseDb().collection('live_votes').where({roomId})
      .watch({onChange:schedule,onError:()=>{/* interval polling remains active */}});
  }).catch(()=>{ /* fall back to polling */ });

  return {
    close() {
      closed = true;
      window.clearTimeout(timer);
      watcher?.close();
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

  let revision=0,loading=false;
  const poll = () => {
    if(closed||loading)return;
    loading=true;
    const read=++revision;
    void fetchLiveRoom(roomId)
      .then(doc=>{ if (!closed&&read===revision) onRoom(doc); })
      .catch((e) => console.error('fetchLiveRoom', e))
      .finally(()=>{loading=false;});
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
            if(closed)return;
            if (doc) {revision++;onRoom(doc);}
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
      .then(votes=>{ if (!closed) onVotes(votes); })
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
  onUpdate: (update: LiveDanmakuUpdate) => void,
  sessionStart=0,
): { close: () => void } {
  let closed = false;
  let watcher: { close: () => void } | null = null;
  let refreshTimer: number | null = null;
  const knownIds = new Set<string>();
  const received: LiveDanmakuDoc[] = [];
  let bootstrapped = false;

  const ingest = (rawList: (LiveDanmakuDoc & { id?: string })[]) => {
    if (closed) return;
    const list = rawList
      .map(normalizeDanmakuDoc)
      .filter(doc=>!sessionStart || (doc.sessionStart ? doc.sessionStart===sessionStart : doc.createdAt>=sessionStart))
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));

    const initial=!bootstrapped;
    bootstrapped=true;
    const appended: LiveDanmakuDoc[] = [];
    for (const doc of list) {
      if (isDanmakuKnown(doc, knownIds)) continue;
      registerDanmakuKnown(doc, knownIds);
      appended.push(doc);
    }

    if (initial || appended.length > 0) {
      received.push(...appended);
      onUpdate({ all: received.slice(), appended: initial && !sessionStart ? [] : appended });
    }
  };

  const refresh = () => {
    if (closed) return;
    void fetchLiveDanmaku(roomId)
      .then(ingest)
      .catch((e) => console.error('fetchLiveDanmaku', e));
  };

  const scheduleRefresh = () => {
    if (refreshTimer !== null) return;
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null;
      refresh();
    }, 400);
  };

  refresh();
  const interval = window.setInterval(refresh, 4000);

  void (async () => {
    try {
      await ensureCloudbaseAuth();
      if (closed) return;
      const db = getCloudbaseDb();
      watcher = db
        .collection('live_danmaku')
        .where({ roomId })
        .watch({
          onChange(snapshot) {
            if (closed) return;
            if (!bootstrapped && !sessionStart) {
              scheduleRefresh();
              return;
            }
            const appended: LiveDanmakuDoc[] = [];
            for (const change of snapshot.docChanges ?? []) {
              if (change.dataType !== 'add') continue;
              const raw = (change.doc ?? {}) as LiveDanmakuDoc & { id?: string };
              const doc = normalizeDanmakuDoc({
                ...raw,
                _id: raw._id ?? raw.id ?? change.docId,
              });
              appended.push(doc);
            }
            if (appended.length > 0) {
              // Render the delivered documents directly instead of waiting for
              // a second network round trip. Polling fills gaps and deduplicates.
              ingest(appended);
            } else {
              scheduleRefresh();
            }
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
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      window.clearInterval(interval);
      watcher?.close();
      knownIds.clear();
    },
  };
}
