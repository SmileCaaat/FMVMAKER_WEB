import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureCloudbaseAuth, isCloudbaseConfigured } from '../../lib/cloudbase';
import {
  audienceDanmakuCooldownHint,
  audienceDanmakuSendAllowed,
  normalizeDanmakuQuickPhrases,
} from '../../lib/liveSessionConfig';
import {
  recordAudiencePresence,
  sendLiveDanmaku,
  submitLiveVote,
  watchLiveRoom,
} from '../../lib/liveSessionCloudbase';
import type { LiveRoomDoc } from '../../lib/liveSessionTypes';

interface LiveAudienceViewProps {
  roomId: string;
}

function shortRoomId(roomId: string): string {
  if (roomId.length <= 10) return roomId;
  return `${roomId.slice(0, 6)}…${roomId.slice(-4)}`;
}

export default function LiveAudienceView({ roomId }: LiveAudienceViewProps) {
  const [room, setRoom] = useState<LiveRoomDoc | null>(null);
  const [status, setStatus] = useState('连接中…');
  const [connected, setConnected] = useState(false);
  const [danmakuText, setDanmakuText] = useState('');
  const [myChoiceId, setMyChoiceId] = useState<string | null>(null);
  const [sendingPreset, setSendingPreset] = useState<string | null>(null);
  const [danmakuCooldownHint, setDanmakuCooldownHint] = useState<string | null>(null);
  const danmakuSendCountRef = useRef(0);
  const danmakuLastSentAtRef = useRef<number | null>(null);

  const quickPhrases = useMemo(
    () => normalizeDanmakuQuickPhrases(room?.danmakuQuickPhrases),
    [room?.danmakuQuickPhrases],
  );

  useEffect(() => {
    if (!isCloudbaseConfigured()) {
      setStatus('主持端未配置 CloudBase');
      setConnected(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        await ensureCloudbaseAuth();
        if (cancelled) return;
        await recordAudiencePresence(roomId);
        if (cancelled) return;
        setConnected(true);
        setStatus('已连接，可以互动');
      } catch (e) {
        setConnected(false);
        setStatus(e instanceof Error ? e.message : String(e));
      }
    })();
    const sub = watchLiveRoom(roomId, (doc) => {
      if (doc) setRoom(doc);
    });
    return () => {
      cancelled = true;
      sub.close();
    };
  }, [roomId]);

  useEffect(() => {
    danmakuSendCountRef.current = 0;
    danmakuLastSentAtRef.current = null;
    setDanmakuCooldownHint(null);
  }, [roomId]);

  useEffect(() => {
    if (!danmakuCooldownHint) return;
    const tick = () => {
      const hint = audienceDanmakuCooldownHint(
        danmakuSendCountRef.current,
        danmakuLastSentAtRef.current,
      );
      setDanmakuCooldownHint(hint);
      if (hint) setStatus(hint);
    };
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [danmakuCooldownHint]);

  const voting = room?.status === 'voting' && room.choices?.length;
  const questionId = room?.currentQuestionId ?? '';

  useEffect(() => {
    if (!questionId || room?.status !== 'voting') {
      setMyChoiceId(null);
    }
  }, [questionId, room?.status]);

  const castVote = useCallback(
    async (choiceBlockId: string) => {
      if (!questionId) return;
      try {
        await submitLiveVote(roomId, questionId, choiceBlockId);
        setMyChoiceId(choiceBlockId);
        setStatus('已投票，可随时改选');
      } catch (e) {
        setStatus(e instanceof Error ? e.message : String(e));
      }
    },
    [roomId, questionId],
  );

  const sendDanmakuText = useCallback(
    async (text: string): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed) return false;

      if (
        !audienceDanmakuSendAllowed(
          danmakuSendCountRef.current,
          danmakuLastSentAtRef.current,
        )
      ) {
        const hint = audienceDanmakuCooldownHint(
          danmakuSendCountRef.current,
          danmakuLastSentAtRef.current,
        );
        if (hint) {
          setDanmakuCooldownHint(hint);
          setStatus(hint);
        }
        return false;
      }

      try {
        await sendLiveDanmaku(roomId, trimmed);
        danmakuSendCountRef.current += 1;
        danmakuLastSentAtRef.current = Date.now();
        setDanmakuCooldownHint(null);
        setStatus('弹幕已发送');
        return true;
      } catch (e) {
        setStatus(e instanceof Error ? e.message : String(e));
        return false;
      }
    },
    [roomId],
  );

  const sendDanmaku = useCallback(async () => {
    const text = danmakuText.trim();
    if (!text) return;
    const sent = await sendDanmakuText(text);
    if (sent) setDanmakuText('');
  }, [danmakuText, sendDanmakuText]);

  const sendPreset = useCallback(
    async (phrase: string) => {
      setSendingPreset(phrase);
      try {
        await sendDanmakuText(phrase);
      } finally {
        setSendingPreset(null);
      }
    },
    [sendDanmakuText],
  );

  const title = room?.projectName?.trim() || '互动智慧课堂';

  useEffect(() => {
    const prev = document.title;
    document.title = '互动智慧课堂·观众端';
    return () => {
      document.title = prev;
    };
  }, []);

  return (
    <div className="live-audience">
      <div className="live-audience-bg" aria-hidden />

      <header className="live-audience-hero">
        <div className="live-audience-hero-inner">
          <span className="live-audience-eyebrow">互动智慧课堂·观众端</span>
          <h1 className="live-audience-title">{title}</h1>
          <p className="live-audience-room">
            房间 <code>{shortRoomId(roomId)}</code>
          </p>
          <div
            className={`live-audience-status-pill${connected ? ' is-connected' : ''}${!connected && status.includes('失败') ? ' is-error' : ''}${danmakuCooldownHint ? ' is-warn' : ''}`}
            role="status"
          >
            <span className="live-audience-status-dot" aria-hidden />
            {status}
          </div>
        </div>
      </header>

      <main className="live-audience-main">
        <section className="live-audience-card live-audience-card--vote" aria-labelledby="live-vote-heading">
          <div className="live-audience-card-head">
            <span className="live-audience-card-icon" aria-hidden>
              投
            </span>
            <div>
              <h2 id="live-vote-heading">投票</h2>
              <p className="live-audience-card-sub">选择你支持的剧情走向</p>
            </div>
          </div>

          {!voting && (
            <div className="live-audience-waiting">
              <div className="live-audience-waiting-rings" aria-hidden>
                <span />
                <span />
              </div>
              <p className="live-audience-waiting-text">等待主持端出题</p>
              <p className="live-audience-hint">出现选项后即可投票，不限时可改选</p>
            </div>
          )}

          {voting && (
            <>
              <p className="live-audience-hint live-audience-hint--inline">
                结果由主持决定走向，点击下方选项即可投票
              </p>
              <ul className="live-audience-choices">
                {room!.choices.map((c) => {
                  const selected = myChoiceId === c.blockId;
                  return (
                    <li key={c.blockId}>
                      <button
                        type="button"
                        className={`live-audience-choice${selected ? ' is-selected' : ''}`}
                        onClick={() => void castVote(c.blockId)}
                        aria-pressed={selected}
                      >
                        <span className="live-audience-choice-label">{c.label}</span>
                        {selected && (
                          <span className="live-audience-choice-check" aria-hidden>
                            ✓
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <section
          className="live-audience-card live-audience-card--danmaku"
          aria-labelledby="live-danmaku-heading"
        >
          <div className="live-audience-card-head">
            <span className="live-audience-card-icon live-audience-card-icon--alt" aria-hidden>
              弹
            </span>
            <div>
              <h2 id="live-danmaku-heading">弹幕</h2>
              <p className="live-audience-card-sub">发送文字，同步到大屏</p>
            </div>
          </div>

          <p className="live-audience-quick-label">课堂常用语 · 点一下即发送</p>
          {danmakuCooldownHint && (
            <p className="live-audience-danmaku-warn" role="alert">
              {danmakuCooldownHint}
            </p>
          )}
          <div className="live-audience-quick-phrases" role="group" aria-label="弹幕快捷语">
            {quickPhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="live-audience-quick-chip"
                disabled={sendingPreset !== null || danmakuCooldownHint !== null}
                onClick={() => void sendPreset(phrase)}
              >
                {sendingPreset === phrase ? '发送中…' : phrase}
              </button>
            ))}
          </div>

          <div className="live-audience-danmaku-row">
            <input
              className="live-audience-input"
              value={danmakuText}
              onChange={(e) => setDanmakuText(e.target.value)}
              placeholder="自定义弹幕…（50 字内）"
              maxLength={50}
              aria-label="弹幕内容"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void sendDanmaku();
              }}
            />
            <button
              type="button"
              className="live-audience-send"
              onClick={() => void sendDanmaku()}
              disabled={!danmakuText.trim() || danmakuCooldownHint !== null}
            >
              {danmakuCooldownHint ? '请稍候' : '发送'}
            </button>
          </div>
        </section>
      </main>

      <footer className="live-audience-footer">
        <span>参与即表示同意仅用于课堂/活动互动</span>
      </footer>
    </div>
  );
}
