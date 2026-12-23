import * as T from 'three';
import { loadField, topography } from './field';
import { cityModel } from './models';
import { clear, clock } from './light';
import { cameraFor, flightPath, makeLayer, type Tag, type ViewPose } from './layers';
import type { Control, ReliefFactory, Trip } from './types';

const clamp=T.MathUtils.clamp;
const mix=T.MathUtils.lerp;
let lastView:{time:number; pose:ViewPose; type:Trip['type']} | undefined;

// Reuse label measurements until their content or the viewport changes.
const sizes=new WeakMap<HTMLElement,{w:number,h:number,width:number;caption:string}>();
function projectText(stage:HTMLElement, tags:Tag[], camera:T.PerspectiveCamera, flow:boolean) {
  const w=stage.clientWidth/1440;
  if(!w) return;
  const occupied:number[][]=[];
  stage.querySelectorAll<HTMLElement>('[data-map-tag]').forEach((el,i)=>{
    const tag=tags[i];
    if (!tag || tag.key!==el.dataset.mapTag) return;
    const pos=tag.pos.clone().project(camera);
    const x=(pos.x+1)*720, y=(1-pos.y)*405;
    const secondary=tag.style==='place';
    if (x< (flow?191:422) || x>(flow?1196:1421) || y<92 || y>693 || Math.abs(pos.z)>1) {
      el.style.visibility='hidden';
      return;
    }
    const label=el.lastElementChild as HTMLElement;
    let size=sizes.get(label);
    if (!size||size.width!==w||size.caption!==label.textContent) {
      size={w:label.offsetWidth/w/2,h:label.offsetHeight/w/2,width:w,caption:label.textContent||''};
      sizes.set(label,size);
    }
    const {w:hw,h:hh}=size;
    const minX=(flow ? 222:447)+hw;
    const maxX=(flow ? 1162:1410)-hw;
    if (secondary && (x<minX || x>maxX)) {el.style.visibility='hidden';return;}
    let dx=tag.dx,dy=tag.dy;
    const allowed=(cx:number,cy:number)=>!occupied.some(([x0,y0,x1,y1])=>
      cx+hw+11>x0&&cx-hw-11<x1&&cy+hh+9>y0&&cy-hh-9<y1);
    const test=[[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy],[0,dy*1.5],[0,-dy*1.45],[113,0],[-113,0],[0,114],[0,-114],[0,0]];
    let good=false;
    for (const [ox,oy] of test) {
      dx=clamp(x+ox,minX,maxX)-x;
      dy=clamp(y+oy,104+hh,flow?578-hh:644-hh)-y;
      if (allowed(x+dx,y+dy)) {good=true;break;}
      if (secondary) break;
    }
    if (!good && (secondary||tag.style==='waypoint')) {
      el.style.visibility='hidden';return;
    }
    el.style.visibility='visible';
    occupied.push([x+dx-hw,y+dy-hh,x+dx+hw,y+dy+hh]);
    el.style.transform='translate3d('+(x*w).toFixed(2)+'px,'+(y*w).toFixed(2)+'px,0)';
    const line=el.firstElementChild as HTMLElement;
    line.style.transform='rotate('+Math.atan2(dy,dx).toFixed(4)+'rad) scaleX('+Math.hypot(dx,dy)*w+')';
    label.style.transform='translate3d('+(dx*w).toFixed(2)+'px,'+(dy*w).toFixed(2)+'px,0) translate(-50%,-50%)';
  });
}

