import { useLayoutEffect, useRef } from 'react';
import { at, exits, network, type Arrangement, type Stroke } from './streams';

const paths=new WeakMap<Stroke,Path2D>();
function geometry(s:Stroke) {
  let path=paths.get(s);
  if(!path){path=new Path2D(s.d);paths.set(s,path);}
  return path;
}
type Brush=CanvasRenderingContext2D;
type LineKind='in'|'out'|'peer'|'held';

function ink(ctx:Brush,s:Stroke,width:number,color:string) {
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke(geometry(s));
}

function draw(ctx:Brush,s:Stroke,kind:LineKind,arrow:number) {
  const peer=kind==='peer',wide=kind==='out',held=kind==='held';
  ink(ctx,s,peer?9.6:wide?18:14,peer?'#ffbd621a':'#ffbd6221');
  ink(ctx,s,peer?3:wide?7.6:5.4,held?'#e77b43':peer?'#dda869':wide?'#ffb94e':'#ffaf4b');
  ink(ctx,s,peer?1.6:wide?3.6:2.8,held?'#ffce8b':peer?'#f5dbb7':wide?'#fff2bd':'#ffebb0');
  if(held)return;
  const pos=at(s,s.size*arrow);
  ctx.save();
  ctx.translate(pos.x,pos.y);
  ctx.rotate(pos.angle*Math.PI/180);
  ctx.beginPath();
  ctx.moveTo(-8,-5.8);ctx.lineTo(6,0);ctx.lineTo(-8,5.8);ctx.lineTo(-4,0);ctx.closePath();
  ctx.fillStyle=peer?'#ffe5bc':'#fff4c5';
  ctx.fill();
  ctx.lineWidth=.82;ctx.strokeStyle='#ae762c';ctx.stroke();
  ctx.restore();
}

function hold(ctx:Brush,layout:Arrangement,dist:number){
  const {route,support,inlet,inside}=layout;
  if(dist>inlet.size+inside.size) {
    support.forEach(s=>draw(ctx,s,'peer',.53));
  } else {
    ctx.setLineDash([5,9]);
    support.forEach(s=>ink(ctx,s,2,'#abafa977'));
  }
  ctx.setLineDash([8,9]);
  ink(ctx,route,3,'#a5b6c3b5');
  ctx.setLineDash([dist,route.size+2]);
  draw(ctx,route,'held',0);
  ctx.setLineDash([]);
}

// Only rasterize the area that contains paths. A selection costs one
// drawing pass per teaching cue. Moving packets never clear or redraw it.
const box={x:168,y:170,w:1104,h:471};
const frame={left:box.x/14.4+'%',top:box.y/8.1+'%',width:box.w/14.4+'%',height:box.h/8.1+'%'};
export default function Channels({layout,overview,blocked,opening,full,stopAt}:{
  layout:Arrangement;overview:boolean;blocked:boolean;opening:boolean;full:boolean;stopAt:number;
}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    const ctx=el.getContext('2d',{willReadFrequently:true});
    if(!ctx)return;
    const scale=Math.min(1.5,Math.max(.75,el.clientWidth*devicePixelRatio/box.w));
    el.width=Math.round(box.w*scale);
    el.height=Math.round(box.h*scale);
    ctx.scale(el.width/box.w,el.height/box.h);
    ctx.translate(-box.x,-box.y);
    ctx.lineJoin='round';ctx.lineCap='round';
    const timers:number[]=[];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const cancel=()=>{timers.forEach(id=>window.clearTimeout(id));timers.length=0;};
    const cue=(ms:number,f:()=>void)=>{
      if(!ms||reduced.matches)f();
      else timers.push(window.setTimeout(f,ms));
    };
    const paint=()=>{
      cancel();
      ctx.clearRect(box.x,box.y,box.w,box.h);
      const {inlet,inside,outlet,support}=layout;
      if(blocked) {
        hold(ctx,layout,stopAt);
        el.dataset.step='held';
        return;
      }
      if(overview) network.forEach(s=>draw(ctx,s,'peer',.37));
      else draw(ctx,inlet,'in',.38);
      el.dataset.step='inlet';
      if(!overview&&!full)return;
      if(!overview) cue(opening?0:680,()=>{
        support.forEach(s=>draw(ctx,s,'peer',.49));
        draw(ctx,inside,'in',.52);
        el.dataset.step='merge';
      });
      cue(opening?Math.max(0,inlet.size+inside.size-stopAt)*1.6:1870,()=>{
        if(overview) exits.forEach(s=>draw(ctx,s,'in',.68));
        else draw(ctx,outlet,'out',.73);
        el.dataset.step='market';
      });
    };
    paint();
    reduced.addEventListener('change',paint);
    return ()=>{cancel();reduced.removeEventListener('change',paint);};
  },[layout,overview,blocked,opening,full,stopAt]);
  return <canvas ref={ref} className="stream-strokes" style={frame}/>;
}
