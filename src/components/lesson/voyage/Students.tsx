import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, Copy, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import LessonPicture from '../LessonPicture';
import { inquiryFor } from '../../../types/flowBoard';
import { pad,useVoyage,type StoryProps } from './context';
import { useTeacherCue } from './useTeacherCue';

function Clock({duration,hold=false}:{duration:number;hold?:boolean}){
  const {panel}=useVoyage();
  const [length,limit]=useState(duration);
  const [remain,tick]=useState(duration);
  const [running,go]=useState(false);
  const deadline=useRef(0);
  useEffect(()=>{
    if(!running||panel||hold)return;
    deadline.current=Date.now()+remain*1000;
    const timer=window.setInterval(()=>{
      const t=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));
      if(!t)go(false);
      tick(t);
    },250);
    return()=>window.clearInterval(timer);
    // The deadline is fixed at play/resume. Updates only change the displayed second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[running,panel,hold]);
  const reset=(n:number)=>{go(false);limit(n);tick(n);};
  const toggle=()=>{if(!remain)tick(length);go(!running);};
  const caption=running?'暂停计时':remain<length&&remain?'继续计时':'开始计时';
  useTeacherCue({layer:-1,tools:[[caption,toggle],['重置计时',()=>reset(length)]]});
  return <div className="voy-clock">
    <div className="voy-time" data-warn={remain<=10}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="45" stroke="#d0dad0" fill="none" strokeWidth="5"/>
        <circle cx="50" cy="50" r="45" stroke="currentColor" fill="none" pathLength={100} strokeWidth="5"
          strokeDasharray={(remain/length)*100+' 100'} transform="rotate(-90 50 50)"/>
      </svg>
      <strong aria-label="剩余时间">{remain?pad(Math.floor(remain/60))+':'+pad(remain%60):'时间到'}</strong>
    </div>
    <nav>{[60,120,180].map(v=><button key={v} aria-pressed={length===v} onClick={()=>reset(v)}>{v/60} 分钟</button>)}</nav>
    <div><button className="bay-action" onClick={toggle}>
      {running?<Pause/>:<Play/>}{caption}</button>
      <button onClick={()=>reset(length)} aria-label="重置计时"><RotateCcw/></button></div>
  </div>;
}

export function Workshop({lesson,pick,resolve,step}:StoryProps){
  const [prompt,reveal]=useState(false);
  const [copy,done]=useState(false);
  const card=lesson.items[step];
  const question=inquiryFor(card);
  useTeacherCue(prompt?{layer:2,next:['回到小组',()=>reveal(false)]}:{layer:-1,tools:[['用 AI 找线索',()=>reveal(true)]]});
  const clipboard=async()=>{
    try{await navigator.clipboard.writeText(question);done(true);}catch{done(false);}
  };
  return <section className="voy-page voy-lab">
    <header><div className="voy-overline">小组任务&emsp;三选一</div><h2>{lesson.title}</h2></header>
    <nav>{lesson.items.map((c,i)=><button key={i} aria-pressed={step===i}
      onClick={()=>{pick(i);reveal(false);done(false);}}><em>{pad(i+1)}</em>{c.label}</button>)}</nav>
    <article key={step}>
      <LessonPicture path={card.image!} resolve={resolve}/>
      <div className="voy-task">
        <h3>{card.heading}</h3><p>{card.detail}</p>
        <blockquote>{card.aside}</blockquote>
        <button className="voy-more" onClick={()=>reveal(!prompt)}>用 AI 找线索 <ArrowRight/></button>
      </div>
    </article>
    <aside><Clock duration={60} hold={prompt}/><p>{lesson.prompt}</p></aside>
    {prompt&&<div className="bay-shade" onClick={e=>{if(e.currentTarget===e.target)reveal(false);}}>
      <div className="bay-dialog" role="dialog" aria-label="查证任务">
        <div className="voy-overline">向 AI 提问</div><p className="voy-select">{question}</p>
        <h3>怎样确认它说得对？</h3>
        <p>打开原始网页，对照发布单位、时间和适用对象。仅凭校园配图或 AI 的回答，能得出结论吗？</p>
        <footer><button className="bay-action" onClick={()=>void clipboard()}>{copy?<Check/>:<Copy/>}{copy?'已复制':'复制问题'}</button>
          <button data-dismiss onClick={()=>reveal(false)}>回到小组</button></footer>
      </div>
    </div>}
  </section>;
}

