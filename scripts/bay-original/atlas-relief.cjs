// The atlas is rendered once, at 3x projection size. No GIS or GPU workload during class.
const {chromium}=require('playwright')
const fs=require('node:fs')
const {resolve}=require('node:path')
const dir=resolve('制作校验.local/bayoriginal/p16')
const {maps,projection}=require('./atlas-layout.cjs')
async function load(name){
  const file=resolve(dir,name+'.geojson')
  if(!fs.existsSync(file)){
    const r=await fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_'+name+'.geojson')
    if(!r.ok)throw new Error(r.statusText)
    fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()))
  }
  const features=JSON.parse(fs.readFileSync(file,'utf8')).features
  return features.flatMap(({geometry:g})=>g.type==='Polygon'?[g.coordinates]:g.coordinates)
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:'window.projection='+projection.toString()})
  const coords=await Promise.all([load('land'),load('lakes')])
  const raw=fs.readFileSync(resolve(dir,'relief.i16'))
  for(let i=0;i<raw.length;i+=1024*1024){
    const str=raw.subarray(i,i+1024*1024).toString('base64')
    await page.evaluate(({str,i})=>{
      if(!i)window.raw=new Uint8Array(4096*2304*2)
      const s=atob(str)
      for(let j=0;j<s.length;j++)window.raw[i+j]=s.charCodeAt(j)
    },{str,i})
  }
  await page.evaluate(regions=>{
    // Draw Natural Earth 1:50m coastline topology into a binary land mask.
    const canvas=document.createElement('canvas')
    canvas.width=8192;canvas.height=4096
    const c=canvas.getContext('2d',{willReadFrequently:true})
    c.fillStyle='black';c.fillRect(0,0,8192,4096)
    for(const [j,group] of regions.entries()){
      c.fillStyle=j?'black':'white'
      for(const poly of group){
        c.beginPath()
        for(const ring of poly){
          for(const [k,[lon,lat]] of ring.entries()){
            const x=(lon+180)*8192/360,y=(90-lat)*8192/360
            if(!k)c.moveTo(x,y)
            else c.lineTo(x,y)
          }
          c.closePath()
        }
        c.fill('evenodd')
      }
    }
    const points=c.getImageData(0,0,8192,4096).data
    const m=window.mask=new Uint8Array(8192*4096)
    for(let i=0;i<m.length;i++)m[i]=points[4*i]
  },coords)
  for(const map of maps){
   const data=await page.evaluate(map=>{
    const height=new Int16Array(window.raw.buffer)
    const scale=3,w=map.w*scale,h=map.h*scale,canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    const ctx=canvas.getContext('2d')
    const out=ctx.createImageData(w,h)
    const a=out.data
    const {inverse}=window.projection(map)
    const r=Math.PI/180
    const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
    const shadow=new Float32Array(w*h),land=new Uint8Array(w*h),z=new Float32Array(w*h)
    function sample(u,v){
      const x=Math.floor(u),y=Math.floor(v),i=clamp(y,0,2302)*4096+(x&4095),j=clamp(y,0,2302)*4096+((x+1)&4095)
      const a=u-x,b=v-y
      return (height[i]*(1-a)+height[j]*a)*(1-b)+(height[i+4096]*(1-a)+height[j+4096]*a)*b
    }
    const mix=(a,b,q)=>a+(b-a)*q
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      let [lon,lat]=inverse((x+.5)/scale,(y+.5)/scale)
      if(!Number.isFinite(lon)){z[i]=-5000;continue}
      lon=(lon+540)%360-180
      const u=(lon+180)*4096/360,v=(1-Math.asinh(Math.tan(r*lat))/Math.PI)*2048-768
      const raw=sample(u-.5,v-.5)
      const m=window.mask[Math.floor((90-lat)*8192/360)*8192+(Math.floor(2*u)&8191)]
      land[i]=+(m>127)
      z[i]=m>127?Math.max(3,raw):Math.min(-10,raw)
      const edge=map.id==='west'?10:20
      const grid=Math.min(Math.abs(lon-Math.round(lon/edge)*edge),Math.abs(lat-Math.round(lat/edge)*edge))
      shadow[i]=clamp(1-grid/(map.id==='west'?.09:.22))
    }
    const get=(x,y)=>clamp(y,0,h-1)*w+clamp(x,0,w-1)
    const start=map.id==='west'
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const left=get(x-3,y),right=get(x+3,y),up=get(x,y-3),down=get(x,y+3)
      const m=land[i]
      const slope=(k)=>land[k]===m?z[k]:m?0:z[i]
      const elev=z[i]
      const dx=slope(right)-slope(left),dy=slope(down)-slope(up)
      const strength=m?(start?530:880):2500
      const nx=dx/strength,ny=dy/strength
      const light=(.46*nx+.72*ny+.53)/Math.sqrt(1+nx*nx+ny*ny)
      const l=clamp((light-.31)*.91,-.6,.7)
      const hill=m?clamp(Math.log1p(elev/450)/2.4):0
      const bank=1-clamp(-elev/4900)
      const shoal=Math.pow(1-clamp(-elev/1500),2)
      const edge=land[left]!==m||land[right]!==m||land[up]!==m||land[down]!==m
      let red,green,blue
      if(m){
        const relief=hill*hill
        red=28+60*hill+17*relief+54*l
        green=82+34*hill+15*relief+69*l
        blue=87+24*hill+11*relief+57*l
      }else{
        red=3+3*bank+4*shoal+7*l
        green=29+21*bank+19*shoal+16*l
        blue=47+19*bank+14*shoal+19*l
      }
      const d=Math.hypot(x/w-.49,(y/h-.41)*.9)
      const vig=1-.6*clamp((d-.27)*2.3)**1.65
      const shine=(edge?m?.52:.22:0)+shadow[i]*(m?.065:.104)
      const chroma=1-.28*clamp(y/h)**3
      a[i*4]=mix(red,126,shine)*vig*chroma
      a[i*4+1]=mix(green,195,shine)*vig*chroma
      a[i*4+2]=mix(blue,191,shine)*(.22+.78*vig)*chroma
      a[i*4+3]=255
    }
    ctx.putImageData(out,0,0)
    return canvas.toDataURL('image/webp',.96).split(',')[1]
   },map)
   fs.writeFileSync(resolve(dir,map.id+'-base.webp'),Buffer.from(data,'base64'))
   console.log('Rendered relief for',map.title)
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