export const mount: ReliefFactory = async(stage,initial,onMarks,fallback,onFlight)=>{
  if (!stage.isConnected) throw new Error('已离开场景');
  const canvas=stage.querySelector('canvas')!;
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if (!context) throw new Error('WebGL 2 unavailable');
  const field=await loadField();
  if (!stage.isConnected) {field.tex.dispose();throw new Error('已离开场景');}
  const software=context.getExtension('WEBGL_debug_renderer_info');
  const low=software && /swiftshader|llvmpipe|software/i.test(context.getParameter(software.UNMASKED_RENDERER_WEBGL));
  const renderer=new T.WebGLRenderer({ canvas,context,alpha:false,antialias:true });
  renderer.setClearColor(0x030d19,1);
  renderer.debug.onShaderError=(_gl,_program,v,f)=>{
    console.error(context.getShaderInfoLog(v),context.getShaderInfoLog(f));
    fallback();
  };
  const world=new T.Scene();
  const camera=new T.PerspectiveCamera(38,16/9,1,4200);
  const uniforms=clock(),townTime=clock();
  const base=topography(field,!!low,initial.bake);
  const town=new T.Group();
  const flow=initial.type==='flow';
  cityModel(town,townTime,flow);
  world.add(base.mesh,town);
  let settings=initial;
  let home=cameraFor(settings),dest={...home};
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pos={...home};
  if (!reduce && lastView && performance.now()-lastView.time<1650 && lastView.type===initial.type) pos={...lastView.pose};
  else if (!reduce) pos={...home,yaw:home.yaw-.18,range:home.range*1.21,pitch:home.pitch+.1};
  let layer=makeLayer(initial,uniforms);
  let live=true,raf=0,previous=0,now=0,since=0,steady=0;
  let dirty=true,poseDirty=true;
  let resolution=initial.bake?1920:low?820:1440;
  let timer=0;
  let renderWidth=0;
  // Sleep completely after a demonstration. User input, visibility or a
  // changed route invalidates the view, including after the last still frame.
  function wake() {
    if (!live || document.hidden) return;
    if(timer){window.clearTimeout(timer);timer=0;}
    if (!raf) raf=requestAnimationFrame(render);
  }
  function schedule(delay:number) {
    if (!live||raf||timer||document.hidden) return;
    if(delay<=5) wake();
    else timer=window.setTimeout(()=>{timer=0;wake();},delay);
  }
  const offset=flow ? 0 : -193;
  camera.setViewOffset(1440,810,offset,flow ? -8 : -23,1440,810);
  world.add(layer.group);
  onMarks(layer.tags);
  const resize=()=>{
    const width=Math.max(96,Math.min(resolution,Math.round(stage.clientWidth*window.devicePixelRatio)));
    const height=Math.round(width*9/16);
    if(width!==renderWidth) renderer.setSize(width,height,false);
    renderWidth=width;
    uniforms.size.value.set(width,height);
    townTime.size.value.set(width,height);
    dirty=poseDirty=true;wake();
  };
  const ro=new ResizeObserver(resize);
  ro.observe(stage);
  resize();
  const mutation=new MutationObserver(()=>{dirty=true;wake();});
  mutation.observe(stage,{childList:true,subtree:true});

  let spin=false, journey=flightPath(initial), moving=false, cursor=-1, notifyAt=0;
  function reportFlight() {
    onFlight(cursor<0?undefined:{progress:cursor,playing:moving});
  }
  function halt(reset=false) {
    if (cursor<0) return;
    moving=false;
    if (reset) cursor=-1;
    reportFlight();
  }
  function travel(f:number) {
    if (!journey) return;
    cursor=clamp(f,0,1);
    dest=journey(cursor);
    dest.yaw+=Math.round((pos.yaw-dest.yaw)/(2*Math.PI))*2*Math.PI;
    spin=false;
    stage.dataset.spin='false';
    poseDirty=true;
  }
  const coordinate=new Map<number,[number,number]>();
  function controls(command:Control,value?:number|string) {
    wake();
    if (command==='fly' && journey) {
      moving=!moving;
      if (moving) travel(cursor<0||cursor>=1 ? 0:cursor);
      reportFlight();return;
    }
    if (command==='seek' && journey) {
      moving=false;travel(Number(value));reportFlight();return;
    }
    halt(command==='home'||command==='focus'||command==='flat');
    if (command==='focus') {
      const tag=layer.tags.find(t=>t.action===value);
      if (tag) {
        dest={...pos,x:tag.pos.x,y:tag.pos.y,z:tag.pos.z,range:Math.min(238,home.range*.52),pitch:.525};
        spin=false;
      }
    }
    if (command==='home') {
      dest={...home};spin=false;
      dest.yaw+=Math.round((pos.yaw-dest.yaw)/(2*Math.PI))*2*Math.PI;
    }
    if (command==='flat') {dest={...home,pitch:1.53,yaw:0,range:home.range*1.1};spin=false;}
    if (command==='in'||command==='out') {
      dest.range=clamp(dest.range*(command==='in'?.82:1.22),flow?home.range*.65:Math.min(99,home.range*.58),home.range*1.58);
    }
    if(command==='orbit') spin=!spin;
    if(command!=='orbit') stage.dataset.mode=command;
    stage.dataset.spin=String(spin);
    dirty=poseDirty=true;
  }
  const down=(e:PointerEvent)=>{
    if(e.button!==0) return;
    halt();
    canvas.setPointerCapture(e.pointerId);
    coordinate.set(e.pointerId,[e.clientX,e.clientY]);
    spin=false;stage.dataset.spin='false';
    e.preventDefault();
  };
  const move=(e:PointerEvent)=>{
    const prev=coordinate.get(e.pointerId);
    if (!prev) return;
    wake();
    const dx=(e.clientX-prev[0])/Math.max(1,stage.clientWidth);
    const dy=(e.clientY-prev[1])/Math.max(1,stage.clientHeight);
    if (coordinate.size===1) {
      dest.yaw-=dx*4.75;
      dest.pitch=clamp(dest.pitch+dy*2.3,.255,1.54);
    } else {
      const [,other]=[...coordinate.entries()].find(([id])=>id!==e.pointerId)!;
      const oldDistance=Math.hypot(prev[0]-other[0],prev[1]-other[1]);
      const distance=Math.hypot(e.clientX-other[0],e.clientY-other[1]);
      if (distance>12) dest.range=clamp(dest.range*oldDistance/distance,flow?home.range*.65:Math.min(99,home.range*.58),home.range*1.58);
    }
    coordinate.set(e.pointerId,[e.clientX,e.clientY]);
    poseDirty=true;
  };
  const up=(e:PointerEvent)=>{coordinate.delete(e.pointerId);};
  const wheel=(e:WheelEvent)=>{
    wake();
    e.preventDefault();e.stopPropagation();
    halt();
    dest.range=clamp(dest.range*Math.exp(clamp(e.deltaY,-150,150)*.00155),flow?home.range*.65:Math.min(99,home.range*.58),home.range*1.58);
    poseDirty=true;
  };
  const reset=()=>controls('home');
  const lost=(e:Event)=>{e.preventDefault(); if(live) fallback();};
  const handlers=new AbortController();
  const options={signal:handlers.signal};
  canvas.addEventListener('pointerdown',down,options);
  canvas.addEventListener('pointermove',move,options);
  canvas.addEventListener('pointerup',up,options);
  canvas.addEventListener('pointercancel',up,options);
  canvas.addEventListener('lostpointercapture',up,options);
  canvas.addEventListener('wheel',wheel,{passive:false,...options});
  canvas.addEventListener('dblclick',reset,options);
  canvas.addEventListener('webglcontextlost',lost,options);

  document.addEventListener('visibilitychange',()=>{
    previous=0;
    if(document.hidden){
      cancelAnimationFrame(raf);raf=0;window.clearTimeout(timer);timer=0;
    } else {dirty=true;wake();}
  },options);
  let frames=0,sampleStarted=0;
  function render(time:number){
    raf=0;
    if (!live) return;
    if (document.hidden || !stage.clientWidth) {previous=0;return;}
    const frozen=settings.paused||reduce;
    const delta=previous ? (time-previous)*.001 : .0167;
    const navigating=coordinate.size>0||poseDirty||spin||moving;
    const interval=low?50:navigating?16.5:33;
    if (!dirty&&delta*1000<interval-.55) {schedule(interval-1000*delta-3);return;}
    previous=time;
    const dt=Math.min(.125,Math.max(0,delta));
    if(!frozen) now+=dt;
    if(moving && !settings.paused) {
      travel(cursor+dt/14);
      if(cursor>=1) {moving=false;reportFlight();}
      else if(time>notifyAt) {reportFlight();notifyAt=time+70;}
    }
    if(spin&&!settings.paused) {dest.yaw+=dt*.175;poseDirty=true;}
    const gain=reduce?1:1-Math.exp(-dt*(coordinate.size?18:5.35));
    let drift=0;
    for(const k of Object.keys(pos) as (keyof ViewPose)[]) {
      pos[k]=mix(pos[k],dest[k],gain);
      drift=Math.max(drift,Math.abs(pos[k]-dest[k])/(k==='pitch'||k==='yaw'?1:100));
    }
    const changed=dirty||poseDirty||drift>.00018||steady<5;
    if (changed) {
      const {x,y,z,range,yaw,pitch}=pos;
      const horizontal=Math.cos(pitch)*range;
      camera.position.set(x+Math.sin(yaw)*horizontal,y+range*Math.sin(pitch),z+Math.cos(yaw)*horizontal);
      camera.lookAt(x,y,z);
      camera.updateMatrixWorld(true);
      const lift=clamp(range/790,.36,1);
      base.uniforms.lift.value=lift;
      base.uniforms.center.value.set(x,z);
      base.uniforms.radius.value=range*.596;
      town.scale.y=flow ? 1 : lift*.69;
      // Suppress the decorative skyline at road level so the viaduct stays visible.
      town.visible=flow;
      projectText(stage,layer.tags,camera,flow);
      stage.style.setProperty('--bearing',yaw.toFixed(4)+'rad');
    }
    poseDirty=drift>.00018;
    if(poseDirty||dirty) steady=0; else steady++;
    dirty=false;
    base.uniforms.delta.value=flow?(settings.bake ? [0,.64,.34][settings.step] : settings.marks.every(m=>m>=0)?.64:0):-1;
    townTime.now.value=now;
    uniforms.now.value=reduce?4.5:now-since;
    uniforms.appear.value=reduce?1:clamp((now-since)*.91+.07,.07,1);
    for(const tick of layer.ticks) tick(reduce?4.5:now-since,camera,changed);
    renderer.render(world,camera);
    if(stage.dataset.ready!=='true')stage.dataset.ready='true';
    if (!low && !frozen && navigating && frames++===0) sampleStarted=time;
    if (frames>=60) {
      if (time-sampleStarted>2400 && resolution>960 && canvas.width>960) {
        resolution=Math.max(960,Math.round(canvas.width*.82));resize();
      }
      frames=0;
    }
    if(!navigating) frames=0;
    const animating=(!frozen && now-since<(flow?4.2:low?6:10)) || (!settings.paused&&(spin||moving));
    if(poseDirty||steady<2||animating) {
      schedule(interval-(performance.now()-time)-4);
    } else {
      previous=0;frames=0;
    }
  }
  return {
    update(next:Trip) {
      const rebuild=next.type!==settings.type||next.step!==settings.step||next.overview!==settings.overview||
        next.hub!==settings.hub||next.path!==settings.path||next.replay!==settings.replay||next.marks.join()!==settings.marks.join();
      const changeHome=next.path!==settings.path||next.overview!==settings.overview||next.step!==settings.step;
      const replay=next.replay!==settings.replay;
      if(!rebuild&&next.paused===settings.paused) return;
      settings=next;dirty=true;wake();
      if (!rebuild) return;
      world.remove(layer.group);clear(layer.group);
      layer=makeLayer(next,uniforms);
      onMarks(layer.tags);
      world.add(layer.group);
      since=now;
      if (changeHome||(replay&&!flow)) {
        halt(true);journey=flightPath(next);
        home=cameraFor(next);dest={...home};
        dest.yaw+=Math.round((pos.yaw-dest.yaw)/(2*Math.PI))*2*Math.PI;
        if (replay&&!reduce&&!flow) pos={...pos,range:pos.range*1.14,yaw:pos.yaw-.15};
        spin=false;stage.dataset.spin='false';
        poseDirty=true;
      }
    },
    control:controls,
    destroy() {
      live=false;
      lastView={time:performance.now(),pose:pos,type:settings.type};
      handlers.abort();ro.disconnect();mutation.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      clear(world);field.tex.dispose();renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
