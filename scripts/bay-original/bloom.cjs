// Rebuild the original five curved bronze petals in 3D at authoring time.
// Runtime uses a transparent strip, with no additional WebGL context or animation loop.
const fs=require('node:fs'), {resolve}=require('node:path')
const {chromium}=require('playwright')
const {buildSync}=require('esbuild')
const out=resolve('制作校验.local/bayoriginal/lotus')
const target=resolve('Project/bay-area-original/Assets/image/莲花绽放.webp')
fs.mkdirSync(out,{recursive:true})
async function render(){
  const {THREE:T}=window, pi=Math.PI
  const W=256,H=176, frames=16,scale=2,range=476,pitch=.409,yaw=.17
  const scene=new T.Scene()
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(W*scale,H*scale,false)
  renderer.setClearColor(0,0)
  const focal=472
  const camera=new T.PerspectiveCamera(2*Math.atan(H/2/focal)*180/pi,W/H,1,1800)
  camera.position.set(Math.sin(yaw)*Math.cos(pitch)*range,36+Math.sin(pitch)*range,Math.cos(yaw)*Math.cos(pitch)*range)
  camera.lookAt(0,36,0)
  camera.updateMatrixWorld()
  const centre=new T.Vector3(0,87.3,0).project(camera)
  // The hub glint never slides away from (807,374), even while the rims curl outwards.
  camera.setViewOffset(W,H,0,H/2*(1-centre.y)-48,W,H)
  const root=new T.Group()
  root.position.y=2.3
  scene.add(root)
  const uniforms={now:{value:0},ready:{value:1},closed:{value:0}}
  const bronze=new T.ShaderMaterial({side:T.DoubleSide,uniforms,vertexShader:`
      varying vec2 param;
      varying vec3 n;
      varying vec3 view;
      void main(){
        param=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        view=-p.xyz;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }
    `,fragmentShader:`
      uniform float now;
      uniform float ready;
      uniform float closed;
      varying vec2 param;
      varying vec3 n;
      varying vec3 view;
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 V=normalize(view);
        vec3 R=reflect(-V,N);
        float v=param.y;
        float pulse=ready*smoothstep(1.37,2.25,now)*(1.-smoothstep(2.65,3.9,now));
        float band=.48+.5*sin(R.y*6.+R.x*2.5);
        float edge=1.-smoothstep(.0,.035,min(param.x,1.-param.x));
        float fres=pow(1.-abs(dot(N,V)),3.);
        float sun=clamp(.42+.5*dot(N,vec3(-.67,.58,.55)),.04,1.);
        vec3 bronze=mix(vec3(.104,.092,.096),vec3(.56,.30,.105),sun);
        bronze=mix(bronze,vec3(1.,.823,.51),pow(band,4.)*.48);
        bronze*=.72+.28*v;
        vec3 warm=mix(bronze,vec3(1.,.89,.62),min(1.,edge*.86+fres*.61+smoothstep(.971,1.,v)*.94));
        warm+=vec3(.25,.16,.05)*pulse;
        gl_FragColor=vec4(mix(warm,warm*vec3(.87,.63,.53),closed),1.);
      }
    `})
  const pearl=new T.ShaderMaterial({uniforms,vertexShader:`
      varying vec3 view;
      void main(){
        vec4 at=modelViewMatrix*vec4(position,1.);
        view=-at.xyz;
        gl_Position=projectionMatrix*at;
      }
    `,fragmentShader:`
      varying vec3 view;
      uniform float now;
      uniform float ready;
      uniform float closed;
      void main(){
        vec3 N=normalize(cross(dFdx(-view),dFdy(-view)));
        float gloss=max(0.,dot(N,normalize(vec3(-.45,.75,.43))));
        float edge=pow(1.-abs(dot(N,normalize(view))),1.6);
        float hot=ready*smoothstep(1.52,2.32,now)*(1.-smoothstep(2.59,3.8,now));
        vec3 base=mix(vec3(.81,.36,.069),vec3(1.,.914,.69),gloss);
        base=mix(base,vec3(1.,.84,.39),edge*.88);
        base+=hot*vec3(.18,.39,.34);
        gl_FragColor=vec4(mix(base,base*vec3(.93,.44,.22),closed),1.);
      }
    `})
  const globe=new T.Mesh(new T.IcosahedronGeometry(1,3),pearl)
  globe.position.y=85
  globe.rotation.y=1.12
  globe.scale.setScalar(20)
  root.add(globe)
  const foot=new T.Mesh(new T.CylinderGeometry(38,44,4,80),new T.MeshBasicMaterial({color:7885876}))
  foot.position.y=1
  root.add(foot)
  const veins=new T.Group()
  const gold=new T.MeshBasicMaterial({color:16767384})
  for(let r=0;r<5;r++){
    const line=[]
    for(let k=0;k<=36;k++){
      const t=k/36, a=r*2*pi/5+t*1.75+.42, radius=42*(1-.78*t)
      line.push(new T.Vector3(Math.cos(a)*radius,32+t*52,Math.sin(a)*radius))
    }
    veins.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(line),46,.78,6,false),gold))
  }
  root.add(veins)
  function petals(open){
    const positions=[],indices=[],uv=[],rows=30,cols=48
    for(let r=0;r<5;r++){
      const base=positions.length/3
      for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
        const u=k/cols,v=j/rows,curl=Math.sin(pi*u),tip=v*v*open
        const angle=(r+u*1.027)*2*pi/5+v*1.21-.124*tip
        const radius=34+v*46+Math.sin(v*pi)*5+(3-14*u+curl*8)*v+(14+3.3*curl)*tip
        const y=v*(67+20*curl-17*u)-(8+4*curl)*tip
        positions.push(Math.cos(angle)*radius,y,Math.sin(angle)*radius)
        uv.push(u,v)
        if(k<cols&&j<rows){
          const i=base+j*(cols+1)+k
          indices.push(i,i+cols+1,i+1,i+1,i+cols+1,i+cols+2)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  const strip=document.createElement('canvas')
  strip.width=frames*W*scale
  strip.height=H*scale
  const brush=strip.getContext('2d')
  const stills=[]
  for(let i=0;i<frames;i++){
    const t=i/(frames-1),open=t*t*(3-2*t)
    const blossom=new T.Mesh(petals(open),bronze)
    blossom.rotation.y=.48
    veins.rotation.y=1.82+open*.21
    globe.scale.setScalar(20+open*.7)
    uniforms.now.value=1.26+.72*open
    root.add(blossom)
    renderer.render(scene,camera)
    brush.drawImage(renderer.domElement,i*W*scale,0)
    if(!i||i===frames-1)stills.push(renderer.domElement.toDataURL())
    root.remove(blossom)
    blossom.geometry.dispose()
  }
  renderer.dispose()
  return [strip.toDataURL('image/webp',.955),...stills]
}
;(async()=>{
  const bundle=buildSync({stdin:{contents:"import * as T from 'three';window.THREE=T",resolveDir:process.cwd()},write:false,bundle:true,minify:true})
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
    const page=await browser.newPage()
    page.on('console',e=>{if(e.type()==='error') console.error(e.text().slice(0,500))})
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const [strip,start,end]=await page.evaluate(render)
    const save=(name,data)=>fs.writeFileSync(resolve(out,name),Buffer.from(data.split(',')[1],'base64'))
    save('rest.png',start);save('open.png',end);save('莲花绽放.webp',strip)
    fs.copyFileSync(resolve(out,'莲花绽放.webp'),target)
    console.log('16 frames, 2x, transparent WebP',fs.statSync(target).size,'bytes')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
