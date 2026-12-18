import { useEffect, useState } from 'react';
import type { LiveVoteRoundSnapshot } from '../../lib/liveAnalytics';
import type { DiscussionLesson } from '../../types/lesson';

function Clock({ seconds }: { seconds: number }) {
  const duration = seconds * 1000;
  const [remaining, setRemaining] = useState(duration);
  const [until, setUntil] = useState(0);
  useEffect(() => {
    if (!until) return;
    const tick = window.setInterval(() => {
      const left = Math.max(0, until - Date.now());
      setRemaining(left);
      if (!left) setUntil(0);
    }, 150);
    return () => window.clearInterval(tick);
  }, [until]);
  const s = Math.ceil(remaining / 1000);
  const toggle = () => {
    if (until) {
      setRemaining(Math.max(0, until - Date.now()));
      setUntil(0);
    } else if (remaining) setUntil(Date.now() + remaining);
  };
  const reset = () => { setUntil(0); setRemaining(duration); };
  return (
    <div className="lesson-clock">
      <div role="timer" className={s <= 10 ? 'nearly' : ''}>
        {String(Math.floor(s/60)).padStart(2,'0')}:{String(s%60).padStart(2,'0')}
      </div>
      <div className="lesson-track"><i style={{width: remaining/duration*100 + '%'}} /></div>
      <button type="button" onClick={toggle} disabled={!remaining}>
        {!remaining ? '请代表发言' : until ? '暂停计时' : remaining === duration ? '开始计时' : '继续计时'}
      </button>
      <button type="button" onClick={reset}>重置</button>
    </div>
  );
}

export default function Discussion({ lesson, round, review }: {
  lesson: DiscussionLesson; round: LiveVoteRoundSnapshot | null; review: boolean;
}) {
  return (
    <div className="lesson-discussion-body">
      <h2>{review ? lesson.reviewTitle : lesson.title}</h2>
      <p>{review ? lesson.reviewPrompt : lesson.prompt}</p>
      <div className="lesson-groups">
        {lesson.groups.map((g, i) => (
          <section key={g.blockId}>
            <h3><span>{String.fromCharCode(65+i)}</span>{g.title}</h3>
            <p>{g.statement}</p>
            {review ? <strong>{g.review}</strong> : round &&
              <div className="lesson-count">
                <div className="lesson-track"><i style={{ width: 100*(round.voteCounts[g.blockId] ?? 0) / (round.totalVotes || 1) + '%' }} /></div>
                {round.voteCounts[g.blockId] ?? 0} 票
              </div>}
          </section>
        ))}
      </div>
      {!review && <Clock seconds={lesson.seconds} />}
    </div>
  );
}
