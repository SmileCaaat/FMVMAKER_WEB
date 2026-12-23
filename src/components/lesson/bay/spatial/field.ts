import * as T from 'three';
import binary from './estuary.field.gz?url';

const W = 1620, H = 1440, size = W * H;
let pending: Promise<Uint8Array> | undefined;

async function load() {
  const response = await fetch(binary);
  if (!response.ok || !response.body) throw new Error('无法加载地形数据');
  // The dev server marks .gz with Content-Encoding, the offline IIFE uses a raw data URL.
  const data = new Uint8Array(response.headers.get('Content-Encoding')==='gzip' ? await response.arrayBuffer() :
    await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (data.length !== size * 3) throw new Error('地形数据不完整');
  const tex = new Uint8Array(size * 4);
  for (let i=0; i<size; i++) {
    tex[i*4]   = data[i];
    tex[i*4+1] = data[i+size];
    tex[i*4+3] = data[i+size*2];
  }
  return tex;
}

export async function loadField() {
  pending ??= load().catch(e => { pending = undefined; throw e; });
  const data = await pending;
  const tex = new T.DataTexture(data, W,H, T.RGBAFormat);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return { tex };
}
export type Field = Awaited<ReturnType<typeof loadField>>;

export function topography(field: Field, low: boolean, bake=false) {
  const geom = new T.PlaneGeometry(1080,960,bake ? 540 : low ? 90 : 180, bake ? 480 : low ? 80 : 160);
  geom.rotateX(-Math.PI/2);
  geom.translate(540,0,480);
  const uniforms = {
    dem: { value: field.tex },
    lift: { value: 1 },
    center: { value: new T.Vector2(545,505) },
    radius: { value: 508 },
    delta: { value: -1 },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 xyz;
      varying vec2 vUv;
      uniform sampler2D dem;
      uniform float lift;
      void main() {
        vUv = position.xz / vec2(1080.,960.);
        vec4 tile = textureLod(dem,vUv,2.44);
        float land = smoothstep(.467,.541,tile.g);
        float m = tile.r*tile.r*23. + tile.r*14.;
        float h = lift * (land * (3.9 + m) - 1.);
        xyz = vec3(position.x,h,position.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(xyz,1.);
      }
    `,
    fragmentShader: `
      varying vec3 xyz;
      varying vec2 vUv;
      uniform sampler2D dem;
      uniform float lift;
      uniform float radius;
      uniform float delta;
      uniform vec2 center;
      void main() {
        vec4 f = textureLod(dem,vUv,1.22);
        vec2 st = xyz.xz;
        vec2 px = 4.45/vec2(1620.,1440.);
        float l = textureLod(dem,vUv-vec2(px.x,0.),2.54).r;
        float r = textureLod(dem,vUv+vec2(px.x,0.),2.54).r;
        float u = textureLod(dem,vUv-vec2(0.,px.y),2.54).r;
        float d = textureLod(dem,vUv+vec2(0.,px.y),2.54).r;
        vec3 n = normalize(vec3((l-r)*2.9,1.,(u-d)*2.9));
        float sun = clamp(dot(n,normalize(vec3(-.6,.65,-.5))),0.,1.);
        float local = smoothstep(0.,.54,f.r);
        float edge = (f.g-.502)*4.1;
        float land = smoothstep(-.064,.083,edge);
        vec3 sea = vec3(.031,.103,.159);
        vec3 ground = mix(vec3(.079,.162,.215),vec3(.154,.276,.322),sun);
        ground += vec3(.063,.077,.086)*local*sun;
        ground *= 1.-f.a*.092;
        if (delta>=0.) {
          // Wash the entire low-lying delta and both shores with the same light.
          // Its shape follows the terrain and water mask, with no icon at the center.
          vec2 uv=(st-vec2(550.,539.))/vec2(365.,344.);
          float plain=1.-smoothstep(.2,.92,f.r);
          float deltaLight=(1.-smoothstep(.54,1.26,length(uv)))*(.54+.46*plain);
          float tidal=1.-smoothstep(0.,.35,abs(edge));
          ground+=vec3(.032,.091,.096)*deltaLight*(.62+.38*sun);
          sea=mix(sea,vec3(.048,.205,.258),deltaLight*.73);
          vec3 amber=vec3(.58,.336,.112)*(.78+.32*sun+.16*tidal);
          ground=mix(ground,amber,delta*deltaLight*.76);
          sea+=vec3(.097,.044,.005)*deltaLight*delta;
        }
        vec3 col = mix(sea,ground,land);
        float dist = length((st-center)*vec2(.84,1.));
        float dim = 1.-smoothstep(radius*.76,radius*1.45,dist);
        vec2 frame = min(vUv,1.-vUv)*vec2(1080.,960.);
        float falloff = smoothstep(.0,76.,min(frame.x,frame.y));
        col *= mix(.62,.96,dim);
        col = mix(vec3(.013,.052,.097),col,falloff*(.34+.66*dim));
        gl_FragColor = vec4(col,1.);
      }
    `,
  });
  const mesh = new T.Mesh(geom,mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
