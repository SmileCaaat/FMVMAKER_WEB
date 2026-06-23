import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  danmakuAnimationSeconds,
  danmakuFontSizeCss,
  danmakuFontWeightCss,
  danmakuMaxVisible,
  type RequiredLiveSessionSettings,
} from '../../lib/liveSessionConfig';
import {
  danmakuAliasKey,
  danmakuDocKey,
  type LiveDanmakuDoc,
} from '../../lib/liveSessionTypes';

interface DanmakuOverlayProps {
  /** 仅追加的新弹幕（由 useLiveSessionHost 去重后推送） */
  feed: LiveDanmakuDoc[];
  settings: RequiredLiveSessionSettings;
}

interface ActiveDanmaku {
  key: string;
  text: string;
  color: string;
  lane: number;
}

const DANMAKU_COLORS = ['#fef08a', '#86efac', '#93c5fd', '#f9a8d4', '#fdba74', '#c4b5fd'];
const LANE_COUNT = 8;
const SPAWN_INTERVAL_MS = 280;
const MAX_PENDING = 48;

function danmakuColor(userId: string): string {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h + userId.charCodeAt(i)) % DANMAKU_COLORS.length;
  return DANMAKU_COLORS[h] ?? '#fff';
}

export default function DanmakuOverlay({ feed, settings }: DanmakuOverlayProps) {
  const [active, setActive] = useState<ActiveDanmaku[]>([]);
  const feedCursorRef = useRef(0);
  const laneRef = useRef(0);
  const pendingRef = useRef<LiveDanmakuDoc[]>([]);
  const spawnTimerRef = useRef<number | null>(null);
  const removeTimersRef = useRef<Map<string, number>>(new Map());
  const activeCountRef = useRef(0);
  const spawnedKeysRef = useRef(new Set<string>());

  const maxVisible = danmakuMaxVisible(settings.danmakuDensity);
  const durationSec = danmakuAnimationSeconds(settings.danmakuSpeed);

  activeCountRef.current = active.length;

  const clearSpawnTimer = () => {
    if (spawnTimerRef.current !== null) {
      window.clearTimeout(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
  };

  const clearRemoveTimers = () => {
    removeTimersRef.current.forEach((t) => window.clearTimeout(t));
    removeTimersRef.current.clear();
  };

  const scheduleRemove = (key: string) => {
    const existing = removeTimersRef.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      removeTimersRef.current.delete(key);
      setActive((prev) => prev.filter((a) => a.key !== key));
    }, durationSec * 1000 + 150);
    removeTimersRef.current.set(key, timer);
  };

  const spawnOne = (doc: LiveDanmakuDoc) => {
    const key = danmakuDocKey(doc);
    const alias = danmakuAliasKey(doc);
    if (spawnedKeysRef.current.has(key) || spawnedKeysRef.current.has(alias)) return;
    spawnedKeysRef.current.add(key);
    spawnedKeysRef.current.add(alias);

    const lane = laneRef.current % LANE_COUNT;
    laneRef.current += 1;
    const entry: ActiveDanmaku = {
      key,
      text: doc.text,
      color: settings.danmakuColored ? danmakuColor(doc.userId ?? '') : '#ffffff',
      lane,
    };
    setActive((prev) => [...prev, entry]);
    scheduleRemove(key);
  };

  const pumpQueue = () => {
    if (spawnTimerRef.current !== null) return;

    const tick = () => {
      if (pendingRef.current.length === 0) {
        spawnTimerRef.current = null;
        return;
      }
      if (activeCountRef.current >= maxVisible) {
        spawnTimerRef.current = window.setTimeout(tick, 200);
        return;
      }
      spawnOne(pendingRef.current.shift()!);
      spawnTimerRef.current = window.setTimeout(tick, SPAWN_INTERVAL_MS);
    };

    spawnTimerRef.current = window.setTimeout(tick, 0);
  };

  useEffect(() => {
    if (!settings.showDanmaku) return;

    if (feed.length === 0) {
      feedCursorRef.current = 0;
      spawnedKeysRef.current.clear();
      pendingRef.current = [];
      setActive([]);
      clearRemoveTimers();
      clearSpawnTimer();
      return;
    }

    if (feedCursorRef.current >= feed.length) return;

    const batch = feed.slice(feedCursorRef.current);
    feedCursorRef.current = feed.length;
    pendingRef.current.push(...batch);
    if (pendingRef.current.length > MAX_PENDING) {
      pendingRef.current = pendingRef.current.slice(-MAX_PENDING);
    }
    pumpQueue();
  }, [feed, settings.showDanmaku, settings.danmakuColored, maxVisible, durationSec]);

  useEffect(
    () => () => {
      clearRemoveTimers();
      clearSpawnTimer();
    },
    [],
  );

  if (!settings.showDanmaku) return null;

  return (
    <div
      className="danmaku-overlay"
      style={
        {
          '--danmaku-duration': `${durationSec}s`,
          '--danmaku-font-size': danmakuFontSizeCss(settings.danmakuFontSize),
          '--danmaku-font-weight': danmakuFontWeightCss(settings.danmakuFontWeight),
        } as CSSProperties
      }
      aria-hidden
    >
      {active.map((d) => (
        <div
          key={d.key}
          className="danmaku-item"
          style={{
            top: `${6 + d.lane * 11}%`,
            color: d.color,
          }}
        >
          {d.text}
        </div>
      ))}
    </div>
  );
}
