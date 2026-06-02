import type { CSSProperties } from 'react';
import {
  danmakuAnimationSeconds,
  danmakuMaxVisible,
  type RequiredLiveSessionSettings,
} from '../../lib/liveSessionConfig';
import type { LiveDanmakuDoc } from '../../lib/liveSessionTypes';

interface DanmakuOverlayProps {
  items: LiveDanmakuDoc[];
  settings: RequiredLiveSessionSettings;
}

const DANMAKU_COLORS = ['#fef08a', '#86efac', '#93c5fd', '#f9a8d4', '#fdba74', '#c4b5fd'];

function danmakuColor(userId: string): string {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h + userId.charCodeAt(i)) % DANMAKU_COLORS.length;
  return DANMAKU_COLORS[h] ?? '#fff';
}

export default function DanmakuOverlay({ items, settings }: DanmakuOverlayProps) {
  if (!settings.showDanmaku) return null;

  const max = danmakuMaxVisible(settings.danmakuDensity);
  const durationSec = danmakuAnimationSeconds(settings.danmakuSpeed);
  const recent = items.slice(-max);

  return (
    <div
      className="danmaku-overlay"
      style={{ '--danmaku-duration': `${durationSec}s` } as CSSProperties}
      aria-hidden
    >
      {recent.map((d, i) => (
        <div
          key={`${d.createdAt}-${d.userId}-${i}`}
          className="danmaku-item"
          style={{
            top: `${6 + (i % 8) * 11}%`,
            animationDelay: `${(i % 6) * 0.35}s`,
            color: settings.danmakuColored ? danmakuColor(d.userId ?? String(i)) : '#ffffff',
          }}
        >
          {d.text}
        </div>
      ))}
    </div>
  );
}
