import * as T from 'three';
import { cities, overviewRoutes, routes } from '../estuary';
import { badge, colors, innovation, locate, Model, portals, routeColor } from './models';
import { amber, Glints, ice, LightLines, loop, point, type Clock } from './light';
import { motorcade, portGates, railway, seaCrossing, terminal, trace } from './corridors';
import type { MapAction, Trip } from './types';

export type ViewPose = {x:number; z:number; y:number; range:number; yaw:number; pitch:number};
export interface Tag extends MapAction {
  pos:T.Vector3;
  dx:number;
  dy:number;
}
const pose = (x:number,z:number,range:number,yaw:number,pitch:number,y=8):ViewPose=>({x,y,z,range,yaw,pitch});
export function cameraFor(s:Trip):ViewPose {
  if (s.type==='flow') return pose(555,553,965,.05,.588,7);
  if (s.overview) return pose(566,537,1005,-.18,.753,8);
  const route=routes[s.path];
  switch(s.path) {
    case 'bridge': return [pose(601,740,321,-.38,.49),pose(604,745,297,-.57,.391),pose(605,726,437,.19,.81)][s.step] ?? pose(600,736,350,-.32,.5);
    case 'hkNorth': return pose(596,737,367,-.56,.66);
    case 'gdSouth': return pose(599,727,355,.44,.59);
    case 'moNorth': return pose(498,764,104,-.6,.67);
    case 'railGz': return pose(563,545,818,-.11,.729);
    case 'railSz': return pose(780,635,404,-.55,.755);
    case 'railFt': return pose(779,651,335,-.42,.646);
    case 'szZs': return pose(558,574,[272,248,351,312][s.step]??300,[-.45,-.64,-.1,.43][s.step]??-.3,[.485,.4,.72,.513][s.step]??.56);
    case 'airNorth': return pose(438,203,431,.26,.866);
    case 'airSouth': return pose(571,414,564,-.56,.68);
    case 'airAll': return pose(478,360,799,-.43,.732);
    default: {
      const p=locate(route.pins[0][1]);
      return pose(p.x,p.z,183,s.path==='kowloon' ? .5 : -.49,.568,16);
    }
  }
}

// Parameterize by distance along the spline, not by the spacing of control points.
// The cursor describes a teaching camera, not a vehicle's speed or timetable.
export function flightPath(s:Trip) {
  if (s.type==='flow' || s.overview || !routes[s.path]?.line.length) return;
  const rail=s.path.startsWith('rail')||s.path.startsWith('air');
  const curve=trace(s.path,rail?16:10);
  const length=curve.getLength();
  const dir=curve.getPointAt(1).sub(curve.getPointAt(0));
  const base=Math.atan2(-dir.x,-dir.z);
  return (f:number) => {
    const at=curve.getPointAt(f);
    const heading=curve.getPointAt(Math.min(1,f+.15)).sub(curve.getPointAt(Math.max(0,f-.15)));
    const relative=Math.atan2(-heading.x,-heading.z)-base;
    const turn=Math.atan2(Math.sin(relative),Math.cos(relative));
    const bearing=base+.53+turn*.45+Math.sin(f*Math.PI*1.7)*.34;
    return pose(at.x,at.z,Math.min(length*1.6+34,rail ? 194:125),bearing,
      (rail?.56:.407)+.18*Math.abs(f*2-1),at.y+1);
  };
}

const hex = (v:number)=>'#'+v.toString(16).padStart(6,'0');
type Tick = (t:number,camera:T.PerspectiveCamera,move:boolean)=>void;
function screenPoint(camera:T.PerspectiveCamera,x:number,y:number,depth:number) {
  const ray=point(x*2-1,1-y*2,.42).unproject(camera).sub(camera.position);
  const front=camera.getWorldDirection(new T.Vector3());
  return camera.position.clone().addScaledVector(ray,depth/ray.dot(front));
}

