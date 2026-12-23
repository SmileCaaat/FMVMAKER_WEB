import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, List, Play, QrCode, RotateCcw, X, ZoomIn } from 'lucide-react';
import type { LessonAsset, VoyageLesson } from '../../../types/lesson';
import type { CueAction } from '../../../hooks/teacherLink';
import LessonPicture from '../LessonPicture';
import { useTeacherCue } from './useTeacherCue';
import { Fullscreen } from './VoyageShell';
import { useVoyage } from './context';
import './original.css';

type Props={lesson:VoyageLesson;resolve:LessonAsset};

/** Each item is one PowerPoint build, including its preceding automatic reveals. */
export default function OriginalStage({lesson,resolve}:Props) {
  const {at,places,prev,next,memory,panel,show,preview,host}=useVoyage();
  const {pages,film,atlas}=lesson.voyage;
  const id=places[at]?.id??'slide-'+pages;
  const last=lesson.items.length-1;
  const [step,setStep]=useState(()=>Math.min(memory.visits[id]??0,last));
  const [zoom,enlarge]=useState<number>();
  // Some browsers force reduced motion inside external SVGs. Use the host page's actual preference.
  const [still]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const maps=atlas?.filter(map=>map.step<=step)??[];
  const focus=zoom===undefined?undefined:maps[zoom];
  const closeMap=()=>enlarge(undefined);
  const [visible,display]=useState(at===0);
  const timer=useRef(0);
  const wake=()=>{
    display(true);
    clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>display(false),2000);
  };
  useEffect(()=>{
    if(at===0)wake();
    return()=>clearTimeout(timer.current);
  },[at]);
  const advance=()=>step<last?pick(step+1):next();
  const before=()=>step>0?pick(step-1):prev();
  const pick=(index:number)=>{closeMap();memory.visits[id]=index;setStep(index);};
  const back=step>0||at>0||preview;
  const action=step<last?'下一步':at===places.length-1?'回到开场':'下一页';
  const play=()=>show('cinema');
  const tools:CueAction[]=[];
  maps.forEach(({name},i)=>tools.push(['放大'+name,()=>enlarge(i),zoom===i]));
  if(film)tools.push(['播放视频',play]);
  if(step>0)tools.push(['本页重来',()=>pick(0)]);
  if(step<last)tools.push(['展开本页',()=>pick(last)]);
  useTeacherCue(focus?{layer:3,label:'辐射方向',title:focus.name,next:['返回本页',closeMap],tools:tools.slice(0,maps.length)}:
    {back:back?before:undefined,next:[action,advance],tools,
    label:last?'原稿 · '+(step+1)+' / '+(last+1):'教师原稿'});

  // Decode only the next build. Keep the current slide visible while it loads.
  const following=places[at+1]?.page;
  const preload=lesson.items[step+1]?.image??(following?.kind==='bayVoyage'&&following.mode==='original'?following.items[0]?.image:undefined);
  useEffect(()=>{
    if(!preload||preview)return;
    let alive=true;
    const img=new Image();
    void Promise.resolve(resolve(preload)).then(src=>{
      if(src&&alive){img.src=src;void img.decode().catch(()=>{});}
    }).catch(()=>{});
    return()=>{alive=false;};
  },[preload,resolve,preview]);
  useEffect(()=>{
    if(preview||panel)return;
    function key(e:KeyboardEvent){
      if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||
        e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"],.teacher-panel'))return;
      const forward=['ArrowRight','PageDown','ArrowDown',' '].includes(e.key);
      const backward=['ArrowLeft','PageUp','ArrowUp','Backspace'].includes(e.key);
      if(focus&&(forward||backward||e.key==='Escape')){
        e.preventDefault();e.stopImmediatePropagation();
        if(e.repeat)return;
        if(e.key==='Escape'||e.key===' '||maps.length===1)closeMap();
        else enlarge(((zoom??0)+(forward?1:-1)+maps.length)%maps.length);
        return;
      }
      if(!forward&&!backward)return;
      if(e.key===' '&&e.target instanceof HTMLElement&&e.target.closest('button:focus-visible'))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat){display(false);if(forward)advance();else if(back)before();}
    }
    window.addEventListener('keydown',key,true);
    return()=>window.removeEventListener('keydown',key,true);
  });
  return <div className={'lesson-stage bay-stage original-stage'+(maps.length?' has-atlas':'')} data-page={pages} data-build={step}
    onPointerMove={wake} onPointerLeave={()=>display(false)}>
    <button className="original-slide" onClick={advance} aria-label={action+' · '+lesson.title}>
      <LessonPicture resolve={resolve} path={lesson.items[step]?.image||lesson.art} alt={lesson.title}/>
    </button>
    {!!maps.length&&<div className="original-atlas" style={{gridTemplateColumns:atlas!.map(map=>map.width+'fr').join(' ')}}>
      {maps.map((item,i)=><button key={item.image} aria-label={'放大'+item.name+'辐射图'} onClick={()=>enlarge(i)}
        onLoadCapture={event=>{event.currentTarget.dataset.ready='true';}}>
        <LessonPicture path={still?item.still:item.image} alt={item.name+'辐射图'} resolve={resolve}/>
        <ZoomIn aria-hidden="true"/>
      </button>)}
    </div>}
    {film&&step===last&&<div className="original-film">
      <button onClick={play} title={film.title+'（V）'}><Play fill="currentColor"/>播放视频
        <time>{String(Math.floor(film.seconds/60)).padStart(2,'0')}:{String(Math.floor(film.seconds%60)).padStart(2,'0')}</time>
      </button>
      <button onClick={advance}>下一页<ArrowRight/></button>
    </div>}
    <nav className="original-nav" aria-label="原稿放映" data-visible={visible} onPointerEnter={wake}>
      <button aria-label="上一步" onClick={before} disabled={!back}><ArrowLeft/></button>
      {!preview&&<button onClick={()=>show('menu')} aria-label="课堂目录"><List/>{pages}</button>}
      <button aria-label="讲课提示" onClick={()=>show('guide')}><BookOpen/></button>
      {host?.chatEnabled&&!preview&&<button onClick={()=>show('poll')} title="课堂弹幕（Q）"><QrCode/>弹幕</button>}
      {!!maps.length&&<button onClick={()=>show('source')} title="查看原稿（P）">原稿</button>}
      {last>0&&<button onClick={()=>pick(0)} aria-label="本页重来" title="本页重来"><RotateCcw/>{step+1} / {last+1}</button>}
      <Fullscreen/>
      <button aria-label={action} onClick={advance}><ArrowRight/></button>
    </nav>
    {focus&&<section className="atlas-focus" role="dialog" aria-modal="true" aria-label={focus.name+'辐射图'}>
      <nav>
        {maps.map((item,i)=><button key={item.name} aria-pressed={i===zoom}
          onClick={()=>enlarge(i)}>{item.name}</button>)}
        <button className="atlas-exit" onClick={closeMap}><X/>返回本页</button>
      </nav>
      <button className="atlas-detail" aria-label="收起辐射图" onClick={closeMap}>
        <LessonPicture resolve={resolve} path={focus.still} alt={focus.name+'辐射图'}/>
      </button>
    </section>}
  </div>;
}
