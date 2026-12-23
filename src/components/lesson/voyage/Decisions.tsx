import { useState } from 'react';
import { ArrowRight, Check, CircleHelp, RotateCcw } from 'lucide-react';
import LessonPicture from '../LessonPicture';
import Basin from '../board/Basin';
import { GoldMarkets } from './Geography';
import { pad, useVoyage, type StoryProps } from './context';
import { useTeacherCue } from './useTeacherCue';

const cases=[
  ['保留两地各自的管理职责','列一份共同认可的材料清单，明确双方分别负责哪一项。'],
  ['保留各地对质量的要求','先比对技术指标，再商量哪些检测结果可以互认。'],
  ['保留各自的查验职责','提前核对所需文件，试着把重复申报改为一次提交。'],
  ['保留各自使用的货币','先约定计价货币、结算时间和汇率风险由谁承担。']
];
export function Decision({lesson,step,pick,resolve}:StoryProps){
  const {route,memory,host,jump,next}=useVoyage();
  const [selection,set]=useState(memory.decision??0);
  const [again,replay]=useState(0);
  const [showProblem,problem]=useState(false);
  const index=memory.obstacle??0;
  const marks=route?.example.map((value,i)=>(memory.route?.[i]??-1)>=0?memory.route![i]:value)??[0,3,2];
  const story=route?.scenarios?.[marks[0]]?.[marks[1]];
  const talk=route?.discussion;
  const option=lesson.items[Math.max(0,selection)];
  const counts=host?.screen.counts?.[0];
  const title=talk?.obstacles[index]||'制度';
  const choose=(i:number)=>{memory.decision=i;set(i);pick(1);};
  const [keep,solution]=cases[index]||cases[0];
  const cues=[
    [talk?.challenge||'那要怎么破局？','请学生说出一个值得保留的差异，再说出一个需要接起来的环节。','再看原话'],
    ['国际上没有先例','三地各有优势。问学生，能不能直接照搬另一个湾区的做法？','下一处重点'],
    ['要大胆闯、大胆试','请一位同学选出可以先试的一步。两地各自需要负责什么？','回到项目'],
    [keep,'回到'+(story?.product||'刚才的项目')+'。等学生提出办法后再疏通。可供追问的例子是“'+solution.replace(/。$/,'')+'”。','试着疏通'],
    ['这一步，双方可以怎样配合？','请学生说出刚才的方案保留了什么，减少了谁的重复劳动。这是课堂推演，下一步用沪港黄金交易的实际做法来检验。',lesson.next]
  ];
  const cue=cues[step-2];
  useTeacherCue(!cue?{layer:-1,tools:lesson.items.map((q,i)=>[q.label,()=>choose(i),step===1&&selection===i])}:{
    layer:1,title:cue[0],label:step<5?'追问破局':title+'堵点',guide:cue[1],
    back:()=>pick(step-1),next:[cue[2],()=>step===6?next():pick(step+1)],
    tools:step===6?[['再次设堵',()=>pick(5)],['重看疏通',()=>replay(again+1)]]:[]
  });
  if(step>=5&&route){
    const open=step===6;
    return <div className="voy-reconnect flow-world geo-dark">
      <Basin task={route} resolve={resolve} marks={marks} replay={again} detail overview={false} hidden={false}
        stop={{open,index,label:title}} inspect={()=>{}} explore={()=>{}} onGate={()=>{}}/>
      <div className="voy-unlock">
        <div className="voy-caption">回到{memory.selected?memory.selected+' 号作品':'刚才的项目'}&emsp; /&emsp; {title}</div>
        <h2>{open?'这一步，双方可以怎样配合？':keep}</h2>
        <p>{open?solution:story?.questions?.[index]||talk?.questions?.[marks[1]]?.[index]}</p>
      </div>
      {open&&<div className="voy-bridge-again">
        <button onClick={()=>pick(5)}>再次设堵</button>
        <button onClick={()=>replay(again+1)}><RotateCcw/>重看疏通</button>
      </div>}
    </div>;
  }
  if(step===2)return <button className="voy-challenge" onClick={()=>pick(3)}>
    <small>保留各自优势，还想把事情办成</small><strong>{talk?.challenge||'那要怎么破局？'}</strong>
    <span>再看原话 <ArrowRight/></span></button>;
  if(step>=3&&talk)return <article className="voy-quote" onClick={()=>pick(step===3?4:5)}>
    <div className="voy-caption">{step===3?'有没有现成的答案？':'从哪里开始试？'}</div>
    <blockquote>{talk.quote.map((s,i)=><span key={i} data-lit={i===(step===3?3:5)}>{s}{[1,4].includes(i)&&<br/>}</span>)}</blockquote>
    <p>{talk.speaker}</p>
  </article>;
  return <section className="voy-page voy-decide">
    <LessonPicture path={lesson.art} resolve={resolve} className="voy-backdrop"/>
    <div><div className="voy-overline">课堂假设&emsp; /&emsp; {title}堵点</div>
      <h2>{lesson.title}</h2>
      <p>{lesson.prompt}</p>
      <nav>{lesson.items.map((q,i)=><button key={i} aria-pressed={step===1&&selection===i} onClick={()=>choose(i)}>
        <em>{'ABC'[i]}</em>{q.label}
        {counts&&host?.screen.count?<small>{counts[i]} 票</small>:<ArrowRight/>}
      </button>)}</nav>
    </div>
    <aside aria-live="polite">
      {step===1?<article key={selection}>
        <div className="voy-overline">{option.aside}</div>
        <h3>{option.heading}</h3>
        <p>{option.detail}</p>
        <button onClick={()=>pick(0)}><RotateCcw/>换一个做法</button>
      </article>:<article>
        <div className="voy-overline">{memory.selected?memory.selected+' 号作品':'回到刚才的项目'}</div>
        <h3>{story?.product??'两地合作'}</h3>
        <p>{showProblem?keep:story?.questions?.[index]||'为什么要保留这些差异？'}</p>
        <button onClick={()=>problem(!showProblem)}><CircleHelp/>{showProblem?'回看困难':'想一想要保留什么'}</button>
      </article>}
      <button onClick={()=>{memory.phase=3;jump('bay-09');}}>回到湾区看堵点 <ArrowRight/></button>
    </aside>
  </section>;
}

