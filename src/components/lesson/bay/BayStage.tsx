import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleHelp, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { FmvProject } from '../../../types/project';
import { getLesson, type BayLesson, type LessonAsset } from '../../../types/lesson';
import LessonPicture from '../LessonPicture';
import Transit from './Transit';
import { Tools } from '../voyage/VoyageShell';
import { useJourney } from '../voyage/context';
import { useTeacherCue } from '../voyage/useTeacherCue';
import type { CueAction } from '../../../hooks/teacherLink';
import { MatchRules, Dragon, Volunteers } from './Community';

interface AtlasProps {
  lesson: BayLesson;
  resolve: LessonAsset;
  onContinue: () => void;
  jump?: (id: string) => void;
  preview?: boolean;
  course?: FmvProject;
}

export default function BayStage({ lesson, course, resolve, onContinue, preview, jump }: AtlasProps) {
  const journey=useJourney();
  const pages = (course?.nodes || []).flatMap(n => {
    const record = getLesson(n);
    return record?.kind === 'bayAtlas' ? [{id:n.id, page:record}] : [];
  });
  const board = course?.nodes.find(n => getLesson(n)?.kind === 'flowBoard');
  const transit = pages.filter(n => n.page.mode === 'transit');
  const [selection, setSelection] = useState({page:lesson.page, index:0});
  const step = selection.page===lesson.page ? selection.index : 0;
  const select = (index:number) => setSelection({page:lesson.page,index});
  const [lastPage, setLast] = useState(lesson.page);
  const [round, reset] = useState(0);
  const [overlay, show] = useState<'photo'|'question'|'mascot'>();
  const [tour, setTour] = useState<{elapsed: number; running: boolean; focus?: number}>();
  const [solved, setSolved] = useState<number[]>([]);
  if (lesson.page!==lastPage) {
    setLast(lesson.page);
    if (selection.page!==lesson.page) select(0);
    show(undefined); setTour(undefined);
  }
  const during = tour ? Math.min(transit.length-1, Math.floor(tour.elapsed/10000)) : 0;
  const page = tour ? transit[during]?.page || lesson : lesson;
  const at = pages.findIndex(n => n.page.page === page.page);
  // Each ten-second stop deliberately pairs two different views.
  const tourPicks: Record<number,number[]> = { 21:[0,1],22:[0,2],23:[0,3],24:[0,2],25:[0,2],26:[0,2] };
  const halfStop = tour && tour.elapsed < (during+.5)*10000 ? 0 : 1;
  const active = tour ? tour.focus ?? (tourPicks[page.page]?.[halfStop] ?? 0) : step;
  const isLast = at >= 0 && at === pages.length-1;
  const paused = !tour?.running || !!overlay || !!journey?.panel;
  const chapter = page.chapter;
  const jumpAt = (index: number, focus=0) => {
    setTour(undefined); show(undefined);
    if (pages[index] && jump) {
      setSelection({page:pages[index].page.page,index:focus});
      if (lesson.page!==pages[index].page.page) jump(pages[index].id);
    }
    else if (index<0 && journey) journey.prev();
    else if (index<0 && board && jump) jump(board.id);
    else if (preview) onContinue();
  };
  const endTour = () => {
    jumpAt(at, active);
  };
  function next() {
    if (overlay) { show(undefined); return; }
    if (tour) { endTour(); return; }
    if (page.mode === 'dragon' && step < page.cases.length-1) { select(step+1); return; }
    if (isLast && board && jump && !journey) jump(board.id);
    else onContinue();
  }
  function prev() {
    if (overlay) show(undefined);
    else if (tour) endTour();
    else if (step > 0 && page.mode === 'dragon') select(step-1);
    else jumpAt(at-1);
  }
  useEffect(() => {
    if (paused) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = now - previous;
      previous = now;
      if (document.hidden) return;
      setTour(t => t && { ...t, elapsed: Math.min(t.elapsed + delta,transit.length*10000) });
    }, 120);
    return () => window.clearInterval(timer);
  }, [paused,transit.length]);

  useEffect(() => {
    if (tour && tour.elapsed >= transit.length*10000) endTour();
  });

  useEffect(() => {
    if (preview||journey?.panel) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable="true"],.teacher-panel')) return;
      const forward = ['ArrowRight','PageDown'].includes(e.key);
      const back = ['ArrowLeft','PageUp'].includes(e.key);
      if (forward || back) {
        e.preventDefault();
        if (!e.repeat) {
          if (forward) next();
          else prev();
        }
      } else if (e.key === 'Escape' && (tour || overlay)) {
        e.preventDefault();
        if (overlay) show(undefined); else endTour();
      } else if (tour && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setTour({ ...tour, focus: undefined, running: !tour.running });
      }
    };
    window.addEventListener('keydown',key,true);
    return () => window.removeEventListener('keydown',key,true);
  });

  const pick = (index: number) => {
    if (tour) setTour({ ...tour, running:false, focus:index });
    select(index);
  };
  const goTrace = (name: string) => {
    const index = pages.findIndex(n => n.page.cases.some(c => c.route === name));
    if (index < 0) return;
    const focus = pages[index].page.cases.findIndex(c=>c.route===name);
    if (index === at) pick(focus);
    else jumpAt(index,focus);
  };
  const stepNext = page.mode === 'dragon' && step < page.cases.length-1;
  const startTour=()=>{select(0);setTour({elapsed:0,running:true});};
  const toggleTour=()=>{if(tour)setTour({...tour,focus:undefined,running:!tour.running});};
  const forward=tour?'停在本页':stepNext?page.cases[step+1].label:page.next;
  const tools:CueAction[]=[['课堂追问',()=>show('question')]];
  if(lesson.voyage?.activity)tools.push(['班级互动',()=>journey?.show('poll')]);
  if(lesson.voyage?.film)tools.push(['播放短片',()=>journey?.show('cinema')]);
  if(tour)tools.push([tour.running?'暂停巡览':'继续巡览',toggleTour]);
  else if(page.mode==='transit'&&transit.length>1)tools.push([transit.length*10+' 秒巡览',startTour]);
  if(!tour&&page.mode!=='rules')page.cases.forEach((c,i)=>tools.push([c.label,()=>pick(i),i===step]));
  useTeacherCue(overlay?{layer:1,next:['回到案例',()=>show(undefined)]}:{
    title:page.title,label:tour?'三维巡览':page.voyage?.label,pages:page.voyage?.pages,
    guide:page.voyage?.guide,back:prev,next:[forward,next],tools
  });
  return <div className={'lesson-stage bay-stage bay-atlas mode-' + page.mode + (page.mode === 'transit' ? ' geo-dark' : '') + (journey?' voy-with-nav':'')}>
    <header className="bay-mast">
      <div className="bay-kicker"><b>{page.sourcePage??page.page}</b>湾区早收清单</div>
      <nav aria-label="切换章节">{[...new Set(pages.map(n => n.page.chapter).concat([chapter]))].map(label =>
        <button key={label} aria-pressed={label === chapter}
          onClick={() => jumpAt(pages.findIndex(n => n.page.chapter === label))}>{label}</button>)}</nav>
      <span className="bay-spacer"/>
      {journey&&<Tools mini/>}
      <button className="bay-ask" onClick={() => show('question')}><CircleHelp/>课堂追问</button>
    </header>
    {page.mode === 'transit' && <Transit page={page} resolve={resolve} paused={!!overlay || !!journey?.panel || (!!tour && !tour.running)} touring={!!tour}
      step={active} pick={pick} follow={goTrace} photo={() => show('photo')}/>}
    {page.mode === 'rules' && <MatchRules key={round} page={page} solved={solved} setSolved={setSolved}/>}
    {page.mode === 'dragon' && <Dragon page={page} step={step} select={select} resolve={resolve} open={() => show('photo')}/>}
    {page.mode === 'games' && <Volunteers page={page} step={step} select={select} resolve={resolve}
      open={() => show('photo')} mascot={() => show('mascot')}/>}
    <nav className="bay-foot" aria-label="课堂导航">
      <button className="bay-back" onClick={prev} aria-label="返回上一步"><ArrowLeft/></button>
      {page.mode === 'transit' && !tour && <>
        <div className="bay-stops">{transit.map(({id,page:item}) =>
          <button key={id} aria-pressed={page.page === item.page} onClick={() => jump?.(id)}>{item.short}</button>)}</div>
        <span className="bay-spacer"/>
        {transit.length > 1 && <button onClick={startTour}>
          <Play/>{transit.length*10} 秒巡览</button>}
      </>}
      {tour && <>
        <button onClick={toggleTour}>
          {tour.running ? <Pause/> : <Play/>}{tour.running ? '暂停' : '继续'}
        </button>
        <div className="bay-tour-track"><i style={{width: tour.elapsed/(transit.length*100)+'%'}}/></div>
        <span>{Math.floor(tour.elapsed/1000)} / {transit.length*10} 秒</span>
      </>}
      {page.mode !== 'transit' && <>
        {page.mode === 'rules' ? <button onClick={() => { setSolved([]); reset(n=>n+1); }}><RotateCcw/>重新配对</button>
          : page.mode === 'dragon' ?
            <button onClick={() => select(0)}><RotateCcw/>从头讲述</button>
          : <button onClick={() => jumpAt(pages.findIndex(n => n.page.mode === 'dragon'))}>龙船夜训</button>}
        <span className="bay-spacer"/>
        {page.mode === 'games' && <button className="bay-action" onClick={() => show('question')}>说说你的故事</button>}
      </>}
      <button className="bay-next" onClick={next}>{forward}<ArrowRight/></button>
    </nav>
    {overlay && <div className="bay-shade" role="dialog" aria-label={overlay === 'photo' ? '资料图' : '课堂讨论'}
      onClick={() => show(undefined)}>
      {overlay === 'photo' && page.photo && <figure className="bay-photo">
        <LessonPicture path={page.photo} resolve={resolve} alt={page.caption}/>
        <figcaption>{page.caption}</figcaption>
      </figure>}
      {overlay === 'question' && <div className="bay-dialog bay-question">
        <div className="bay-kicker"><b>{page.sourcePage??page.page}</b>{chapter}</div>
        <h2>{page.prompt}</h2>
        {page.mode === 'games' && <p>想一想，你开头选的那条路线，需要谁和你一起完成？</p>}
        <button className="bay-action">回到案例</button>
      </div>}
      {overlay === 'mascot' && <div className="bay-dialog bay-mascots">
        <h2>为什么是中华白海豚？</h2>
        <div>
          {page.mascots?.map((path,i) => <figure key={path}>
            <LessonPicture path={path} resolve={resolve}/><figcaption>{i ? '乐融融' : '喜洋洋'}</figcaption>
          </figure>)}
        </div>
        <p>珠江口是中华白海豚的重要栖息地。十五运会和残特奥会的两只吉祥物以它为原型。“小海豚”也是赛会志愿者的昵称。</p>
        <button className="bay-action">回到赛场</button>
      </div>}
      <button className="bay-exit" aria-label="关闭"><X/></button>
    </div>}
  </div>;
}
