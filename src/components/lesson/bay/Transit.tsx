import { useMemo, useState } from 'react';
import { ArrowRight, Expand, Focus, Image, RotateCcw } from 'lucide-react';
import type { BayLesson, LessonAsset } from '../../../types/lesson';
import { packMediaUrl } from '../../../lib/packMediaUrl';
import BayMap from './BayMap';
import SpatialMap from './SpatialMap';
import type { Trip } from './spatial/types';
import { overviewRoutes, routes } from './estuary';

function Scale({page,step}:{page:BayLesson;step:number}) {
  const route=page.cases[step]?.route;
  if(page.page===26) {
    const points=route==='kowloon' ? ['同一车站','两地分别查验','通行'] : route==='hengqin' ?
      ['驶入车道','联合查验','放行'] : ['进入通道','两地合作查验','一次放行'];
    return <div className="geo-process">{points.map((text,i)=><span key={text}>{i>0&&<ArrowRight/>}{text}</span>)}</div>;
  }
  if(page.page===23 && !step) return <div className="geo-scale">
    {['通车前　约 2 小时','通车后　约 30 分钟'].map((s,i)=><div key={i}>
      <b>{s}</b><span><i style={{width:i?'25%':'100%'}}/></span>
    </div>)}
  </div>;
  if(page.page!==22&&page.page!==24) return null;
  return <div className="geo-scale">{page.cases.filter(v=>v.unit==='分钟').map((item,i)=>
    <div key={item.label} data-bright={i===step||route==='airAll'}>
      <b>{item.label}</b>
      <span><i style={{width:Number(item.figure)/.6+'%'}}/></span>
      <strong>{item.figure} 分</strong>
    </div>)}
  </div>;
}

export default function Transit({page,step,pick,resolve,follow,photo,paused,touring}:{
  page:BayLesson;step:number;pick:(index:number)=>void;resolve:LessonAsset;
  follow:(name:string)=>void;photo:()=>void;paused:boolean;touring:boolean;
}) {
  const [network,selectPage]=useState<number>();
  const all=network===page.page&&!touring;
  const compare=(value:boolean)=>selectPage(value?page.page:undefined);
  if(network!==undefined&&!all) selectPage(undefined);
  const [replay,repeat]=useState(0);
  const item=page.cases[step]??page.cases[0];
  const path=item.route || 'bridge';
  const state=useMemo<Trip>(()=>({type:'transit',path,step,overview:all,replay,marks:[],paused}),
    [all,path,step,replay,paused]);
  const switchTo=(name:string)=>{compare(false);follow(name);};
  return <div className="bay-transit geo-transit">
    <SpatialMap state={state} pack={resolve===packMediaUrl} onPick={switchTo} touring={touring}
      fallback={<BayMap trace={path} art={page.art} resolve={resolve} overview={all} replay={replay}
        follow={switchTo}/>}/>
    <article className="geo-readout">
      <div className="geo-context"><span/>{all?'珠江口 · 交通网络':page.short+'　/　'+page.chapter}</div>
      <h2 className={page.title.length>7?'is-long':''}>{all?'四条通道':page.title}</h2>
      {all?<div className="geo-network">
        <p>点一条通道，查看它连接了哪些地方。</p>
        {overviewRoutes.map((key,i)=><button key={key} onClick={()=>switchTo(key)}>
          <i/>{i===3?'城际接驳':routes[key].name}<ArrowRight/>
        </button>)}
      </div>:<>
        <nav className="geo-tabs" aria-label="切换观察角度">
          {page.cases.map(({label},i)=><button key={label} onClick={()=>pick(i)} aria-pressed={step===i}>{label}</button>)}
        </nav>
        <div className="geo-metric" key={page.page+'-'+step} aria-live="polite">
          <div>{item.context}</div>
          <div className={'geo-digits'+(/^\d/.test(item.figure||'')?'':' is-word')}>
            <strong>{item.figure}</strong><span>{item.unit}</span>
          </div>
          <Scale page={page} step={step}/>
          <p>{item.detail}</p>
        </div>
      </>}
    </article>
    <div className="geo-views">
      {!touring&&<button onClick={()=>compare(!all)}>{all?<Focus/>:<Expand/>}{all?'回到线路':'全网对照'}</button>}
      {!all&&<button onClick={()=>repeat(n=>n+1)}><RotateCcw/>再看一次</button>}
      {page.photo&&!all&&<button onClick={photo}><Image/>资料图</button>}
    </div>
  </div>;
}
