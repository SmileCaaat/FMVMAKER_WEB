import { ArrowRight, RotateCcw, Undo2, X } from 'lucide-react';
import type { FlowLesson } from '../../../types/lesson';
import type { Submission } from '../../../types/flowBoard';
import { useJourney } from '../voyage/context';

export function SideBySide({task,entries,pick,close}:{
  task:FlowLesson;entries:Submission[];pick:(i:number)=>void;close:()=>void;
}) {
  return <section className="exchange exchange-pair" role="dialog" aria-label="两条路线对照">
    <button aria-label="回到地图" className="exchange-close" onClick={close}><X/></button>
    <h2>两条路线，湾区分别起了什么作用？</h2>
    <div className="pair-routes">
      {entries.map(({number,choice},i)=>{
        const [source,gate]=choice.route;
        const scenario=task.scenarios?.[source]?.[gate];
        const route=choice.route.map((index,c)=>task.columns[c].items[index].replace('\n',c===1?' · ':''));
        return <button key={number} onClick={()=>pick(i)}>
          <small>{String(number).padStart(2,'0')} 号作品 <ArrowRight/></small>
          <strong>{route[0]}</strong>
          <span>{route[1]}</span>
          <b>{task.lotus&&scenario?'示例 · ':''}{scenario?.product||task.discussion?.hub}</b>
          <span>{scenario?.action}</span>
          <strong>{route[2]}</strong>
          {choice.note&&<p>{choice.note}</p>}
        </button>;
      })}
    </div>
  </section>;
}

export default function Exchange({task,marks,close,overview,switchView,replay,discuss}:{
  task:FlowLesson;marks:number[];close:()=>void;overview:boolean;
  switchView? :()=>void;replay:()=>void;discuss:()=>void;
}) {
  const journey=useJourney();
  const scenario=task.scenarios?.[marks[0]]?.[marks[1]];
  return <section className="exchange basin-explain" role="dialog" aria-label="湾区熔炉">
    <h2>为什么说大湾区是战略支点？</h2>
    <p>{overview||!scenario?'各类要素在湾区汇聚，经过跨城协作，把产品和服务带向不同市场。':
      <>{scenario.action}，让<b>{scenario.product}</b>走向{task.columns[2].items[marks[2]].replace('\n','')}。</>}</p>
    <nav className="bay-foot" aria-label="熔炉演示">
      <button onClick={close}><Undo2/>回到地图</button>
      {!!journey?.page.voyage?.originals?.length&&<button onClick={()=>journey.show('source')}>原稿</button>}
      <button onClick={replay}><RotateCcw/>再演示</button>
      {switchView&&<button onClick={switchView}>{overview?'看这条路线':'看全湾汇流'}</button>}
      <span className="bay-spacer"/>
      <button className="bay-action" onClick={discuss}>追问堵点<ArrowRight/></button>
    </nav>
  </section>;
}
