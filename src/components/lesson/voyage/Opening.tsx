import { useState } from 'react';
import { ArrowDownWideNarrow, ArrowRight, Check, ChevronRight, Eye, Play, RotateCcw } from 'lucide-react';
import LessonPicture from '../LessonPicture';
import { pad, useVoyage,type StoryProps } from './context';
import { useTeacherCue } from './useTeacherCue';
import type { CueAction } from '../../../hooks/teacherLink';

export function Cover({lesson,resolve}:StoryProps) {
  const [first,...title]=lesson.title.split('\n');
  return <>
    <LessonPicture path={lesson.art} resolve={resolve} className="voy-backdrop" alt="珠江口的跨海桥前，中华白海豚跃出海面"/>
    <article className="voy-covertext">
      <div className="voy-caption">{lesson.chapter}&emsp; {lesson.items[0].label}</div>
      <h2>{first}<span>{title.join('')}</span></h2>
      <p>{lesson.prompt}</p>
    </article>
  </>;
}
export function Agenda({lesson,resolve}:StoryProps){
  const {jump}=useVoyage();
  return <>
    <LessonPicture path={lesson.art} resolve={resolve} className="voy-backdrop"/>
    <article className="voy-outline">
      <h2>{lesson.title}</h2>
      <p>{lesson.prompt}</p>
      {lesson.items.map((item,i)=><button onClick={()=>jump(item.target)} key={i}>
        <em>{pad(i+1)}</em><span><strong>{item.heading}</strong>{item.detail}</span><ChevronRight/>
      </button>)}
    </article>
  </>;
}
export function Archive({lesson,step,pick,resolve}:StoryProps){
  const {show}=useVoyage();
  const [guesses,guess]=useState<Record<number,number>>({});
  const index=Math.floor(step/2),card=lesson.items[index],end=index===4;
  const reveal=step%2===1||end;
  useTeacherCue({layer:-1,tools:lesson.items.map((q,i)=>[q.label,()=>pick(i*2),i===index])});
  return <section className={'voy-page voy-album'+(end?' is-end':'')}>
    <figure>
      {end?lesson.items.slice(0,4).map((f,j)=><button key={j} onClick={()=>pick(2*j+1)}>
        <LessonPicture path={f.image!} resolve={resolve} alt={f.label}/></button>):
        <LessonPicture key={index} path={card.image!} resolve={resolve} alt={card.label}/>}
      {!end&&<figcaption>{pad(index+1)}&emsp;/&emsp;04</figcaption>}
    </figure>
    <div className="voy-archive-copy" key={step}>
      <div className="voy-overline">{card.label}</div>
      <h2>{reveal?card.heading:card.aside}</h2>
      {reveal?<><p>{card.detail}</p>
        {guesses[index]!=null&&<div className="voy-answer">
          {guesses[index]===card.answer?<><Check/>猜对了</>:'你的选择是'+card.pair?.split('|')[guesses[index]]+'，再看看照片中的线索。'}</div>}
        {(index===3||end)&&lesson.voyage.film?<button className="voy-more" title={lesson.voyage.film.title+'（V）'}
          onClick={()=>show('cinema')}><Play fill="currentColor"/>{lesson.voyage.film.cues.length?'看短片《'+lesson.voyage.film.title+'》':'播放视频 · 05:00'}</button>:
          <button className="voy-more" onClick={()=>pick(step-1)}><RotateCcw/>再猜一次</button>}
        </>:<div className="voy-options">{card.pair!.split('|').map((v,i)=><button key={i}
          onClick={()=>{guess(prev=>({...prev,[index]:i}));pick(step+1);}}>
          <b>{'ABC'[i]}</b>{v}<ArrowRight/></button>)}</div>}
    </div>
    <nav>{lesson.items.map((c,i)=><button aria-pressed={i===index} key={i} onClick={()=>pick(2*i)}>
      {guesses[i]!=null&&<Check/>}{c.label}</button>)}</nav>
  </section>;
}

