import * as T from 'three';
import { routes } from '../estuary';
import { Model, locate } from './models';
import { amber, Glints, ice, LightLines, loop, mint, point, type Clock } from './light';

export function trace(name:string, y:number) {
  return new T.CatmullRomCurve3(routes[name].line.map(v=>locate(v,y)));
}

type Draw = { model:Model; lit:LightLines; glints:Glints };
type Animate = (seconds:number)=>void;
export const tunnel = (deep:boolean) => deep ? [113.765,113.816] : [113.7844,113.8424];

// The locations of the tunnel portals are derived from the z10 road geometry.
// Width, spans, vertical scale and vehicle density are purposefully symbolic.
export function seaCrossing(tools:Draw, deep:boolean, tint:number) {
  const {model,lit,glints}=tools;
  const track=trace(deep ? 'szZs' : 'bridge',10);
  const [west,east]=tunnel(deep).map(lng=>(lng-112.59)*510);
  function deck(f:number,lane=0,height=0) {
    const time=T.MathUtils.clamp(f,0,1);
    const p=track.getPointAt(time);
    const dir=track.getTangentAt(time);
    const distance=Math.max(west-p.x,p.x-east);
    p.y=height+1.6+8.4*T.MathUtils.smoothstep(distance,-1,10);
    return p.add(point(-dir.z,0,dir.x).multiplyScalar(lane));
  }
  const samples=Array.from({length:161},(_,i)=>deck(i/160));
  for (let i=1;i<=160;i++) {
    const a=samples[i-1],b=samples[i];
    if (a.x>west && a.x<east) continue;
    model.beam(a,b,5.35,1.6,0x83c9db,0x264260);
    if (i%6===0) {
      const base=point(a.x,-.7,a.z), angle=Math.atan2(b.z-a.z,b.x-a.x);
      for (const sign of [-1,1]) {
        const tower=base.clone().add(point(-Math.sin(angle),0,Math.cos(angle)).multiplyScalar(1.74*sign));
        model.block(tower,1.17,a.y-.2,1.08,0x70b5c6,angle);
        glints.add(tower.clone().add(point(0,1.7,0)),tint,9,.54,i);
      }
    }
  }
  const chunks=[
    samples.filter(p=>p.x<=west),samples.filter(p=>p.x>=east),
  ];
  for(const part of chunks) {
    for (const lane of [-2.59,2.59]) {
      const offset=part.map((p,i)=>{
        const axis=part[Math.min(i+1,part.length-1)].clone().sub(part[Math.max(0,i-1)]);
        return p.clone().add(point(-axis.z,0,axis.x).normalize().multiplyScalar(lane)).add(point(0,.45,0));
      });
      lit.add(offset,tint,1.48,1.12);
    }
    lit.add(part.map(p=>p.clone().add(point(0,.35,0))),ice,1.05,.68,2);
  }
  const underwater=samples.filter(p=>p.x>west && p.x<east);
  if (underwater.length>1) {
    lit.add(underwater,mint,4.1,1.38,2);
    for(const p of [underwater[0],underwater[underwater.length-1]]) {
      const base=point(p.x,.46,p.z);
      model.block(base,8,1.7,7,0x4bb7cd,-.3,.85,0xaaf4ea);
      lit.add(loop(p.clone().setY(2.3),5.4),mint,1.8,.95);
      glints.add(p.clone().setY(2.8),mint,24,1.26);
    }
  }
  for (const t of deep ? [.298,.515] : [.197,.316,.435]) {
    const h=deep ? 31 : 22;
    for (const side of [-1,1]) {
      const a=deck(t,side*3.05,-10.5);
      const b=deck(t,side*(deep ? 3.05 : 1.42),h);
      const m=deck(t,side*3.05,1);
      model.block(a,2.1,11,1.8,0xbededa,.22,.83);
      model.beam(m,b,1.37,1.5,0xbde9f9);
      lit.add([a,m,b],ice,1.8,.92);
      glints.add(b,amber,18,1.27);
      if (!deep) {
        for (let k=1;k<=7;k++) for(const dir of [-1,1]) {
          lit.add([deck(t,side*1.72,h-9+k*1.21),deck(t+dir*k*.0078,side*2.47,.66)],ice,.87,.9);
        }
      } else {
        const [start,end]=t<.4 ? [.185,.4065] : [.4065,.628];
        const catenary=(u:number)=>{
          const along=start+(end-start)*u;
          const diff=Math.abs(along-t)/.109;
          return deck(along,side*2.89,3+(h-3)*Math.pow(1-Math.min(1,diff),2));
        };
        lit.add(Array.from({length:67},(_,i)=>catenary(i/66)),ice,1.8,1);
        for(let k=1;k<16;k++) lit.add([catenary(k/16),deck(start+(end-start)*k/16,side*2.81,.3)],ice,.77,.81);
      }
    }
    const half=deep ? 3 : 1.55;
    model.beam(deck(t,-half,h-.4),deck(t,half,h-.4),1.43,1.6,ice);
    if (deep) model.beam(deck(t,-3,h-8),deck(t,3,h-8),1.25,1.3,ice);
  }
  return deck;
}

