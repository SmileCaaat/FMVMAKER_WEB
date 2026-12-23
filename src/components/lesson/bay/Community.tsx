import { useState } from 'react';
import { ArrowRight, Check, Image as Photo, Search, Waves } from 'lucide-react';
import type { BayLesson, LessonAsset } from '../../../types/lesson';
import LessonPicture from '../LessonPicture';
import { useTeacherCue } from '../voyage/useTeacherCue';

export function MatchRules({page, solved, setSolved}: {
  page: BayLesson; solved: number[]; setSolved: (value: number[]) => void;
}) {
  const [selected, choose] = useState(0);
  const [attempt, match] = useState(-1);
  const current = page.cases[selected] || page.cases[0];
  const hint = page.cases[attempt];
  const correct = solved.includes(selected);
  const order = page.cases.map((_,i) => (i+2) % page.cases.length);
  const done = solved.length === page.cases.length;
  function pick(i: number) {
    choose(i); match(-1);
  }
  function answer(i: number) {
    match(i);
    if (i === selected && !correct) setSolved([...solved, i]);
  }
  const next=()=>pick(page.cases.findIndex((_,i)=>!solved.includes(i)));
  useTeacherCue({layer:-1,tools:correct?(done?[]:[['下一道题',next]]):
    order.map(i=>[page.cases[i].match||page.cases[i].label,()=>answer(i),attempt===i])});
  return <section className="bay-main bay-match">
    <header>
      <div><h2>{page.title}</h2><p>{page.prompt}</p></div>
      <span>已配对&emsp;<b>{solved.length}</b> / {page.cases.length}</span>
    </header>
    <div className="bay-puzzle">
      <nav aria-label="选择难题">
        {page.cases.map(({label},i) => <button key={label} onClick={() => pick(i)} aria-pressed={i === selected}>
          <b>{solved.includes(i) ? <Check/> : '0'+(i+1)}</b>{label}<ArrowRight/></button>)}
      </nav>
      <article key={selected} aria-live="polite">
        <span>{current.label}</span>
        <h3>{current.heading}</h3>
        {correct ? <>
          <strong>{current.match}</strong><p>{current.detail}</p>
          {!done && <button onClick={next}>下一道题 <ArrowRight/></button>}
        </> : hint ? <p className="bay-retry">这项安排主要解决“{hint.label}”的问题。再试一次。</p>
          : <p>讨论一下，右边哪项安排能解决这个问题？</p>}
      </article>
      <nav aria-label="选择制度">
        {order.map(i => <button key={i} className={solved.includes(i) ? 'is-solved' : ''}
          aria-pressed={correct && selected === i} disabled={correct} onClick={() => answer(i)}>
          {page.cases[i].match}{solved.includes(i) ? <Check/> : <span/>}
        </button>)}
      </nav>
    </div>
    {done && <div className="bay-match-credit">五项配对已完成。回想你的路线，还需要哪项规则配合？</div>}
  </section>;
}

interface StoryProps {
  page: BayLesson;
  step: number;
  select: (n:number) => void;
  resolve: LessonAsset;
  open: () => void;
}

export function Dragon({page, step, select, resolve, open}: StoryProps) {
  const item = page.cases[step];
  return <section className="bay-main bay-story">
    <figure className="bay-story-art">
      <LessonPicture resolve={resolve} path={page.art} alt="叠滘龙船入弯情境插画"/>
    </figure>
    <article>
      <div className="bay-report-head">
        <div className="bay-kicker"><Waves/>湾区青年故事</div>
        <button onClick={open}><Photo/>看报道</button>
      </div>
      <h2>{page.title}</h2>
      <nav aria-label="故事线索">
        {page.cases.map(({label},i) => <button key={label} onClick={() => select(i)}
          className={i <= step ? 'is-reached' : ''} aria-pressed={step === i}>
          <i/>{i <= step ? label : '线索 '+(i+1)}</button>)}
      </nav>
      <div key={step} className="bay-story-body">
        <span>{item.context}</span><h3>{item.heading}</h3>
        <p>{item.detail}</p>
      </div>
    </article>
  </section>;
}

export function Volunteers({page,step,select,resolve,open,mascot}: StoryProps & {mascot: () => void}) {
  const item = page.cases[step];
  const number = (figure?:string) => Number(figure?.replaceAll(',','')) || 0;
  const max = Math.max(1,...page.cases.map(c => number(c.figure)));
  return <section className="bay-main bay-games">
    <div className="bay-roster">
      <div className="bay-kicker">第十五届全国运动会</div>
      <h2>{page.title}</h2>
      <p>粤港澳三地首次联合承办全运会。选一个赛区，试着接下一项志愿任务。</p>
      <div className="bay-bars">
        {page.cases.map(({label,figure,unit},i) => <button key={label} aria-pressed={i===step} onClick={() => select(i)}>
          <b>{label}</b><span><i style={{width: 100*number(figure)/max + '%'}}/></span><strong>{figure}<em>{unit}</em></strong>
        </button>)}
      </div>
    </div>
    <aside>
      <div className="bay-event">
        <LessonPicture path={page.art} resolve={resolve} alt="十五运会赛场上的喜洋洋和乐融融"/>
        <button onClick={mascot}><Search/>认识吉祥物</button>
        <button onClick={open}><Photo/>赛场花絮</button>
      </div>
      <section key={step}>
        <span>{item.label}赛区&emsp;情境任务</span>
        <h3>{item.heading}</h3>
        <p>{item.detail}</p>
      </section>
    </aside>
  </section>;
}