function flowLines(group:T.Group,uniforms:Clock,marks:number[],out:Tag[],hub?:string,hideHubLabel?:boolean):Tick {
  const arcs=new LightLines(),rings=new LightLines(),sparkles=new Glints();
  const [source,gate,target]=marks;
  const active=gate>=0;
  const strands:{i:number; index:number; left:boolean; to:T.Vector3}[]=[];
  const center=point(613,13,556);
  const complete=marks.every(i=>i>=0);
  if (hub&&!hideHubLabel) out.push({key:'hub',pos:center.clone().setY(3),label:hub,style:'hub',
    action:'merge',dx:-31,dy:55,tint:'#ffc878'});
  const gateOffsets=[[-126,4],[120,-56],[-146,44],[-133,-26]];
  portals.forEach((pos,i)=>{
    const selected=i===gate, color=selected ? amber : colors[i];
    const [dx,dy]=gateOffsets[i];
    out.push({key:'portal-'+i,pos,label:String(i),style:'gate',action:'gate-'+i,active:selected,tint:hex(color),dx,dy});
    const r=i===3?34:29;
    if (selected) {
      rings.add(loop(pos,r+8),amber,1.17,.71);
      sparkles.add(pos,amber,95,.39);
    }
  });
  out.push({key:'shenzhen',label:'深圳',pos:innovation,dx:62,dy:complete&&target===2 ? -3 : -51,
    action:'gate-1',style:'pin',active:gate===1,tint:hex(gate===1?amber:0xccd8d4)});
  if (gate===1) rings.add(loop(innovation,29),amber,1.17,.71);
  const origin=portals[gate];
  if (origin && hub && source>=0) {
    const c=origin.clone().lerp(center,.47);
    c.y+=24;
    arcs.add(new T.QuadraticBezierCurve3(origin.clone().add(point(0,11,0)),c,center).getPoints(56),
      amber,4.1,.86,complete?6:1);
    for (const p of [gate===1?portals[2]:portals[1],gate===0?portals[2]:portals[0]]) {
      const join=p.clone().lerp(center,.58);
      join.x-=18; join.y+=32;
      arcs.add(new T.QuadraticBezierCurve3(p,join,center).getPoints(42),0xffe7bb,2.7,.72,complete?6:1);
    }
  }
  for (const left of [true,false]) {
    const index=left?source:target;
    if(index<0 || !active || (!left&&source<0)) continue;
    const to=!left&&hub?center:origin;
    const i=arcs.add(Array.from({length:57},()=>to),amber,left?3.07:4.15,1.09,complete?(left?5:7):1);
    strands.push({i,index,left,to});
  }
  arcs.draw(group,uniforms,true);
  rings.draw(group,uniforms);
  sparkles.draw(group,uniforms,true);
  let initial=true;
  return (_time,camera,move)=>{
    if (!initial && !move) return;
    initial=false;
    const dist=camera.position.distanceTo(point(557,11,521));
    for (const {i,index,left,to} of strands) {
      const a=screenPoint(camera,left?.137:.829,left?.293+index*.113:.309+index*.141,dist*.94);
      const b=to.clone().add(point(0,left?11:3,0));
      const lift = left ? (gate===3 && source===0 ? .17 : .115) : (target===2 ? .115 : .066);
      const c=a.clone().lerp(b,.39).add(point(0,dist*lift,20));
      const curve=left?new T.QuadraticBezierCurve3(a,c,b):new T.QuadraticBezierCurve3(b,c,a);
      arcs.move(i,curve.getPoints(56));
    }
  };
}