function vehicle(parent:T.Group,uniforms:Clock,rail:boolean,tint:number) {
  const car=new T.Group(), model=new Model(), lights=new Glints();
  const l=rail ? 9.8 : 2.54, w=rail ? 3.1 : 1.23, h=rail ? 2.24 : .87;
  model.block(point(0,0,0),l,h*.54,w,tint);
  model.block(point(.06,h*.54,0),l*.88,h*.48,w*.95,0x246489,0,.8,ice);
  for (const side of [-1,1]) lights.add(point(l*.51,h*.42,w*.34*side),ice,rail?14:7,1.32);
  lights.add(point(-l*.51,h*.55,0),0xff6438,rail?8:5,1.27);
  model.draw(car);
  lights.draw(car,uniforms);
  parent.add(car);
  return car;
}
export function motorcade(parent:T.Group,uniforms:Clock,deck:ReturnType<typeof seaCrossing>,mode:string,cars:number) {
  const east=mode!=='hkNorth';
  const units=Array.from({length:cars},(_,i)=>vehicle(parent,uniforms,false,i%3===0 ? amber : ice));
  return (time:number)=>{
    units.forEach((obj,i)=>{
      const direction = mode==='bridge'||mode==='szZs' ? i%2===0 : east;
      const t=(time*.125+i*.618)%1;
      const f=direction ? t : 1-t;
      obj.position.copy(deck(f,direction?1.2:-1.2,.36));
      const delta=deck(f+.003).sub(deck(f-.003));
      obj.rotation.y=-Math.atan2(delta.z,delta.x)+(direction?0:Math.PI);
      obj.visible=obj.position.y>2.45;
    });
  };
}
export function railway(parent:T.Group,tools:Draw,uniforms:Clock,path:string,tint:number) {
  const {model,lit}=tools;
  const track=trace(path,16);
  const points=track.getSpacedPoints(110);
  for (let i=1;i<points.length;i++) {
    model.beam(points[i-1],points[i],5,2.2,0x21597a,0x102b48);
    if (i%3===1) model.block(points[i].clone().setY(3),2.35,12.5,2.6,0x417b99);
  }
  for (const side of [-1,1]) lit.add(points.map((p,i)=>{
    const axis=track.getTangentAt(i/110);
    return p.clone().add(point(-axis.z*side*2,1,axis.x*side*2));
  }),tint,2.27,1.28,1);
  const train=Array.from({length:4},(_,i)=>vehicle(parent,uniforms,true,i===0?tint:ice));
  const gap=10.5/track.getLength();
  return (time:number)=>{
    const t=(time*.158)%(1+4*gap);
    train.forEach((car,i)=>{
      const f=t-i*gap;
      car.visible=f>0 && f<1;
      if (!car.visible) return;
      car.position.copy(track.getPointAt(f)).add(point(0,.28,0));
      const delta=track.getTangentAt(f);
      car.rotation.y=-Math.atan2(delta.z,delta.x);
    });
  };
}

