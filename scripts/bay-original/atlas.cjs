// Export the two linked navigational diagrams as self-contained, offline SVG files.
const {chromium}=require('playwright')
const fs=require('node:fs')
const {resolve}=require('node:path')
const {maps,projection}=require('./atlas-layout.cjs')
const work=resolve('制作校验.local/bayoriginal/p16')
const render=map=>{
 const img=fs.readFileSync(resolve(work,map.id+'-base.webp')).toString('base64')
 const {w,h,title,caption,label:[xx,yy]}=map
 const {project}=projection(map)
 const [x,y]=project(...map.origin).map(v=>Math.round(v))
 const routes=[],names=[]
 for(const [i,[label,lon,lat,tx,ty,u,v]] of map.destinations.entries()){
   const [ex,ey]=project(lon,lat).map(n=>Math.round(n))
   const d='M'+x+' '+y+' Q'+u+' '+v+' '+ex+' '+ey
   const t=.76,k=1-t
   const a=x*k*k+2*k*t*u+ex*t*t,b=y*k*k+2*k*t*v+ey*t*t
   const rotation=Math.atan2(k*(v-y)+t*(ey-v),k*(u-x)+t*(ex-u))*180/Math.PI
   const delay=.04+i*.047
   routes.push('<g style="--start:'+delay+'s"><g fill="none" stroke-linecap="round">'+
    '<path d="'+d+'" pathLength="1" class="route" stroke="#091c27" opacity=".62" stroke-width="4.8"/>'+
    '<path d="'+d+'" pathLength="1" class="route" stroke="#ffe195" stroke-width="2.45"/>'+
    '</g><g class="end"><path d="M8 0L-6 -5L-3 0L-6 5Z" fill="#fff0bc" transform="translate('+a+' '+b+') rotate('+rotation+')"/>'+
    '<circle cx="'+ex+'" cy="'+ey+'" r="7.2" fill="#0b3440" stroke="#ffcf72" stroke-width="1.6"/>'+
    '<circle cx="'+ex+'" cy="'+ey+'" r="3.7" fill="#fff6d1"/></g></g>')
   names.push('<text x="'+tx+'" y="'+(ty+10)+'">'+label+'</text>')
 }
 const icon=map.id==='west'?
   '<rect x="3" y="0" width="23" height="22" rx="5"/><path d="M4 6H25M14.5 6V14M4 14H25M9 22L4 29M20 22L25 29M7 26H22"/><path d="M8 18H9M20 18H21"/>':
   '<path d="M6 22L2 14L16 10L30 14L26 22M7 12V5H25V12M12 5V1H20V5M16 10V22M1 25Q5 29 10 25Q16 29 21 25Q25 29 31 25"/>'
 const gold=map.id==='west'?48:39
 return [
 '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+w*3+'" height="'+h*3+'" viewBox="0 0 '+w+' '+h+'">',
 '<title>'+title+' · '+caption+'</title>',
 '<defs>',
 '<radialGradient id="hub"><stop stop-color="#fff6cd"/><stop offset=".17" stop-color="#ffbc46" stop-opacity=".86"/><stop offset="1" stop-color="#ffaf2c" stop-opacity="0"/></radialGradient>',
 '<radialGradient id="ink"><stop stop-color="#001520" stop-opacity=".86"/><stop offset="1" stop-color="#001520" stop-opacity="0"/></radialGradient>',
 '<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#031b29" stop-opacity=".4"/><stop offset=".43" stop-color="#031622" stop-opacity=".07"/><stop offset="1" stop-color="#021624" stop-opacity=".34"/></linearGradient>',
 '<style>',
 'text{font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;text-anchor:middle;font-weight:580;paint-order:stroke;stroke:#062333;stroke-linejoin:round;text-shadow:0 1.5px 5px #031720}.focus{font-family:"Noto Serif SC","STSong","SimSun",serif;font-weight:830}',
 '.end{animation:end .24s calc(var(--start) + .64s) both}.route{stroke-dasharray:1;animation:draw .94s var(--start) cubic-bezier(.24,.37,.4,.99) backwards}',
 '@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes end{from{opacity:0}to{opacity:1}}',
 '</style></defs>',
 '<image width="'+w+'" height="'+h+'" xlink:href="data:image/webp;base64,'+img+'"/>',
 '<rect width="'+w+'" height="'+h+'" fill="url(#shade)"/>',
 '<ellipse cx="'+xx+'" cy="'+yy+'" rx="'+(map.id==='west'?130:201)+'" ry="75" fill="url(#ink)"/>',
 routes.join(''),
 '<g font-size="27" fill="#f2faf6" stroke-width="1.4">'+names.join('')+'</g>',
 '<line x1="'+x+'" y1="'+(yy+31)+'" x2="'+x+'" y2="'+(y-17)+'" stroke="#ffdc8d" stroke-width="1.6"/>',
 '<circle cx="'+x+'" cy="'+y+'" r="44" fill="url(#hub)"/>',
 '<circle cx="'+x+'" cy="'+y+'" r="22" stroke="#ffde87" stroke-width="1.6" fill="none"/>',
 '<circle cx="'+x+'" cy="'+y+'" r="12.2" fill="#ffbf49" stroke="#fff4bf" stroke-width="2.7"/>',
 '<circle cx="'+x+'" cy="'+y+'" r="5.6" fill="#fffdf0"/>',
 '<text class="focus" x="'+xx+'" y="'+(yy+gold*.34)+'" font-size="'+gold+'" letter-spacing="3" stroke-width="1.4" fill="#ffdf8b">'+title+'</text>',
 '<g transform="translate(27 354)" fill="none" stroke="#ffda86" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+icon+'</g>',
 '<text x="136" y="379" font-size="24" letter-spacing="3" fill="#fff3ca" stroke-width="1.35">'+caption+'</text>',
 '</svg>'
 ].join('')
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  for(const map of maps){
   const file=resolve(work,map.id+'.svg')
   fs.writeFileSync(file,render(map))
   const page=await browser.newPage({viewport:{width:map.w*3,height:map.h*3}})
   await page.goto(require('node:url').pathToFileURL(file).href)
   await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState==='finished'))
   await page.evaluate(()=>document.fonts.ready)
   await page.waitForTimeout(120)
   await page.screenshot({path:resolve(work,map.id+'.png')})
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
