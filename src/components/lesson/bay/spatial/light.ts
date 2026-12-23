import * as T from 'three';

export const amber = 0xffb553, mint = 0x42f4e2, blue = 0x5ca6ff, ice = 0xf3ffff, coral = 0xff8169;
export const point = (x: number, y:number, z:number) => new T.Vector3(x,y,z);

export function rgb(hex: number) {
  return [(hex>>16)/255, ((hex>>8)&255)/255, (hex&255)/255];
}
export function clock() {
  return { now: { value: 0 }, size: { value: new T.Vector2(1440,810) }, appear: { value: 1 } };
}
export type Clock = ReturnType<typeof clock>;

// Screen-space ribbons keep fine cables, halos and moving traces legible at
// different camera angles. All the strands of a layer share one draw call.
export class LightLines {
  private positions: number[] = [];
  private before: number[] = [];
  private after: number[] = [];
  private params: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private ranges: [number,number][] = [];
  private geom = new T.BufferGeometry();

  add(points: T.Vector3[], tint: number, width=2, power=1, type=0) {
    const start = this.positions.length/3;
    const c = rgb(tint);
    this.ranges.push([start,points.length]);
    for (let j=0; j<points.length; j++) {
      const t = j/(points.length-1);
      for (let i=0; i<2; i++) {
        this.positions.push(...points[j].toArray());
        this.before.push(...points[Math.max(0,j-1)].toArray());
        this.after.push(...points[Math.min(j+1,points.length-1)].toArray());
        this.params.push(i*2-1,t,width,type);
        this.colors.push(...c,power);
      }
      const a = start+j*2;
      if (j>0) this.indices.push(a-2,a-1,a,a,a-1,a+1);
    }
    return this.ranges.length-1;
  }

  move(strand:number,points:T.Vector3[]) {
    const [start,length] = this.ranges[strand];
    for (const [key,k] of [['position',0],['prev',-1],['next',1]] as const) {
      const attr = this.geom.getAttribute(key);
      for (let i=0; i<length; i++) {
        const p = points[Math.min(length-1,Math.max(0,i+k))];
        const j = start+i*2;
        attr.setXYZ(j,p.x,p.y,p.z);
        attr.setXYZ(j+1,p.x,p.y,p.z);
      }
      attr.needsUpdate = true;
    }
  }

  draw(parent: T.Object3D, uniforms: Clock, front=false) {
    if (!this.indices.length) return;
    for (const [key,array,width] of [
      ['position',this.positions,3],['prev',this.before,3],['next',this.after,3],
      ['path',this.params,4],['tint',this.colors,4],
    ] as const) this.geom.setAttribute(key,new T.Float32BufferAttribute(array,width));
    this.geom.setIndex(this.indices);
    const material = new T.ShaderMaterial({
      uniforms, transparent:true, depthTest:!front, depthWrite:false,
      blending:T.AdditiveBlending, side:T.DoubleSide, forceSinglePass:true,
      vertexShader:`
        uniform vec2 size;
        attribute vec3 prev;
        attribute vec3 next;
        attribute vec4 path;
        attribute vec4 tint;
        varying vec4 vColor;
        varying vec4 vPath;
        void main() {
          mat4 m = projectionMatrix * modelViewMatrix;
          vec4 p = m*vec4(position,1.);
          vec4 a = m*vec4(prev,1.);
          vec4 b = m*vec4(next,1.);
          vec2 delta = (b.xy/max(.1,b.w)-a.xy/max(.1,a.w))*size;
          vec2 normal = vec2(-delta.y,delta.x)/max(.0001,length(delta));
          p.xy += normal*path.x*path.z*size.x/1440.*p.w/size*6.;
          gl_Position=p;
          vPath=path; vColor=tint;
        }
      `,
      fragmentShader:`
        uniform float now;
        uniform float appear;
        varying vec4 vColor;
        varying vec4 vPath;
        void main() {
          float s=abs(vPath.x);
          float t=vPath.y;
          float kind=vPath.w;
          float a=1.-smoothstep(.065,.205,s);
          float glow=exp(-s*s*5.)*.39;
          float strength=.9;
          if (kind>.5) {
            float offset=fract(t*2.-now*.54);
            float pulse=smoothstep(.53,.99,offset)*(1.-smoothstep(.985,1.,offset));
            if (kind<1.5) {
              strength=(.65+1.52*pulse)*(1.-smoothstep(appear,appear+.025,t));
            } else if (kind<2.5) {
              strength=(.47+pulse)*step(.28,fract(t*22.-now*.45));
            } else if (kind<3.5) {
              strength=.36+1.35*pulse;
            } else if (kind<4.5) {
              float arrow=fract(t*8.-now*1.52+abs(s)*.59);
              strength=(.11+smoothstep(.5,.92,arrow))*(1.-smoothstep(appear,appear+.025,t));
              a=1.-smoothstep(.18,.31,s);
            } else {
              float phase=kind<5.5?now/.93:kind<6.5?(now-.91)/.76:(now-2.45)/1.21;
              float head=exp(-pow(abs(phase-t)*9.,2.));
              strength=(.92+1.05*head)*(1.-smoothstep(phase,phase+.018,t));
              glow*=.59;
            }
          }
          gl_FragColor=vec4(vColor.rgb,(a+glow)*strength*vColor.w);
        }
      `,
    });
    const mesh = new T.Mesh(this.geom,material);
    mesh.frustumCulled = false;
    mesh.renderOrder = front ? 6 : 2;
    parent.add(mesh);
  }
}

export class Glints {
  private positions: number[] = [];
  private props: number[] = [];
  private tints: number[] = [];
  add(p:T.Vector3, tint: number, size:number, power:number, phase=0) {
    this.positions.push(...p.toArray());
    this.props.push(size,power,phase);
    this.tints.push(...rgb(tint));
  }
  draw(parent:T.Object3D, uniforms:Clock, front=false) {
    if (!this.props.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('params',new T.Float32BufferAttribute(this.props,3));
    g.setAttribute('tint',new T.Float32BufferAttribute(this.tints,3));
    const m = new T.ShaderMaterial({
      uniforms, transparent:true, depthWrite:false, depthTest:!front, blending:T.AdditiveBlending,
      vertexShader:`
        uniform vec2 size;
        uniform float now;
        attribute vec3 params;
        attribute vec3 tint;
        varying vec4 glow;
        void main() {
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=params.x*size.x/1440.;
          glow=vec4(tint,params.y*(.84+.16*sin(now*2.5+params.z)));
        }
      `,
      fragmentShader:`
        varying vec4 glow;
        void main() {
          vec2 p=gl_PointCoord*2.-1.;
          float r=length(p);
          float a=max(0.,1.-r);
          float star=pow(a,2.7)+exp(-r*r*124.)*1.5;
          gl_FragColor=vec4(glow.rgb,glow.a*star);
        }
      `,
    });
    const points = new T.Points(g,m);
    points.frustumCulled = false;
    points.renderOrder = 7;
    parent.add(points);
  }
}

export function loop(location:T.Vector3, radius:number, start=0, end=Math.PI*2) {
  return Array.from({length:97},(_,i) => point(
    location.x+Math.cos(start+(end-start)*i/96)*radius,
    location.y, location.z+Math.sin(start+(end-start)*i/96)*radius,
  ));
}

export function clear(group:T.Object3D) {
  group.traverse(obj=>{
    if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line) {
      obj.geometry.dispose();
      const materials: T.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach(m=>m.dispose());
    }
  });
  group.clear();
}
