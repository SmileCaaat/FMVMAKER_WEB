import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import Channels from './Channels';
import { at, callout, exits, join, network, plan, type Stroke } from './streams';

export interface Stop { index:number; open:boolean; label:string }
type Run = { road:Stroke; from:number; to:number; start:number; ms:number; queue?:boolean; peer?:boolean };

function heading(a:number,previous:number){
  return a+360*Math.round((previous-a)/360);
}

// Animate only transform and opacity on a few small composited elements. No
// React frame loop, canvas clearing, SVG filters or per-frame geometry reads.
function Packets({runs}:{runs:Run[]}) {
  const group=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=group.current;
    if(!root) return;
    const frame=root.parentElement!;
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const size=()=>{root.style.transform='scale('+(frame.clientWidth/1440)+')';};
    const resize=new ResizeObserver(size);
    size();resize.observe(frame);
    let animations:Animation[]=[];
    const start=()=>{
      for (const a of animations) a.cancel();
      animations=[];
      runs.forEach(({road,from,to,start,ms,queue},i)=>{
        const bit=root.children[i] as HTMLElement;
        const frames:Keyframe[]=[];
        let last=0;
        for(let j=0;j<=48;j++){
          const f=j/48;
          const travel=queue?1-Math.pow(1-f,1.56):f;
          const {x,y,angle}=at(road,from+(to-from)*travel);
          last=heading(angle,last);
          const opacity=queue?Math.min(1,12*f):Math.min(1,from>0?1:12*f,12*(1-f));
          frames.push({transform:'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) rotate('+last.toFixed(2)+'deg)',opacity});
        }
        const end=frames[frames.length-1];
        bit.style.transform=String(end.transform);
        bit.style.opacity=String(end.opacity);
        if(!media.matches) animations.push(bit.animate(frames,{duration:ms,delay:start,fill:'backwards'}));
      });
    };
    start();media.addEventListener('change',start);
    return ()=>{resize.disconnect();media.removeEventListener('change',start);animations.forEach(a=>a.cancel());};
  },[runs]);
  return <div className="stream-packets" ref={group} aria-hidden="true">{runs.map((d,i)=>
    <i key={i} className={d.queue?'is-queue':d.peer?'is-peer':''}/>)}</div>;
}

const flow=(road:Stroke,start:number,ms:number,peer=false):Run=>({road,start,ms,from:0,to:road.size,peer});

export default function StreamLayer({marks,stop,overview,replay}:{
  marks:number[];stop?:Stop;overview:boolean;replay:number
}) {
  const [source,gate,target]=marks;
  const blocked=!!stop&&!stop.open,opening=!!stop?.open;
  const active=source>=0&&gate>=0;
  const full=active&&target>=0;
  const signature=marks.join('.')+'/'+(stop?.index??'')+'/'+opening+'/'+overview+'/'+replay;
  const layout=useMemo(
    ()=>plan([Math.max(0,source),Math.max(0,gate),Math.max(0,target)]),[source,gate,target]);
  const {route,inlet,inside,outlet,gates,support}=layout;
  const stopAt=gates[stop?.index??0];
  const lock=at(route,stopAt);
  const [dx,dy]=blocked?callout(route,stopAt):[0,0];
  const runs=useMemo<Run[]>(()=>{
    if(overview) return [
      ...network.map((s,i)=>flow(s,80*i,2130-i*80,true)),
      ...network.map((s,i)=>flow(s,825+70*i,2050-i*70,true)),
      ...exits.map((s,i)=>flow(s,2220+i*45,1330)),
      ...exits.map((s,i)=>flow(s,2980+i*40,1260)),
    ];
    if(!active)return [];
    if(blocked || opening) {
      const spacing=Math.min(20,stopAt/8.3);
      return Array.from({length:6},(_,i)=>{
        const place=stopAt-20-i*spacing;
        if (opening) return {road:route,start:i*175,ms:Math.round((route.size-place)*1.9+465),from:place,to:route.size};
        return {road:route,start:i*236,ms:1420,from:0,to:place,queue:true};
      });
    }
    if(!full)return [flow(inlet,0,900)];
    const toBay=join(inlet,inside);
    return [
      ...[0,390,780].map(t=>flow(toBay,t,1930)),
      ...support.map((road,i)=>flow(road,840+223*i,1210,true)),
      ...[2010,2470,2930].map(t=>flow(outlet,t,1360)),
    ];
  },[inlet,inside,outlet,support,route,active,full,blocked,opening,overview,stopAt]);

  if(!overview&&!active)return null;
  return <div className="stream-layer" aria-hidden="true" key={signature} data-flow={blocked?'held':opening?'released':'free'}>
    <Channels layout={layout} overview={overview} full={full} blocked={blocked} opening={opening} stopAt={stopAt}/>
    <Packets runs={runs}/>
    {blocked&&<div className="roadblock" style={{left:lock.x/14.4+'%',top:lock.y/8.1+'%'} as CSSProperties}>
      <i style={{width:Math.hypot(dx,dy)/14.4+'cqw',transform:'rotate('+Math.atan2(dy,dx)+'rad)'}}/>
      <svg className="stop-gate" viewBox="-8 -38 16 76" style={{transform:'translate(-50%,-50%) rotate('+lock.angle+'deg)'}}>
        <path d="M0 -35V35" stroke="#391815" strokeWidth="14"/>
        <path d="M0 -35V35" stroke="#ff7353" strokeWidth="9"/>
        <path d="M0 -32V32" stroke="#fff2cc" strokeDasharray="8 8" strokeWidth="5"/>
      </svg>
      <span style={{left:dx/14.4+'cqw',top:dy/14.4+'cqw'}}>{stop.label}受阻</span>
    </div>}
  </div>;
}
