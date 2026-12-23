import { useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';
import { ArrowRight, BookOpen, Boxes, CircleDollarSign, Cpu, Database, Earth, Navigation, RotateCcw, UsersRound } from 'lucide-react';
import type { Submission } from '../../../types/flowBoard';
import type { FlowLesson, LessonAsset } from '../../../types/lesson';
import Exchange, { SideBySide } from './Exchange';
import { Discussion } from './Discussion';
import Basin from './Basin';
import { packMediaUrl } from '../../../lib/packMediaUrl';
import SpatialMap from '../bay/SpatialMap';
import type { Trip } from '../bay/spatial/types';
import { useJourney } from '../voyage/context';
import { useTeacherCue } from '../voyage/useTeacherCue';
import type { CueAction, CueControls } from '../../../hooks/teacherLink';

const icons=[UsersRound,CircleDollarSign,Cpu,Boxes,Database];
export default function FlowWorld({task,resolve,projected,blocked,phase,move,enter}:{
  enter?:Ref<()=>void>;
  task:FlowLesson;resolve:LessonAsset;projected:Submission[];blocked:boolean;phase:number;move:(n:number)=>void;
}) {
  const journey=useJourney();
  const memory=journey?.memory;
  const [inside,inspect]=useState<'hub'|'pair'>();
  const [exploring,tour]=useState(false);
  const [network,showNetwork]=useState(false);
  const [jam,obstruct]=useState({index:memory?.obstacle??0,open:false});
  const [pick,choose]=useState(memory?.pick??0);
  const [teacher,change]=useState(memory?.teacher??[-1,-1,-1]);
  const [sample,demo]=useState(memory?.sample??false);
  const [replay,repeat]=useState(0);
  const [custom,adjust]=useState<number[]|undefined>(memory?.custom);
  const [prior,last]=useState(memory?.projection??'');
  const restoring=!!(journey?.host?.session&&!journey?.host?.room);
  const key=projected.map(s=>s.number+'-'+s.revision).join('+');
  if(!restoring&&prior!==key){last(key);choose(0);adjust(undefined);inspect(undefined);}
  if(phase&&inside) inspect(undefined);
  if((phase||inside||prior!==key)&&exploring) tour(false);
  if(phase!==3&&(jam.index||jam.open)) obstruct({index:0,open:false});
  useEffect(()=>{
    if((!inside&&!exploring)||journey?.panel) return;
    function keydown(e:KeyboardEvent) {
      if(exploring) {
        if(e.key==='Escape'&&!blocked){e.preventDefault();e.stopImmediatePropagation();tour(false);}
        return;
      }
      if (['Escape','ArrowRight','PageDown','ArrowLeft','PageUp'].includes(e.key)) {
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat) {
          if(inside==='hub'&&(e.key==='ArrowRight'||e.key==='PageDown')&&task.discussion) move(1);
          inspect(undefined);
        }
      }
    }
    window.addEventListener('keydown',keydown,true);
    return ()=>window.removeEventListener('keydown',keydown,true);
  },[inside,exploring,blocked,move,task.discussion,journey?.panel]);
  const entry=projected[pick]??projected[0];
  const marks=restoring&&memory?.route?memory.route:entry?(custom??entry.choice.route):sample?task.example:teacher;
  useEffect(()=>{
    if(!memory||restoring)return;
    memory.pick=pick;memory.custom=custom;memory.teacher=teacher;memory.sample=sample;
    memory.route=marks;
    memory.selected=entry&&!custom?entry.number:undefined;
    if(phase===3)memory.obstacle=jam.index;
  },[memory,restoring,pick,teacher,sample,marks,entry,custom,phase,jam.index]);
  const state=useMemo<Trip>(()=>({type:'flow',path:'',step:0,overview:false,marks,replay,
    paused:blocked,hub:task.discussion?.hub,hideHubLabel:!!task.lotus}),[marks,blocked,task.discussion?.hub,task.lotus,replay]);
  const any=marks.some(i=>i>=0),complete=marks.every(i=>i>=0);
  const values=marks.map((n,c)=>task.columns[c].items[n]?.replace('\n',c===1?' · ':'')||['选择要素','选择入口','选择去向'][c]);
  function select(col:number,index:number) {
    const next=marks.map((v,c)=>c===col?index:v);
    if(entry) adjust(next);
    else {demo(false);change(next);}
  }
  function reset() {
    if(entry) adjust(undefined);
    else {change([-1,-1,-1]);demo(false);}
  }
  const manual=!!custom&&!!entry;
  const scenario=task.scenarios?.[marks[0]]?.[marks[1]];
  const caption=entry?.choice.note&&!manual ? entry.choice.note :
    complete&&task.lotus ? '在湾区，你可以和谁合作？你们能一起做成什么？' :
    complete&&scenario ? scenario.action+'，把'+scenario.product+'带到'+values[2]+'。' :
    any ? '' : '同一种要素，经过不同的湾区入口，会发生什么变化？';
  const overview=inside==='hub'&&(!complete||network);
  const detail=inside==='hub'||phase===3;
  const stop=phase===3?{...jam,label:task.discussion!.obstacles[jam.index]}:undefined;
  const lessonMarks=stop&&!complete?marks.map((n,c)=>n<0?task.example[c]:n):marks;
  const story=task.scenarios?.[lessonMarks[0]]?.[lessonMarks[1]];
  const inspectBay=()=>{showNetwork(false);inspect('hub');};
  useImperativeHandle(enter,()=>()=>{
    if(!complete&&!entry)change(marks.map((n,i)=>n<0?task.example[i]:n));
    inspectBay();
  });
  const again=()=>repeat(n=>n+1);
  const chooseWork=(i:number)=>{choose(i);adjust(undefined);inspect(undefined);};
  const works=projected.map(({number},i):CueAction=>[number+' 号作品',()=>chooseWork(i),pick===i]);
  let controls:CueControls|undefined;
  if(phase===3&&task.discussion){
    const question=story?.questions?.[jam.index]??task.discussion.questions?.[lessonMarks[1]]?.[jam.index];
    controls={layer:1,title:story?.product||'要素流动',label:task.discussion.obstacles[jam.index]+'堵点',
      guide:(question||'谁在等，等的是什么？')+' 请学生指着停下的路线说一说，谁在等，哪项工作因此无法继续。再问，能不能把差异全部取消？',
      back:()=>move(2),next:['如果全部统一？',()=>move(4)],
      tools:[...task.discussion.obstacles.map((v,i):CueAction=>[v,()=>obstruct({index:i,open:false}),jam.index===i]),
        ['回到路线',()=>move(0)]]};
  }else if(!phase){
    if(inside==='hub'){
      const tools:CueAction[]=[['再演示',again]];
      if(complete)tools.push([overview?'看这条路线':'看全湾汇流',()=>showNetwork(!network)]);
      controls={layer:1,title:'为什么说大湾区是战略支点？',label:'湾区协作',
        guide:overview?'请学生指出哪些要素在湾区相遇、组合，最后流向哪些市场。再回到一条具体的路线。':
          '先说谁进来了，再找两种帮助。请学生说说，合作以后带向市场的'+(scenario?.product||'项目')+'发生了怎样的变化？',
        back:()=>inspect(undefined),next:['追问堵点',()=>move(1)],tools};
    }else if(inside==='pair'){
      controls={layer:1,title:'两条路线，湾区分别起了什么作用？',tools:works,next:['回到地图',()=>inspect(undefined)]};
    }else{
      const tools:CueAction[]=entry?works:[[sample?'收起示例':'看一条示例',()=>demo(!sample)]];
      if(projected.length===2)tools.push(['并排看',()=>inspect('pair')]);
      if(complete)tools.push(['再演示',again]);
      tools.push(['追问堵点',()=>move(1)]);
      controls={layer:-1,tools};
    }
  }
  useTeacherCue(controls);
  const basin=<Basin task={task} resolve={resolve} marks={lessonMarks} replay={replay}
    onGate={i=>select(1,i)} inspect={inspectBay} explore={()=>tour(true)} detail={detail}
    overview={overview} stop={stop} hidden={(blocked&&phase!==3)||inside==='pair'}/>;
  return <>
    {exploring?<><SpatialMap state={state} pack={resolve===packMediaUrl} entries={task.columns[1].items} initialOrbit
      onPick={key=>{if(key==='merge') inspectBay(); else if(key.startsWith('gate-')) select(1,Number(key.slice(5)));}}
      fallback={basin}/>
      <button className="world-orbit-close" onClick={()=>tour(false)}>退出环视</button>
    </>:basin}
    <header className="world-title">
      <div><small><span/>{task.chapter}</small>
        <h2>{task.title.replaceAll('\n','')}</h2>
      </div>
      <h3><span>02</span>{task.columns[1].label}</h3>
      <div className={'world-owner'+(projected.length===2?' has-pair':'')}>
        {entry ? projected.map(({number},i)=><button key={number} aria-pressed={pick===i} onClick={()=>chooseWork(i)}>
          {String(number).padStart(2,'0')} 号作品</button>) :
          <button onClick={()=>demo(!sample)} aria-pressed={sample}><BookOpen/>{sample?'收起示例':'看一条示例'}</button>}
        {projected.length===2&&<button onClick={()=>inspect('pair')}>并排看</button>}
        {(!entry||manual)&&<button disabled={!manual&&!any} onClick={reset}><RotateCcw/>{entry?'还原路线':'重选'}</button>}
      </div>
    </header>
    {[0,2].map(c=><section className={'world-bank bank-'+c} key={c}>
      <h3><span>{c===0?'01':'03'}</span>{task.columns[c].label}</h3>
      {task.columns[c].items.map((item,i)=>{
        const Icon=c===2?(i===2?Navigation:Earth):icons[i]||Boxes;
        return <button key={i} style={{top:((c===0?.293+i*.113:.309+i*.141)*100)+'%'}}
          aria-pressed={marks[c]===i} aria-label={item.replaceAll('\n','')} onClick={()=>select(c,i)}>
          <Icon/><span>{item.replace('\n','')}</span><i/>
        </button>;
      })}
    </section>)}
    {complete&&!phase&&<button className="world-replay" onClick={again}><RotateCcw/>再演示</button>}
    {inside==='hub'&&<Exchange task={task} marks={marks} close={()=>inspect(undefined)} overview={overview}
      switchView={complete?()=>showNetwork(!network):undefined} replay={again} discuss={()=>move(1)}/>}

    {inside==='pair'&&<SideBySide task={task} entries={projected} close={()=>inspect(undefined)}
      pick={chooseWork}/>}
    {phase>0&&task.discussion&&<Discussion step={phase} copy={task.discussion} move={move} product={story?.product}
      stop={jam} change={obstruct} example={!complete} questions={story?.questions??task.discussion.questions?.[lessonMarks[1]]}/>}
    <div className={'world-choices'+(caption.length>38?' is-long':'')}>
      <div>{values.map((label,c)=><span key={c} className={marks[c]===-1?'is-empty':''}>
        {c>0&&<ArrowRight/>}{label}</span>)}</div>
      {!phase&&<p aria-live="polite">{manual&&<b>教师推演&emsp;</b>}{caption}</p>}
    </div>
  </>;
}