export function Future({lesson,pick,step,resolve}:StoryProps){
  const card=lesson.items[step];
  return <>
    <LessonPicture path={lesson.art} resolve={resolve} className="voy-backdrop"/>
    <section className="voy-page voy-tomorrow">
      <h2>{lesson.title}</h2><p>{lesson.prompt}</p>
      <article key={step}>
        <div className="voy-overline">{card.aside}</div>
        <h3>{card.heading}</h3><p>{card.detail}</p>
      </article>
      <nav>{lesson.items.map((item,i)=><button key={i} aria-pressed={i===step} onClick={()=>pick(i)}>{item.label}</button>)}</nav>
    </section>
  </>;
}

export function Interview({lesson,step,pick}:StoryProps){
  const [switchSide,flip]=useState(false);
  const swap=()=>{flip(!switchSide);pick(0);};
  useTeacherCue({layer:-1,tools:[['交换角色',swap]]});
  const card=lesson.items[step];
  return <section className="voy-page voy-converse">
    <h2>{lesson.title}</h2>
    <p>{lesson.prompt}</p>
    <nav>{lesson.items.map((q,i)=><button key={i} aria-pressed={step===i} onClick={()=>pick(i)}>{pad(i+1)}&emsp;{q.label}</button>)}</nav>
    <article key={step}>
      <div className="voy-overline">{switchSide?'B 采访 A':'A 采访 B'}</div>
      <h3>{card.heading}</h3><p>{card.detail}</p>
      <blockquote>{card.aside}</blockquote>
      <button className="voy-more" onClick={swap}><ArrowLeftRight/>交换角色</button>
    </article>
    <aside><div className="voy-overline"><Timer/>访谈计时</div><Clock key={String(switchSide)} duration={120}/></aside>
  </section>;
}

export function Closing({lesson,resolve}:StoryProps){
  const {memory,jump,show}=useVoyage();
  const [recap,look]=useState(false);
  const opening=memory.results?.start;
  const result=memory.results?.interview;
  useTeacherCue(recap?{layer:2,label:'课堂回顾',next:['返回',()=>look(false)]}:
    {layer:-1,tools:[['七天计划',()=>look(true)]]});
  return <>
    <LessonPicture path={lesson.art} resolve={resolve} alt="三名大学生眺望珠江口" className="voy-backdrop"/>
    <article className="voy-covertext">
      <div className="voy-caption">{lesson.chapter}</div>
      <h2>{lesson.title}</h2><p>{lesson.prompt}</p>
      <button className="voy-more" onClick={()=>look(true)}>写下我的七天计划 <ArrowRight/></button>
    </article>
    {recap&&<div className="bay-shade">
      <article className="bay-dialog voy-final" role="dialog" aria-label="我的七天计划">
        <div className="voy-overline">{lesson.items[0].label}</div>
        <h3>{lesson.items[0].heading}</h3>
        <p>{lesson.items[0].detail}</p>
        <div className="voy-summary">
          {[opening,result].map((record,i)=><div key={i}>
            <b>{i?'现在准备做什么':'开课时想做什么'}</b>
            {record?.count?record.columns.at(-1)!.items.map((s,j)=><div key={j}>
              <span>{s}</span><i><em style={{width:record.counts.at(-1)![j]/record.count*100+'%'}}/></i>
              <b>{record.counts.at(-1)![j]}</b></div>):
              <button onClick={()=>jump(i?'voy-interview':'voy-agenda')}>{i?'回到同伴访谈':'回到开场讨论'}<ArrowRight/></button>}
          </div>)}
        </div>
        <footer><button data-dismiss onClick={()=>look(false)}>返回</button>
          <button onClick={()=>{memory.nextPoll='interview';jump('voy-interview');}}>手机提交计划</button>
          <button className="bay-action" onClick={()=>{look(false);show('menu');}}>课堂目录</button></footer>
      </article>
    </div>}
  </>;
}
