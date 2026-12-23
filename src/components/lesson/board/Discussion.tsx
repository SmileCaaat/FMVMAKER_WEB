import { ArrowLeft, ArrowRight, Undo2 } from 'lucide-react';
import type { FlowLesson } from '../../../types/lesson';
import { useJourney } from '../voyage/context';

type Content=NonNullable<FlowLesson['discussion']>;
const nextLabels=['追问堵点','看原话','回到湾区熔炉','追问破局','再看原话','下一处重点','回到路线'];

interface Props {
  copy:Content;
  product?:string;
  questions?:string[];
  step:number;
  example:boolean;
  stop:{index:number;open:boolean};
  change:(stop:Props['stop'])=>void;
  move:(n:number)=>void;
}

function Bottlenecks({copy,questions,product,stop,change,example}:Props) {
  return <>
    <h2>{example&&<small>示例</small>}{stop.open?'如果解决'+copy.obstacles[stop.index]+'问题，谁会受益？':(product||'要素在湾区流动')+'，可能卡在哪一步？'}</h2>
    <div className={'talk-stops'+(stop.open?' is-open':'')} role="group" aria-label="选择堵点">
      {copy.obstacles.map((word,i)=><button key={i} aria-pressed={stop.index===i}
        onClick={()=>change({index:i,open:false})}><span>{word}</span></button>)}
    </div>
    <p aria-live="polite">{questions?.[stop.index] || '怎样解决“'+copy.obstacles[stop.index]+'”上的分歧？'}</p>
  </>;
}

export function Discussion(props:Props) {
  const journey=useJourney();
  const {step,copy,move,stop,change}=props;
  const focus=step===2 ? 1 : step===5 ? 3 : step===6 ? 5 : -1;
  const quote=copy.quote;
  const text=(i:number)=><span className={focus===i?'lit':''}>{quote[i]}</span>;
  const next=()=>move(step===6 ? 0 : step+1);
  return <>
    <section className={'world-talk phase-'+step} key={step} aria-live="polite" aria-label="战略支点讨论">
      {step===3?<Bottlenecks {...props}/>:
      focus===-1?<button className="talk-question" onClick={next}>
        {step===1 ? copy.question : copy.challenge}
      </button>:<article className="talk-quote" onClick={next}>
        <blockquote>
          <div>{text(0)}</div>
          <div>{text(1)}</div>
          <div>{text(2)}{text(3)}{text(4)}</div>
          <div>{text(5)}{text(6)}</div>
        </blockquote>
        <p>——{copy.speaker}</p>
      </article>}
    </section>
    <nav className="bay-foot talk-controls" aria-label="讨论操作">
      <button onClick={()=>move(0)}><Undo2/>回到互动</button>
      {!!journey?.page.voyage?.originals?.length&&<button onClick={()=>journey.show('source')}>原稿</button>}
      {step===3&&!journey&&<button className="toggle-flow" onClick={()=>change({...stop,open:!stop.open})}>
        {stop.open?'再次设堵':'模拟疏通'}</button>}
      <span className="bay-spacer"/>
      <button onClick={()=>move(step-1)}><ArrowLeft/>上一步</button>
      <button className="bay-action" onClick={next}>{journey&&step===3?'如果全部统一？':nextLabels[step]}<ArrowRight/></button>
    </nav>
  </>;
}