export function Gold({lesson,step,resolve,pick}:StoryProps){
  const [guess,answer]=useState<number>();
  if(step===4)return <GoldMarkets back={()=>pick(3)}/>;
  const current=lesson.items[step];
  return <>
    <LessonPicture path={lesson.art} resolve={resolve} className="voy-backdrop"/>
    <section className="voy-page voy-bullion">
      <div className="voy-overline">沪港合作&emsp; /&emsp; 黄金交易</div>
      <h2>{lesson.title}</h2>
      <article key={step}><h3>{current.heading}</h3><p>{current.detail}</p></article>
      {step===0?<div className="voy-guess">{['只能在上海','也可以在香港'].map((v,i)=>
        <button key={i} onClick={()=>{answer(i);pick(1);}}>{v}<ArrowRight/></button>)}</div>:
        <p className="voy-advice">{step===1&&guess!==undefined?
          (guess?'你的猜想需要一份支持香港交割的合约。':'先看合约。交易平台和交割仓库可以设在不同地方。'):
          step===2?'交割，就是按合约约定交付实物。':step===3?'你能用这个例子解释“战略支点”吗？':'香港的仓库，怎样接入上海的交易平台？'}</p>}
      <nav>{lesson.items.map((v,i)=><button key={i} onClick={()=>pick(i)} aria-pressed={step===i} data-seen={step>=i}>
        <span>{pad(i+1)}&emsp;{step>=i?v.aside:v.label}</span><i/></button>)}</nav>
    </section>
  </>;
}

export function Links({lesson,step,pick,resolve}:StoryProps) {
  const [removed,take]=useState<number[]>([]);
  const toggle=(i:number)=>{take(removed.includes(i)?removed.filter(n=>n!==i):[...removed,i]);pick(i);};
  const current=lesson.items[step],off=removed.includes(step);
  const reached=removed.length?Math.min(...removed):3;
  return <section className="voy-page voy-layers">
    <article>
      <h2>{lesson.title}</h2><p>{lesson.prompt}</p>
      <div className="voy-switches">
        {lesson.items.map((q,i)=><div key={i} data-active={i===step}>
          <button onClick={()=>pick(i)}><b>{pad(i+1)}</b>{q.label}<span>{q.heading}</span></button>
          <button role="switch" aria-checked={!removed.includes(i)} aria-label={q.label} onClick={()=>toggle(i)}><i/></button>
        </div>)}
      </div>
      <button className="voy-more" onClick={()=>take([])}><RotateCcw/>恢复全部条件</button>
    </article>
    <figure data-off={off}>
      <LessonPicture path={lesson.art} resolve={resolve}/>
      <div className="voy-journeyline">{['出发','抵达珠海','参与项目','扎根生活'].map((v,i)=>
        <button key={i} data-lit={i<=reached} onClick={()=>pick(Math.max(i-1,0))}>
          <i>{i<=reached&&<Check/>}</i><span>{v}</span>
        </button>)}</div>
      <figcaption key={String(off)+step}><h3>{off?'少了'+current.label:current.heading}</h3>
        <p>{off?current.aside:current.detail}</p>
        <button onClick={()=>toggle(step)}>{off?'恢复':'试着关掉'}{current.label}<ArrowRight/></button>
      </figcaption>
    </figure>
  </section>;
}