const names=['粤港澳','东京','纽约','旧金山'];
const clusters=['深圳、香港、广州','东京、横滨','纽约市','圣何塞、旧金山'];
const shares=[['国土面积','不到 1%',.009],['人口','约 6%',.06],['经济总量','约 1/9',1/9]] as const;
export function Chart({lesson,step,pick}:StoryProps) {
  const [metric,select]=useState(2);
  const [sorted,sort]=useState(false);
  const [tip,reveal]=useState(true);
  const active=step===3?metric:Math.max(0,step-1);
  const current=lesson.items[active];
  const data=current.values!;
  const max=Math.max(1,...data);
  const ranking=active===0;
  const order=sorted?[0,1,2,3].sort((a,b)=>ranking?data[a]-data[b]:data[b]-data[a]):[0,1,2,3];
  const set=(i:number)=>{select(i);pick(i<2?i+1:3);reveal(true);};
  useTeacherCue(step?{layer:-1,tools:[
    [tip?'先猜结果':'公布结果',()=>reveal(!tip)],[sorted?'固定顺序':'按数值排序',()=>sort(!sorted)],
    ...lesson.items.map((item,i):CueAction=>[item.label,()=>set(i),i===active])]}:undefined);
  if(!step)return <section className="voy-page voy-scale">
    <div className="voy-stat">
      <div className="voy-overline">2025 年&emsp;粤港澳大湾区</div>
      <h2>超过 <em>8,700</em> 万人</h2>
      <p>每个人都是其中一员。<br/>这片区域在全国占多大分量？</p>
      <strong>约 15.3 万亿元</strong><span>经济总量</span>
    </div>
    <div className="voy-concentric">
      <svg viewBox="0 0 460 460" aria-hidden="true">
        {shares.map((s,i)=><g key={i} transform="rotate(-90 230 230)">
          <circle cx="230" cy="230" r={206-i*38} stroke="#dae3d9" fill="none" strokeWidth="26"/>
          <circle cx="230" cy="230" r={206-i*38} stroke={['#428897','#135c58','#be532e'][i]} strokeWidth="26"
            fill="none" pathLength="100" strokeDasharray={s[2]*100+' 100'}/>
        </g>)}
      </svg>
      <div>占全国的比重</div>
      <ul>{shares.map(([name,ratio],i)=><li key={i}>{name}<strong>{ratio}</strong></li>)}</ul>
    </div>
  </section>;
  return <section className="voy-page voy-dataview">
    <header><h2>{lesson.title}</h2>
      <button onClick={()=>pick(0)}>回看全国占比</button>
      <button onClick={()=>sort(!sorted)} aria-pressed={sorted}><ArrowDownWideNarrow/>{sorted?'固定顺序':'按数值排序'}</button>
      <button onClick={()=>reveal(!tip)}><Eye/>{tip?'先猜结果':'公布结果'}</button>
    </header>
    <nav>{lesson.items.map((v,i)=><button key={i} onClick={()=>set(i)} aria-pressed={i===active}>{v.label}</button>)}</nav>
    <div className="voy-chart-data">
      <article>
        <div className="voy-overline">{current.heading}&emsp;{ranking?'': '约数，单位为'+current.aside}</div>
        <div className={'voy-bars'+(ranking?' is-rank':'')} data-reveal={tip}>
          {data.map((v,i)=><div key={i} data-main={!i} style={{transform:'translateY('+((tip?order.indexOf(i):i)*100)+'%)'}}>
            <span>{names[i]}</span>
            {ranking?<i>{clusters[i]}</i>:<i><em style={{width:(tip?v/max:0)*100+'%'}}/></i>}
            <b>{tip?(ranking?'第 '+v+' 位':v.toLocaleString('zh-CN')):'？'}</b>
          </div>)}
        </div>
      </article>
      <aside key={active}><span>{tip?'对照看看':'先做预测'}</span>
        <h3>{tip?current.detail:'换成这个指标，哪个湾区会排在前面？'}</h3>
        {tip&&<p>{ranking?'比较的是创新集群。集群覆盖的城市范围与湾区范围有差别。':'这组课件估算值用于观察量级。各地区统计范围和年份有差别。'}</p>}
      </aside>
    </div>
  </section>;
}

export function Review({lesson,step,pick}:StoryProps){
  const index=Math.floor(step/2);
  const revealed=!!(step%2);
  const [answers,choose]=useState<Record<number,number>>({});
  const card=lesson.items[index];
  const count=lesson.items.filter((q,i)=>answers[i]===q.answer).length;
  const vote=(i:number)=>{choose({...answers,[index]:i});pick(2*index+1);};
  useTeacherCue(!revealed?{layer:-1,tools:card.aside!.split('|').map((_,i)=>['ABC'[i],()=>vote(i)])}:undefined);
  return <section className="voy-page voy-retrieval">
    <aside><div className="voy-overline">第一章回顾</div><h2>{lesson.title}</h2>
      <div>{lesson.items.map((q,i)=><button key={i} onClick={()=>pick(2*i)} aria-pressed={i===index}>
        <em>{pad(i+1)}</em>{q.label}{answers[i]===q.answer&&<Check/>}</button>)}</div>
      <p>已答对&emsp;{count} / {lesson.items.length}</p>
    </aside>
    <article key={index}>
      <h3>{card.heading}</h3>
      <div className="voy-options">{card.aside!.split('|').map((s,i)=><button key={i}
        data-right={revealed&&i===card.answer} data-wrong={revealed&&i===answers[index]&&i!==card.answer}
        onClick={()=>vote(i)}><b>{'ABC'[i]}</b>{s}
        {revealed&&i===card.answer?<Check/>:<ArrowRight/>}</button>)}</div>
      {revealed&&<p>{answers[index]!==undefined&&answers[index]!==card.answer?'再想一想。':''}{card.detail}</p>}
    </article>
  </section>;
}
