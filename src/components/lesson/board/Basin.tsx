import { useRef, useState } from 'react';
import { ChevronRight, Orbit } from 'lucide-react';
import type { FlowLesson, LessonAsset } from '../../../types/lesson';
import LessonPicture from '../LessonPicture';
import StreamLayer, { type Stop } from './StreamLayer';
import { partners, portals, type Point } from './streams';

const offsets:Point[]=[[-158,-9],[105,-84],[-143,18],[-163,-30]];
// The exercise stores its questions in a different order. Keep those indices intact.
const keywords=['制度','通关','标准','货币'];
function LotusTrigger({inspect,label}:{inspect:()=>void;label?:string}){
  const touch=useRef(false);
  const [preview,show]=useState(false);
  return <button className="basin-entry lotus-trigger" aria-label={label}
    aria-description={keywords.join('、')+'。点击查看湾区协作示例。'} data-preview={preview}
    onPointerDown={event=>{touch.current=event.pointerType==='touch';}}
    onBlur={()=>show(false)}
    onClick={event=>{
      if(event.detail&&touch.current&&!preview){
        event.currentTarget.focus({preventScroll:true});
        show(true);
        return;
      }
      inspect();
    }}>
    <span className="lotus-words" aria-hidden="true">
      {keywords.map(word=><span key={word}>{word}</span>)}
    </span>
  </button>;
}
type Props={
  task:FlowLesson;resolve:LessonAsset;marks:number[];replay:number;onGate:(i:number)=>void;
  inspect:()=>void;explore:()=>void;detail:boolean;overview:boolean;stop?:Stop;hidden:boolean;
};

export default function Basin({task,resolve,marks,replay,onGate,inspect,explore,detail,overview,stop,hidden}:Props) {
  const [source,gate,target]=marks;
  const selected=source>=0&&gate>=0;
  const complete=selected&&target>=0;
  const hot=overview||complete;
  const jam=!!stop&&!stop.open;
  const frame=jam?2:hot?1:0;
  const route=marks.map((i,c)=>task.columns[c].items[i]?.replace('\n',c===1?' · ':'')||'');
  const scenario=task.scenarios?.[source]?.[gate];
  const pictures=task.stills||[task.art];
  return <div className={'geo-map is-flow basin-ready'+(detail?' basin-detail':'')+(jam?' is-jam':'')+(task.lotus?' has-lotus':'')}
    data-ready="true" data-mode={overview?'network':detail?'detail':'route'} aria-label="粤港澳大湾区要素流动">
    <div className="basin-terrain" aria-hidden="true">
      {pictures.map((path,i)=><LessonPicture key={path} resolve={resolve} path={path}
        className={i===frame||pictures.length===1?'at-light':''}/>)}
    </div>
    {task.lotus&&<div className="basin-lotus" aria-hidden="true">
      {task.bloom&&<div className="lotus-motion" onLoadCapture={e=>{e.currentTarget.dataset.ready='true';}}>
        <LessonPicture resolve={resolve} path={task.bloom}/>
      </div>}
      {task.lotus.map((path,i)=><div key={path} className={i?'lotus-closed':'lotus-open'}>
        <LessonPicture resolve={resolve} path={path}/>
      </div>)}
    </div>}
    {!hidden&&<StreamLayer key={detail?'explain':'route'} marks={marks} stop={stop} replay={replay} overview={overview}/>}
    {!detail&&<div className="geo-tags">
      {portals.map(([x,y],i)=>{
        const [place,sub]=task.columns[1].items[i].split('\n');
        const chosen=gate===i;
        const [dx,dy]=offsets[i];
        return <div key={i} data-map-tag={'portal-'+i} className={'geo-tag is-gate'+(chosen?' is-on':'')}
          style={{left:x/14.4+'%',top:y/8.1+'%'}}>
          <i style={{width:Math.hypot(dx,dy)/14.4+'cqw',transform:'rotate('+Math.atan2(dy,dx)+'rad)'}}/>
          <button aria-pressed={chosen} aria-label={place+sub} onClick={()=>onGate(i)}
            style={{left:dx/14.4+'cqw',top:dy/14.4+'cqw'}}>
            <span>{place}</span><em>{sub}</em>
          </button>
        </div>;
      })}
      <button className="east-bank" onClick={()=>onGate(1)}>深圳</button>
      {task.lotus?<LotusTrigger inspect={inspect} label={task.discussion?.hub}/>:
      <button className="basin-entry" aria-label={task.discussion?.hub} onClick={inspect}>
        <strong>{task.discussion?.hub}<ChevronRight/></strong>
        {hot&&<small>{scenario?.product}</small>}
      </button>}
    </div>}
    {!detail&&<button className="basin-orbit" onClick={explore}><Orbit/>三维环视</button>}
    {detail&&(overview?<div className="overview-banks">
      {[0,2].map(c=><section key={c}>
        {task.columns[c].items.map((s,i)=><span key={i} style={{top:((c===0?.293+i*.113:.309+i*.141)*100)+'%'}}>{s.replace('\n','')}</span>)}
      </section>)}
      <b>粤港澳大湾区</b>
    </div>:<div className={'flow-actors'+(!stop?' is-revealing':'')} key={marks.join('.')+'-'+replay}>
      <div className="actor-origin" style={{top:(.293+source*.113)*100+'%'}}><small>汇入湾区</small><b>{route[0]}</b><span>{task.columns[1].items[gate]}</span></div>
      {!jam&&scenario?.inputs?.map((input,i)=>
        <span className={'partner bank-at-'+partners[gate][i]} key={i}>{input}</span>)}
      <div className="actor-product"><small>{task.lotus?'协作示例':jam&&stop.index<2?'协作目标':'协作形成'}</small><b>{scenario?.product}</b></div>
      <div className="actor-market" style={{top:(.309+target*.141)*100+'%'}}><small>{jam?'尚未抵达':'走向市场'}</small><b>{route[2]}</b><span>{scenario?.audience}</span></div>
    </div>)}
  </div>;
}
