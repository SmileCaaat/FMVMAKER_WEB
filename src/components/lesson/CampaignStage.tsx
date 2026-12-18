import { useEffect, useState } from 'react';
import type { CampaignLesson, LessonAsset } from '../../types/lesson';
import type { LiveVoteRoundSnapshot } from '../../lib/liveAnalytics';
import { CampaignMap } from './CampaignMap';
import './campaign.css';

const shotLength = 6;
const letters = ['A','B','C'];
type Motion = { from: number; scene: number; elapsed: number; playing: boolean; revealed: boolean };

function useCampaignImages(lesson: CampaignLesson, resolve: LessonAsset) {
  const [urls, setUrls] = useState<Record<string,string>>({});
  useEffect(() => {
    let cancelled = false;
    const resources = new Set([lesson.terrain, ...lesson.stages.map(s => s.image)]);
    for (const name of resources) {
      void Promise.resolve(resolve(name)).then(url => {
        if (url && !cancelled) setUrls(prev => ({ ...prev, [name]: url }));
      });
    }
    return () => { cancelled = true; };
  }, [lesson,resolve]);
  return urls;
}

export default function CampaignStage({lesson, round, resolve, onContinue, preview}: {
  lesson: CampaignLesson; round: LiveVoteRoundSnapshot | null; resolve: LessonAsset; preview?: boolean;
  onContinue: () => void;
}) {
  const {stages} = lesson;
  const count = (i:number) => round?.voteCounts[stages[i].blockId ?? ''] ?? 0;
  const [order] = useState(() => [0,1,2].sort((a,b)=>count(b)-count(a)).concat([3,4,5,6]));
  const [choices, setChoices]=useState<Record<number,number>>({});
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [motion, setMotion] = useState<Motion>(() => ({
    from: order[0], scene: order[0], playing: !reduced && !preview, elapsed: reduced || preview ? shotLength : 0, revealed: false,
  }));
  const { scene, elapsed, playing, revealed } = motion;
  const item = stages[scene];
  const prediction=item.prediction;
  const picking=prediction && !revealed;
  const choice=choices[scene];
  const predict=(i:number)=>setChoices(prev=>({...prev,[scene]:i}));
  const history = scene>=3;
  const urls = useCampaignImages(lesson,resolve);
  const index = order.indexOf(scene);
  const next = order[index+1];
  const jump = (to: number) => setMotion({
    from: stages[to].prediction?to:scene, scene:to, playing: !reduced && !stages[to].prediction,
    elapsed:reduced ? shotLength : 0, revealed:false,
  });
  const toggle = () => setMotion(prev => prev.elapsed>=shotLength ?
    { ...prev, from:scene, elapsed:0, playing:true } : { ...prev, playing:!prev.playing });
  const advance = () => {
    if (!revealed) {
      const animate=!!prediction && !reduced;
      setMotion({ ...motion, elapsed:animate?0:shotLength, playing:animate, revealed:true });
    } else if (next !== undefined) jump(next);
    else onContinue();
  };
  const back = () => {
    if (revealed) setMotion({ ...motion, playing:false, revealed:false });
    else if (index>0) jump(order[index-1]);
  };
  useEffect(() => {
    if (!playing || !urls[lesson.terrain]) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now:number) => {
      const delta = (now-last)/1000;
      if (delta >= 1/32) {
        last = now;
        setMotion(m => {
          if (m.scene !== scene || !m.playing) return m;
          const elapsed = Math.min(shotLength, m.elapsed + Math.min(delta,.2));
          return { ...m, elapsed, playing: elapsed<shotLength };
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, scene, urls, lesson.terrain]);
  useEffect(() => {
    if (preview) return;
    const keys = (e:KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable="true"]'))) return;
      if (['ArrowRight','PageDown'].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) advance();
      } else if (['ArrowLeft','PageUp'].includes(e.key) && (revealed || index>0)) {
        e.preventDefault();
        if (!e.repeat) back();
      } else if (picking && (e.key==='1'||e.key==='2')) {
        e.preventDefault(); predict(Number(e.key)-1);
      } else if (!picking && e.key===' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault(); if (!e.repeat) toggle();
      }
    };
    window.addEventListener('keydown',keys,true);
    return () => window.removeEventListener('keydown',keys,true);
  });

  const nextLabel = !revealed ? history ? '对照史实' : '揭示风险' :
    next === undefined ? lesson.next : next===3 ? '回到史实' : stages[next].title;
  return <div className="lesson-stage campaign" aria-label={lesson.title}>
    <section className="campaign-main">
      <header>
        <h2>{history ? '四渡赤水' : '三条路线'}</h2>
        <span>{picking?'推测下一步':history ? '史实回放' : '课堂推演'}</span>
        <small>{!history && round?.totalVotes ? round.totalVotes+' 票' : '1935 年'}</small>
      </header>
      <div className="campaign-view">
        <CampaignMap lesson={lesson} scene={scene} from={motion.from} elapsed={elapsed} revealed={revealed} terrain={urls[lesson.terrain] ?? ''}
          choice={choice} predict={predict} />
        <div className="campaign-key"><i className={picking ? 'guess' : history ? 'solid' : ''} />
          {picking?'课堂推测':history ? '行进方向示意' : '假设路线'}{revealed && !history && <><i className="pressure"/>{item.caption}</>}
        </div>
        {!picking && <div className="campaign-track">
          <button type="button" onClick={toggle} aria-label={playing ? '暂停路线' : elapsed>=shotLength ? '重播路线' : '继续路线'}>
            {playing ? 'Ⅱ' : elapsed>=shotLength ? '↻' : '▶'}
          </button>
          <input type="range" aria-label="行进进度" min="0" max={shotLength} step=".01" value={elapsed}
            onChange={e=>setMotion({ ...motion, elapsed:e.target.valueAsNumber, playing:false })} />
        </div>}
        {picking && <div className="campaign-hint">{choice===undefined?'点选图上的方向，说明理由':`已选 · ${prediction.options[choice].label}\u3000可以改选`}</div>}
        {revealed && prediction && choice!==undefined && <div className="campaign-comparison">
          <span>推测&emsp;{prediction.options[choice].label}</span>
          <strong>史实&emsp;{prediction.options[prediction.actual].label}</strong>
        </div>}
        <span className="campaign-credit">MapStage&emsp;地形 Mapzen / USGS&emsp;水系 OpenFreeMap · © OpenMapTiles · © OpenStreetMap 贡献者 (ODbL)</span>
      </div>
      <div className="campaign-switch" aria-label="选择讲解片段">
        {stages.map((s,i) =>
          <button key={s.title} type="button" data-scene={i} aria-pressed={scene===i}
            onClick={() => jump(i)}>
            {i<3 && <b>{letters[i]}{round?.totalVotes ? <small> {count(i)}票</small> : null}</b>}
            {i>=3 && <b>{['01.29','02.18','03.16','03.21'][i-3]}</b>}
            {s.title}
          </button>)}
      </div>
    </section>
    <aside className="campaign-narrative">
      <div className="campaign-print">
        {urls[item.image] && <img key={item.image} src={urls[item.image]} alt={item.title+'情境插画'} />}
        <span>AI 情境插画</span>
      </div>
      <div key={scene+'-'+revealed} className="campaign-text">
        <span>{item.when}</span>
        <h3>{picking ? prediction.title : revealed ? item.caption : item.headline}</h3>
        <p>{picking ? prediction.prompt : revealed ? item.fact : item.prompt}</p>
        {revealed && <small>{item.evidence}</small>}
      </div>
      <nav className="campaign-actions">
        {(index>0 || revealed) && <button type="button" aria-label="上一步" onClick={back}>←</button>}
        <button type="button" className="campaign-next" onClick={advance}>{nextLabel}&emsp;→</button>
      </nav>
    </aside>
  </div>;
}
