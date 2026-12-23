import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import type { LessonAsset,VoyageLesson } from '../../../types/lesson';
import { useVoyage, type StoryProps } from './context';
import { Fullscreen, Tools } from './VoyageShell';
import { Agenda, Archive, Chart, Cover, Review } from './Opening';
import { Decision, Gold, Links } from './Decisions';
import { Globe, Region } from './Geography';
import { Closing, Future, Interview, Workshop } from './Students';
import OriginalStage from './OriginalStage';
import { useTeacherCue } from './useTeacherCue';
import type { CueAction } from '../../../hooks/teacherLink';
import './voyage.css';
import './activities.css';

const scenes={
  cover:Cover,agenda:Agenda,archive:Archive,chart:Chart,decision:Decision,gold:Gold,
  horizon:Globe,links:Links,cities:Region,review:Review,platforms:Region,
  workshop:Workshop,future:Future,interview:Interview,closing:Closing
};
const dark=new Set(['cover','agenda','decision','gold','horizon','future']);
const order:Partial<Record<VoyageLesson['mode'],string[]>>={
  archive:['揭晓地点','看下一张','揭晓地点','看下一张','揭晓背景','看下一张','揭晓背景','找共同点'],
  chart:['比较四大湾区','看经济总量','对照人均产出'],
  decision:['比较做法','追问破局','再看原话','下一处重点','回到项目','试着疏通'],
  gold:['选择交易平台','去哪里交割？','看两地分工','对照国际市场'],
  horizon:['看向海通道','换个方向'],
  links:['再看软联通','再看心联通'],
  review:['揭晓答案','下一题','揭晓答案','下一题','揭晓答案'],
  interview:['谈职业方向','聊专业和城市','具体准备','给出建议'],
};
export default function VoyageStage({lesson,resolve}:{lesson:VoyageLesson;resolve:LessonAsset}){
  if(lesson.mode==='original')return <OriginalStage key={lesson.voyage.pages} lesson={lesson} resolve={resolve}/>;
  return <InteractiveStage lesson={lesson} resolve={resolve}/>;
}

function InteractiveStage({lesson,resolve}:{lesson:VoyageLesson;resolve:LessonAsset}){
  const {prev,next,jump:goTo,panel,memory,preview,places,at,show}=useVoyage();
  const mode=lesson.mode;
  const [step,move]=useState(()=>memory.visits[mode]??0);
  const [round,reset]=useState(0);
  const pick=useCallback((i:number)=>{memory.visits[mode]=i;move(i);},[memory,mode]);
  const before=()=>{if(step&&order[mode])pick(step-1);else prev();};
  const label=order[mode]?.[step];
  const after=()=>{
    if(label)pick(step+1);else next();
  };
  const restart=()=>{
    if(mode==='decision')memory.decision=undefined;
    pick(0);reset(v=>v+1);
  };
  const forward=mode==='cover'?'开始上课':label||lesson.next;
  const tools:CueAction[]=[];
  if(lesson.voyage.activity)tools.push(['班级互动',()=>show('poll')]);
  if(lesson.voyage.film)tools.push([lesson.voyage.film.cues.length?'播放短片':'澳门历史影像',()=>show('cinema')]);
  if(['horizon','workshop','future','links','interview'].includes(mode)){
    lesson.items.forEach((item,i)=>tools.push([item.label,()=>pick(i),step===i]));
  }
  if(step>0)tools.push(['本页重来',restart]);
  useTeacherCue({back:mode==='cover'?undefined:before,next:[forward,after],tools});
  useEffect(()=>{
    if(preview||panel)return;
    function handle(e:KeyboardEvent){
      if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||
        e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"],.teacher-panel'))return;
      const modal=document.querySelector<HTMLDivElement>('.voy-scene .bay-shade');
      if(modal){
        if(['ArrowRight','ArrowLeft','PageDown','PageUp','Escape'].includes(e.key)){
          e.preventDefault();e.stopImmediatePropagation();
          if(e.key==='Escape')modal.querySelector<HTMLButtonElement>('[data-dismiss],.bay-close')?.click();
        }
        return;
      }
      if(['ArrowRight','ArrowLeft','PageDown','PageUp'].includes(e.key)){
        e.preventDefault();e.stopPropagation();
        if(e.repeat)return;
        if(['ArrowRight','PageDown'].includes(e.key))after();
        else before();
      }
    }
    window.addEventListener('keydown',handle,true);
    return()=>window.removeEventListener('keydown',handle,true);
  });
  const Scene=mode==='original'?null:scenes[mode];
  if(!Scene)return null;
  const props:StoryProps={lesson,step,pick,resolve};
  const isBook=mode==='cover'||mode==='closing';
  return <div className={'lesson-stage bay-stage voy-scene voy-'+mode+(dark.has(mode)?' voy-dark':'')+(isBook?' voy-book':'')}>
    {!isBook&&<header className="voy-header">
      <button className="voy-caption" onClick={()=>show('menu')}>{lesson.chapter}</button>
      <span className="voy-section">{lesson.voyage.label}</span>
      <div className="voy-track" aria-label="课程进度">{places.map((p,i)=><button key={p.id}
        title={p.name} aria-label={'跳至'+p.name} data-state={at===i?'active':at>i?'seen':'later'} onClick={()=>{if(i!==at)goTo(p.id);}}><i/></button>)}</div>
    </header>}
    <Scene key={round} {...props}/>
    <nav className="bay-foot voy-foot" aria-label="授课操作">
      {mode!=='cover'&&<button onClick={before} aria-label="上一步"><ArrowLeft/></button>}
      <Tools mini={!isBook}/>
      {isBook&&<Fullscreen/>}
      {!isBook&&mode!=='agenda'&&<button onClick={restart} aria-label="本页重来"><RotateCcw/></button>}
      <span className="bay-spacer"/>
      {order[mode]&&<div className="voy-steps">{[...order[mode]!,lesson.next].map((_,i)=>
        <button key={i} onClick={()=>pick(i)} title={'第 '+(i+1)+' 步'} aria-label={'第 '+(i+1)+' 步'}
          aria-pressed={i===step}><i/></button>)}</div>}
      <button className="bay-action voy-next" onClick={after}>{forward}<ArrowRight/></button>
    </nav>
  </div>;
}
