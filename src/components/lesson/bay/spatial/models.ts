import * as T from 'three';
import { amber, Glints, ice, LightLines, loop, mint, point, rgb, type Clock } from './light';
import { project } from '../estuary';

// Flat-shaded, batched miniature architecture. World +Z is south, +Y up.
export class Model {
  private vertices: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  face(corners: T.Vector3[], color:number, factor=1) {
    const start = this.vertices.length/3;
    const c = rgb(color).map(v=>v * factor);
    corners.forEach(p=>{
      this.vertices.push(...p.toArray());
      this.colors.push(...c);
    });
    for (let i=2;i<corners.length;i++) this.indices.push(start,start+i-1,start+i);
  }
  block(at:T.Vector3, width:number, height:number, depth:number, color:number, yaw=0, taper=1, top?:number) {
    const { x,y,z } = at;
    const dx=Math.cos(yaw)*width/2, dz=Math.sin(yaw)*width/2;
    const ex=-Math.sin(yaw)*depth/2, ez=Math.cos(yaw)*depth/2;
    const bottom = [], cap = [];
    for (const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const px=dx*sx+ex*sz, pz=dz*sx+ez*sz;
      bottom.push(point(x+px,y,z+pz));
      cap.push(point(x+px*taper,y+height,z+pz*taper));
    }
    for (let i=0; i<4; i++) {
      const j=(i+1)%4;
      this.face([bottom[i],bottom[j],cap[j],cap[i]],color,[.87,.54,.77,.98][i]);
    }
    this.face(cap,top ?? color,top ? 1 : 1.23);
    this.face(bottom,color,.44);
  }
  beam(a: T.Vector3, b:T.Vector3, width:number, height:number, color:number, top?:number) {
    const delta=b.clone().sub(a);
    const shift=point(-delta.z,0,delta.x).normalize().multiplyScalar(width/2);
    const down=point(0,-height,0);
    const cap=[a.clone().add(shift),b.clone().add(shift),b.clone().sub(shift),a.clone().sub(shift)];
    this.face(cap,top ?? color);
    for (let i=0;i<4;i++) {
      const p=cap[i],q=cap[(i+1)%4];
      this.face([p,q,q.clone().add(down),p.clone().add(down)],color,i%2 ? .55 : .78);
    }
  }
  draw(parent:T.Object3D) {
    if (!this.indices.length) return;
    const geom = new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    geom.setAttribute('tone',new T.Float32BufferAttribute(this.colors,3));
    geom.setIndex(this.indices);
    const material = new T.ShaderMaterial({
      side:T.DoubleSide,
      vertexShader:`
        attribute vec3 tone;
        varying vec3 shade;
        varying vec3 vPos;
        void main(){
          vPos=position;
          shade=tone;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader:`
        varying vec3 shade;
        varying vec3 vPos;
        void main(){
          gl_FragColor=vec4(shade,1.);
        }
      `,
    });
    parent.add(new T.Mesh(geom,material));
  }
}
export function locate(position:[number,number],y=0) {
  const [x,z]=project(position);
  return point(x,y,z);
}
export function randomizer(seed:number) {
  return () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}

export const portals = [
  locate([114.158,22.303],11), locate([113.319,23.11],11),
  locate([113.316,22.808],11), locate([113.583,22.232],11),
];
export const innovation = locate([114.058,22.544],11);
export const colors = [0xecc58a,0xd7dcbc,0xcad6b7,0xffc589];

// Tapered hyperboloid with twisted ribs, a pair of shell-shaped sails, a
// stepped tower and cranes distinguish the four entry points by silhouette.
function landmark(models:Model, lights:LightLines, glints:Glints, at:T.Vector3, type:number) {
  const tint=colors[type%4];
  const local=(x:number,y:number,z:number)=>at.clone().add(point(x,y,z));
  if (type===1) {
    const rings:T.Vector3[][]=[];
    for (let layer=0;layer<=18;layer++) {
      const t=layer/18, r=4.2+Math.pow(t-.55,2)*25;
      rings.push(Array.from({length:14},(_,k)=>{
        const yaw=k*Math.PI*2/14+t*1.75;
        return local(r*Math.cos(yaw),t*65-3,r*Math.sin(yaw));
      }));
      if (layer%3===0||layer>=16) lights.add([...rings[layer],rings[layer][0]],tint,1,.82);
    }
    for (let k=0;k<14;k++) {
      const j=(k+1)%14;
      for (let n=0;n<18;n++) models.face([rings[n][k],rings[n+1][k],rings[n+1][j],rings[n][j]],
        0x4c7478,.7+.32*Math.sin(k));
      lights.add(rings.map(r=>r[k]),ice,.78,.91);
    }
    lights.add([local(0,60,0),local(0,84,0)],mint,1.4);
    glints.add(local(0,84,0),ice,19,1.2);
  } else if (type===3) {
    for (const [x,z,r] of [[-11,0,21],[18,3,14]]) {
      const arc = (t:number,k:number)=>local(x+r*Math.cos(t)*.86,k*r*1.68*Math.sin(t),z+k*5*Math.sin(t));
      const edge=[];
      for (let i=0;i<25;i++) {
        const a=i/25*Math.PI,b=(i+1)/25*Math.PI;
        models.face([arc(a,-.04),arc(a,1),arc(b,1),arc(b,-.04)],0xffcc97,.57+.38*Math.sin(a+.46));
        if (i%3===1) lights.add([arc(a,0),arc(a,1)],ice,.74,.86);
        edge.push(arc(a,1));
      }
      lights.add(edge,0xffd8a0,2.1);
      glints.add(arc(1.59,1),0xffcc98,25,1);
    }
  } else if (type===2) {
    for (const [x,z,h] of [[-15,0,29],[14,3,22]]) {
      const p=(u:number,v:number,w=0)=>local(x+u,v,z+w);
      models.block(p(0,-4),3,h+4,4,0x5c9de9);
      models.block(p(1,h-3),29,3,4,0x8fd7fc);
      models.block(p(-10,h-1),4,3,5,ice);
      lights.add([p(-12,h),p(0,h+8),p(15,h),p(-13,h)],tint,1.4);
      lights.add([p(11,h),p(11,h*.5)],ice,1);
      models.block(p(11,h*.38),9,4,4,amber);
    }
    for (let i=0;i<9;i++) models.block(local((i%3)*13-15,-4,6+(i%2)*6),12,4+2*Math.floor(i/3),5,
      i%2===0 ? 0x5276bd : 0x54b9de,.06);
  } else {
    const h=type===0 ? 54 : 62;
    for(let i=0;i<7;i++) {
      const w=type===0 ? 14-i*.9 : 12-i*1.45;
      models.block(local(0,i*h/7-3,0),w,h/7+.22,w,0x40687a,.43,.91,tint);
      lights.add(loop(local(0,(i+1)*h/7-3,0),w*.58),tint,.75,.71);
    }
    for(let j=0;j<4;j++) {
      const a=j*Math.PI/2+.35;
      lights.add([local(Math.cos(a)*8,0,Math.sin(a)*8),local(Math.cos(a)*3,h,Math.sin(a)*3)],tint,1.05);
    }
    lights.add([local(0,h-5,0),local(0,h+10,0)],ice,1.6);
    glints.add(local(0,h+10,0),tint,30,1.35);
  }
}

export function cityModel(parent:T.Object3D,uniforms:Clock,flow:boolean) {
  const towers=new Model(), beacons=new Glints(), lines=new LightLines();
  if (flow) [...portals,innovation].forEach((p,i)=>landmark(towers,lines,beacons,p,i));
  towers.draw(parent);
  lines.draw(parent,uniforms);
  beacons.draw(parent,uniforms);
}

export function badge(p:T.Vector3, radius:number, tint:number, lines:LightLines, glints:Glints) {
  lines.add(loop(p,radius),tint,1.5,1.15);
  glints.add(p,tint,34,.45);
}

export const routeColor: Record<string,number> = {
  bridge:amber,railGz:0x91d2ab,szZs:0xfd826a,airAll:0xe9d6b7,
};