export function makeLayer(s:Trip,uniforms:Clock) {
  const group=new T.Group(),tags:Tag[]=[],ticks:Tick[]=[];
  const flow=s.type==='flow';
  if (flow) {
    ticks.push(flowLines(group,uniforms,s.marks,tags,s.hub,s.hideHubLabel));
    return { group, tags, ticks };
  }
  const model=new Model(),lit=new LightLines(),glints=new Glints(),front=new LightLines();
  const tools={model,lit,glints};
  const id=s.path;
  const match=routes[id] ?? routes.bridge;
  const rail=id.startsWith('rail'), air=id.startsWith('air'), port=match.line.length===0;
  const road=['bridge','hkNorth','gdSouth','szZs'].includes(id);
  const tint=air?0xf5d49c:rail?0xffdca3:road&&id==='szZs'?0xffae73:amber;
  const visibleRoutes=s.overview ? overviewRoutes : [id];
  if (!s.overview && air) {
    const key=id==='airNorth'?'airSouth':id==='airSouth'?'airNorth':'';
    if (key) {
      const path=trace(key,14);
      front.add(path.getPoints(72),0xc4ad8d,1.7,.38,2);
      const [name,ll]=routes[key].pins[1];
      tags.push({key:'air-other',style:'pin',label:name,pos:locate(ll,15),dx:60,dy:-41,action:key,tint:'#e8c697'});
    }
  }
  if (!s.overview && rail) {
    front.add(trace('railGz',12).getPoints(112),0xe5cfac,1.65,.43,2);
  }
  if (!s.overview && road) {
    const deck=seaCrossing(tools,id==='szZs',tint);
    ticks.push(motorcade(group,uniforms,deck,id,(s.step===1?23:14)));
    const backwards=id==='hkNorth';
    const trail=Array.from({length:141},(_,i)=>deck(i/140,0,1.2));
    if (backwards) trail.reverse();
    front.add(trail,tint,id==='gdSouth'||backwards?8.8:2.87,.82,id==='gdSouth'||backwards?4:1);
    const inlet=trail.reduce((a,b)=>b.y<a.y ? b:a);
    const nearest=trail.filter(p=>p.y<4);
    const focus=nearest[Math.floor(nearest.length*.5)]||inlet;
    tags.push({key:'tunnel',pos:focus,dx:id==='szZs'?6:26,dy:62,label:'海底隧道',style:'waypoint',tint:'#78fff3',action:'closer'});
    if (id==='bridge') {
      const spur=locate(routes.bridge.pins[1][1],9);
      front.add([spur,deck(0)],tint,2.3,1.06,2);
    }
  } else if (!s.overview && (rail||air)) {
    ticks.push(railway(group,tools,uniforms,id,tint));
    front.add(trace(id,17).getSpacedPoints(120),tint,2.47,.84,1);
    if (air) {
      ticks.push(terminal(group,tools,uniforms,locate(routes.airNorth.pins[1][1],14),false));
      ticks.push(terminal(group,tools,uniforms,locate(routes.airSouth.pins[1][1],14),true));
    }
  } else if (!s.overview && port) {
    ticks.push(portGates(group,tools,locate(match.pins[0][1],15),id));
  } else if (!s.overview) {
    front.add(trace(id,12).getPoints(68),amber,8.5,1.31,4);
  }
  for(const name of visibleRoutes) {
    const route=routes[name];
    const hue=s.overview ? routeColor[name] : tint;
    if (s.overview) {
      const span=trace(name,18),mid=span.getPointAt(name==='airAll'?.4:name==='railGz'?.59:.5);
      front.add(span.getPoints(120),hue,3.53,.93,1);
      const shifts: Record<string,number[]>={bridge:[-33,44],railGz:[104,-32],szZs:[-113,-37],airAll:[-108,-16]};
      const [dx,dy]=shifts[name];
      tags.push({key:name,label:name==='airAll'?'城际接驳':route.name,action:name,style:'corridor',pos:mid,dx,dy,tint:hex(hue)});
    }
    route.pins.forEach(([label,coord,ox,oy],i)=>{
      const pos=locate(coord,port&&!s.overview ? 31:rail||air||s.overview ? 17 : 11.5);
      const size=s.overview?7:id==='moNorth'?1.9:port?6.5:rail||air?10:5.3;
      if (!port) {
        badge(pos,size,hue,lit,glints);
        glints.add(pos,ice,18,1.14);
      }
      if(s.overview) return;
      const dx=port?0:id==='szZs'&&i===1?96:Math.sign(ox)*Math.min(71,Math.max(42,Math.abs(ox)*.78));
      const dy=port?-56:oy>35?55:-59;
      let action='focus-'+i;
      if (air) action=label==='新塘南' ? 'airAll':label==='白云机场'?'airNorth':'airSouth';
      if (rail && label.includes('深圳北')) action='railSz';
      if (rail && label==='广州南') action='railGz';
      if (rail && label==='福田') action='railFt';
      tags.push({key:'stop-'+i,pos,label,style:'pin',action,dx,dy,tint:hex(hue)});
    });
  }
  for (const [label,lng,lat] of cities) {
    if (port&&!s.overview || !s.overview && match.pins.some(([name])=>name.includes(label))) continue;
    tags.push({key:'city-'+label,label,style:'place',pos:locate([lng,lat],13),dx:0,dy:-18});
  }
  model.draw(group);lit.draw(group,uniforms);glints.draw(group,uniforms);front.draw(group,uniforms,true);
  return {group,tags,ticks};
}
