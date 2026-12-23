import { useEffect, useState } from 'react';
import './lesson.css';
import type { Lesson, LessonAsset } from '../../types/lesson';
import CampaignStage from './CampaignStage';
import { packMediaUrl } from '../../lib/packMediaUrl';
import { resolveVoteRoundForNode, type LiveVoteRoundSnapshot } from '../../lib/liveAnalytics';
import type { LiveDanmakuDoc } from '../../lib/liveSessionTypes';
import RouteMap from './RouteMap';
import Discussion from './Discussion';
import type { FmvProject } from '../../types/project';
import type { BoardHost } from '../../hooks/useBoardHost';
import FlowStage from './board/FlowStage';
import BayStage from './bay/BayStage';
import './bay/bay.css';
import './bay/atlas.css';
import './bay/spatial.css';
import './board/world.css';
import './board/basin.css';
import { VoyageShell } from './voyage/VoyageShell';
import VoyageStage from './voyage/VoyageStage';

interface LessonProps {
  lesson: Lesson;
  feed: LiveDanmakuDoc[];
  rounds: LiveVoteRoundSnapshot[];
  onContinue: () => void;
  preview?: boolean;
  online?: boolean;
  resolveAsset?: LessonAsset;
  course?: FmvProject;
  jump?: (id: string) => void;
  boardHost?: BoardHost;
}

function ResponseWall({ replies, online }: { replies: LiveDanmakuDoc[]; online?: boolean }) {
  const counts = new Map<string, number>();
  for (const message of replies) {
    const text = message.text.trim();
    if (text) counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  const responses = [...counts].sort((a,b) => b[1]-a[1]);
  return (
    <aside className="lesson-responses">
      <h3>本题回应 <span>{replies.length} 条</span></h3>
      <div>
        {responses.map(([text,count]) =>
          <p key={text}>{text}{count > 1 && <b> × {count}</b>}</p>)}
        {!responses.length && <p>{online ? '等待同学们发来弹幕…' : '请同学们分享自己的想法。'}</p>}
      </div>
    </aside>
  );
}

function usePageReplies(feed: LiveDanmakuDoc[]) {
  // The host feed is append-only within a session. Snapshot on each page visit.
  const [baseline] = useState(() => feed.at(-1));
  const offset = baseline ? feed.indexOf(baseline) + 1 : 0;
  return feed.slice(offset);
}

export function ResponseDock({ feed, online }: { feed: LiveDanmakuDoc[]; online?: boolean }) {
  const replies = usePageReplies(feed);
  const [open, setOpen] = useState(false);
  return (
    <div className="lesson-stage lesson-dock" onClick={e => e.stopPropagation()}>
      {open && <ResponseWall replies={replies} online={online} />}
      <nav className="lesson-controls">
        <button type="button" aria-pressed={open} onClick={() => setOpen(!open)}>
          {open ? '收起回应' : '本题回应'}{replies.length > 0 && ' · ' + replies.length}
        </button>
      </nav>
    </div>
  );
}

export default function LessonStage({ lesson, feed, rounds, onContinue, preview, online, resolveAsset = packMediaUrl,
  boardHost, course, jump }: LessonProps) {
  const [step, select] = useState(0);
  const [wall, showWall] = useState(false);
  const replies = usePageReplies(feed);
  const last = lesson.kind === 'routes' ? lesson.routes.length :
    lesson.kind === 'sequence' ? lesson.items.length - 1 :
    lesson.kind === 'discussion' ? 1 : 0;
  const nextText = step === last ? lesson.next : lesson.kind === 'routes'
    ? step+1 === last ? lesson.overview : lesson.routes[step+1].title
    : lesson.kind === 'discussion' ? '展开点评' : '下一点';
  const advance = () => step < last ? select(step+1) : onContinue();
  const previous = () => wall ? showWall(false) : select(Math.max(step-1,0));

  useEffect(() => {
    if (preview || lesson.kind==='campaign' || lesson.kind === 'flowBoard' || lesson.kind === 'bayAtlas' || lesson.kind==='bayVoyage') return;
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable="true"]'))) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        if (!event.repeat) advance();
      } else if ((event.key === 'ArrowLeft' || event.key === 'PageUp') && (step > 0 || wall)) {
        event.preventDefault();
        if (!event.repeat) previous();
      } else if (event.key === 'Escape' && wall) {
        event.preventDefault();
        showWall(false);
      }
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  if (lesson.kind==='flowBoard'||lesson.kind==='bayAtlas'||lesson.kind==='bayVoyage') {
    const stage=lesson.kind==='flowBoard' ? <FlowStage task={lesson} resolve={resolveAsset}
      host={boardHost} onContinue={onContinue} preview={preview} /> :
      lesson.kind==='bayAtlas' ? <BayStage lesson={lesson} resolve={resolveAsset}
        course={course} jump={jump} onContinue={onContinue} preview={preview}/> :
        <VoyageStage lesson={lesson} resolve={resolveAsset}/>;
    return lesson.voyage ? <VoyageShell lesson={lesson} course={course} jump={jump} boardHost={boardHost}
      onContinue={onContinue} resolve={resolveAsset} preview={preview}>{stage}</VoyageShell> : stage;
  }

  if (lesson.kind === 'campaign') return <CampaignStage lesson={lesson} resolve={resolveAsset}
    preview={preview} onContinue={onContinue} round={resolveVoteRoundForNode(rounds, lesson.contextNodeId)} />;

  return (
    <div className={`lesson-stage lesson-${lesson.kind}`}>
      <div className="lesson-chapter">{lesson.chapter}</div>
      {lesson.kind === 'question' && (
        <>
          <div className="lesson-question-body">
            <div className="lesson-mode">{lesson.mode}</div>
            <h2>{lesson.title.split('\n').map((line,i) => <span key={i}>{line}</span>)}</h2>
            <p>{lesson.hint}</p>
          </div>
          {wall && <ResponseWall replies={replies} online={online} />}
        </>
      )}
      {lesson.kind === 'sequence' && (
        <div className="lesson-sequence-body">
          <h2>{lesson.title}</h2>
          {lesson.items.map((item,i) => (
            <button key={i} type="button" aria-pressed={step === i} onClick={() => select(i)}>
              <span>{String(i+1).padStart(2,'0')}</span>
              {i <= step ? <div><strong>{item.title}</strong><p>{item.detail}</p></div> : <i />}
            </button>
          ))}
        </div>
      )}
      {lesson.kind === 'routes' && <RouteMap lesson={lesson} step={step} select={select} />}
      {lesson.kind === 'discussion' && (
        <Discussion lesson={lesson} review={step > 0} round={resolveVoteRoundForNode(rounds, lesson.contextNodeId)} />
      )}
      <nav className="lesson-controls" aria-label="授课操作">
        {lesson.kind === 'question' && lesson.responses && (
          <button type="button" aria-pressed={wall} onClick={() => showWall(!wall)}>
            {wall ? '收起回应' : '本题回应'}{replies.length > 0 && ' · ' + replies.length}
          </button>
        )}
        {step > 0 && <button type="button" onClick={previous}>{lesson.kind === 'discussion' ? '返回讨论' : '上一步'}</button>}
        <button type="button" className="lesson-next" onClick={advance}>{nextText}<span>→</span></button>
      </nav>
    </div>
  );
}
