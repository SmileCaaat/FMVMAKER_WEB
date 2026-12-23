import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Compass, Focus, Minus, Navigation, Orbit, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import type { Flight, MapAction, ReliefFactory, SpatialView, Trip } from './spatial/types';
import { routes } from './estuary';

let factory:Promise<ReliefFactory> | undefined;
function getFactory(pack:boolean) {
  if (!factory) {
    factory=new Promise<ReliefFactory>((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=pack?'./bay-scene.js':'/pack-template/bay-scene.js';
      script.onload=()=>{
        const api=(window as Window & {ChixinEstuary?:{mount:ReliefFactory}}).ChixinEstuary;
        if(api?.mount) resolve(api.mount); else reject(new Error('缺少地图模块'));
      };
      script.onerror=()=>reject(new Error('地图脚本不可用'));
      document.head.appendChild(script);
    }).catch(e=>{factory=undefined;throw e;});
  }
  return factory;
}

const buttons=[
  ['in','放大',Plus],['out','缩小',Minus],['orbit','环绕',Orbit],['flat','俯视',Compass],['home','复位',Focus],
] as const;

interface Props {
  state:Trip;
  pack:boolean;
  onPick:(name:string)=>void;
  fallback:ReactNode;
  entries?:string[];
  touring?:boolean;
  initialOrbit?:boolean;
}

export default function SpatialMap({state,pack,onPick,fallback,entries,touring,initialOrbit}:Props) {
  const stage=useRef<HTMLDivElement>(null),api=useRef<SpatialView | undefined>(undefined);
  const current=useRef(state);
  const [tags,update]=useState<MapAction[]>([]);
  const [failed,offline]=useState(false);
  const [loaded,ready]=useState(false);
  const [flight,fly]=useState<Flight>();
  useEffect(()=>{
    current.current=state;
    api.current?.update(state);
  },[state]);
  useEffect(()=>{
    if (failed) return;
    let closed=false;
    void getFactory(pack).then(async mount=>{
      if(closed||!stage.current) return;
      const client=await mount(stage.current,current.current,
        list=>{if(!closed) update(list);},()=>{if(!closed) offline(true);},
        f=>{if(!closed) fly(f);});
      if (closed) client.destroy();
      else {
        api.current=client;
        client.update(current.current);
        if(initialOrbit&&!matchMedia('(prefers-reduced-motion: reduce)').matches) client.control('orbit');
        ready(true);
      }
    }).catch(e=>{if(!closed) {console.warn('湾区地形转入平面模式',e);offline(true);}});
    return ()=>{closed=true;api.current?.destroy();api.current=undefined;};
  },[pack,failed,initialOrbit]);
  useEffect(()=>{if(touring) api.current?.control('home');},[touring]);

  if (failed) return <div className="geo-fallback">{fallback}
    <button className="geo-retry" onClick={()=>{ready(false);offline(false);}}><RotateCcw/>重新加载三维</button>
  </div>;
  function choose(action:string) {
    if (action==='closer'||action.startsWith('focus-')) api.current?.control('focus',action);
    else onPick(action);
  }
  return <div className={'geo-map is-'+state.type} ref={stage} aria-label="珠江口三维教学地图">
    <canvas aria-label="拖动旋转地图，滚轮缩放，双击复位"/>
    <div className="geo-shade"/>
    {!loaded && <div className="geo-loader">正在展开珠江口地形</div>}
    <div className="geo-tags">
      {tags.map(tag=>{
        const active=tag.active;
        const caption=(tag.style==='gate'?entries?.[Number(tag.label)] : tag.label) ?? tag.label;
        const [label,sub]=caption.split('\n');
        return <div key={tag.key} data-map-tag={tag.key} className={'geo-tag is-'+tag.style+(active?' is-on':'')}
          style={{'--tag':tag.tint} as CSSProperties}>
          <i/>
          {tag.action ? <button onClick={()=>choose(tag.action!)} aria-label={caption.replaceAll('\n','')}
            aria-pressed={active} title={tag.action==='closer'?'放大查看':undefined}>
            <span>{label}</span>{sub && <em>{sub}</em>}
          </button> : <b>{label}</b>}
        </div>;
      })}
    </div>
    {!touring && !state.overview && !!routes[state.path]?.line.length && <div className="geo-flight">
      <button onClick={()=>api.current?.control('fly')}>
        {!flight?<><Navigation/>沿线飞行</>:flight.playing?<><Pause/>暂停飞行</>:flight.progress===1?
          <><RotateCcw/>重新飞行</>:<><Play/>继续飞行</>}
      </button>
      {flight&&<>
        <input aria-label="沿线位置" type="range" min="0" max="1000" step="1" value={Math.round(flight.progress*1000)}
          onChange={e=>api.current?.control('seek',Number(e.target.value)/1000)}/>
        <button onClick={()=>api.current?.control('home')} aria-label="结束飞行"><X/></button>
      </>}
    </div>}
    <div className="geo-tools" aria-label="镜头控制">
      {buttons.map(([key,name,Icon])=><button key={key} data-camera={key}
        onClick={()=>api.current?.control(key)} title={name} aria-label={name}>
        <Icon/>{['orbit','home'].includes(key)?name:''}
      </button>)}
    </div>
    <div className="geo-compass" aria-hidden="true"><div><b>N</b><span/></div></div>
  </div>;
}