export function terminal(parent:T.Group,tools:Draw,uniforms:Clock,pos:T.Vector3,flip:boolean):Animate {
  const {model,lit}=tools;
  const t=flip ? 1 : -1;
  const p=(x:number,h:number,z:number)=>pos.clone().add(point(x*t,h,z*t));
  model.block(p(0,0,0),38,2.5,6,0x93d6e7);
  for(const x of [-16,0,16]) model.block(p(x,0,0),4,2.93,18,0xcefffa,-.19*t);
  model.block(p(0,0,16),64,1,6,0x1a3a53);
  lit.add([p(-32,1.35,16),p(32,1.35,16)],ice,1.8,1,2);
  const plane=new T.Group(), hull=new Model(), glints=new Glints();
  hull.block(point(0,0,0),20,1.9,2.4,ice,0,.8);
  hull.face([point(15,1,0),point(9,0,-1.27),point(9,1,1.27)],ice);
  for (const s of [-1,1]) {
    hull.face([point(4,1,0),point(-4,1,s*11),point(-6,1,s*11),point(-2,1,0)],ice);
    hull.face([point(-5,.9,0),point(-10,1,s*4),point(-11,1,s*4),point(-9,1,0)],mint);
    glints.add(point(-4,1,s*11),s>0 ? 0xff5144 : mint,8,1.3);
  }
  hull.face([point(-6,1,0),point(-10,6,0),point(-10,1,0)],mint);
  hull.draw(plane);glints.draw(plane,uniforms);
  parent.add(plane);
  const curve=new T.CubicBezierCurve3(p(-26,3,16),p(55,4,16),p(74,70,23),p(138,110,38));
  lit.add(curve.getPoints(48),mint,1.5,.5,2);
  return seconds=>{
    const f=(seconds*.16+(flip ? .3 : 0))%1;
    plane.visible=f<.93;
    plane.position.copy(curve.getPoint(f));
    plane.rotation.y=flip ? 0 : Math.PI;
    plane.rotation.z=Math.min(.48,f*1.15);
  };
}

export function portGates(parent:T.Group,tools:Draw,origin:T.Vector3,kind:string):Animate {
  const {model,lit,glints}=tools;
  const double=kind==='kowloon';
  const p=(x:number,y:number,z:number)=>origin.clone().add(point(x,y,z));
  model.block(p(0,-4,0),94,4,35,0x38607c,0,.91,0x102f46);
  for (const x of double ? [-18,18] : [0]) {
    const tint=x>0?amber:mint;
    for(let i=-2;i<=2;i++) {
      const at=p(x,0,i*6.75);
      model.block(at,5.5,11.75,1.1,0x337985,0,.8,ice);
      lit.add([at,at.clone().add(point(0,12,0))],tint,1.42);
    }
    model.block(p(x,11.5,0),9,2.1,31.34,0x61a8ba,-.02,.94,tint);
    glints.add(p(x,14,0),tint,46,.8);
    for(const z of [-14.6,14.6]) lit.add([p(x-4,14,z),p(x+4,14,z)],ice,1.3);
  }
  const people:T.Group[]=[];
  for(const z of [-10,-3.35,3.35,10]) {
    lit.add([p(-47,.5,z),p(47,.5,z)],mint,3,.89,4);
    for(let i=0;i<3;i++) {
      const person=new T.Group(), body=new Model();
      if (kind==='hengqin') {
        body.block(point(0,0,0),7.2,1.65,3.23,ice);
        body.block(point(0,1.65,0),4.6,1.28,3,0x257599,0,.8,amber);
      } else {
        body.block(point(0,0,0),1.7,3.6,1.65,i===1?amber:ice,0,.68);
        body.block(point(0,3.92,0),1.28,1.28,1.28,ice,0,.81);
      }
      body.draw(person);
      parent.add(person);people.push(person);
      person.position.copy(p(0,.5,z));
    }
  }
  return seconds=>people.forEach((obj,i)=>{obj.position.x=origin.x+((seconds*16+i*31)%92-46);});
}
