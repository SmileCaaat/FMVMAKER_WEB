import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  danmakuAnimationSeconds,
  danmakuMaxVisible,
  type RequiredLiveSessionSettings,
} from '../../lib/liveSessionConfig';
import { danmakuDocKey, type LiveDanmakuDoc } from '../../lib/liveSessionTypes';

interface DanmakuOverlayProps {
  items: LiveDanmakuDoc[];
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

export default function DanmakuOverlay({ items, settings }: DanmakuOverlayProps) {
  const [active, setActive] = useState<ActiveDanmaku[]>([]);
  const seenRef = useRef(new Set<string>());
  const bootstrappedRef = useRef(false);
  const laneRef = useRef(0);
  const pendingRef = useRef<LiveDanmakuDoc[]>([]);
  const spawnTimerRef = useRef<number | null>(null);
  const removeTimersRef = useRef<Map<string, number>>(new Map());
  const activeCountRef = useRef(0);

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

    if (items.length === 0) {
      seenRef.current.clear();
      bootstrappedRef.current = false;
      pendingRef.current = [];
      setActive([]);
      clearRemoveTimers();
      clearSpawnTimer();
      return;
    }

    if (!bootstrappedRef.current) {
      for (const d of items) seenRef.current.add(danmakuDocKey(d));
      bootstrappedRef.current = true;
      return;
    }

    const newcomers = items.filter((d) => {
      const key = danmakuDocKey(d);
      if (seenRef.current.has(key)) return false;
      seenRef.current.add(key);
      return true;
    });

    if (newcomers.length) {
      pendingRef.current.push(...newcomers);
      if (pendingRef.current.length > MAX_PENDING) {
        pendingRef.current = pendingRef.current.slice(-MAX_PENDING);
      }
      pumpQueue();
    }
  }, [items, settings.showDanmaku, settings.danmakuColored, maxVisible, durationSec]);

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
      style={{ '--danmaku-duration': `${durationSec}s` } as CSSProperties}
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
