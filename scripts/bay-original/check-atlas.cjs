// Run in both Vite and the portable player. Save full-resolution native screenshots.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const root=resolve('制作校验.local/bayoriginal/p16',process.env.SNAPS||'check')
fs.mkdirSync(root,{recursive:true})
const url=process.env.BASE==='file'?pathToFileURL(resolve('交付.local/湾区智慧课堂-教师原稿版/index.html')).href:
 process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-original&classroom=1'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:process.env.FALLBACK?['--disable-webgl']:[]})
 const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:process.env.STILL?'reduce':'no-preference'})
 p.setDefaultTimeout(8000)
 const issues=[]
 p.on('pageerror',e=>issues.push(String(e)))
 p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).hostname!=='127.0.0.1')issues.push(new URL(r.url()).origin)})
 p.on('response',r=>{if(r.status()>399&&!r.url().includes('favicon'))issues.push(r.url().slice(-100))})
 const wait=t=>p.waitForTimeout(t), L=s=>p.locator(s), show=s=>L(s).first().waitFor()
 const press=async key=>{await p.keyboard.press(key);await wait(150)}
 const snap=async(name,t=200)=>{await wait(t);await p.screenshot({path:resolve(root,name+'.png')})}
 const check=async(i,n)=>{
   await show('.original-stage[data-page="16"][data-build="'+i+'"]')
   assert.equal(await L('.original-atlas button').count(),n)
   await p.waitForFunction(n=>[...document.querySelectorAll('.original-atlas img')].filter(i=>i.naturalWidth>800).length===n,n)
   await p.waitForFunction(n=>document.querySelectorAll('.original-atlas button[data-ready=true]').length===n,n)
 }
 try{
   await p.goto(url)
   await show('.original-slide')
   await press('m')
   await p.locator('.voy-row button').nth(14).click()
   await p.mouse.move(700,555)
   await check(0,0)
   for(let i=1;i<=5;i++){
     await press('PageDown');await check(i,Math.max(0,Math.min(2,i-2)))
     if(i===3||i===4){
       await snap('reveal'+i,50)
       await snap('step'+i,1160)
       assert.equal(await L('.original-atlas img').last().evaluate(i=>i.src.includes('.png')),!!process.env.STILL)
     }
     if(i===3){
       await L('.original-atlas button').first().click();await show('.atlas-focus')
       assert.equal(await L('.atlas-focus nav button').count(),2)
       await press('Escape');await check(3,1)
     }
   }
   await snap('page16',350)
   await p.mouse.move(440,340)
   await p.waitForTimeout(2050)
   await p.addStyleTag({content:'.teacher-panel-fab{visibility:hidden}'})
   await snap('finished',350)
   await press('p');await show('.voy-source-picture');await snap('original');await press('Escape')
   await L('.original-atlas button').first().click();await show('.atlas-detail img')
   await snap('expanded-west',1200);await press('ArrowRight')
   await p.waitForFunction(()=>document.querySelector('.atlas-focus button[aria-pressed=true]')?.textContent==='粤港澳大湾区')
   await snap('expanded-sea',1200)
   await L('.atlas-exit').click();await check(5,2)
   await p.mouse.move(480,504)
   await press('PageUp');await check(4,2)
   await press('PageUp');await check(3,1)
   await press('PageDown');await press('PageDown');await check(5,2)
   await p.setViewportSize({width:1366,height:768})
   await snap('small',1450)
   await p.mouse.click(657,285);await show('.original-stage[data-page="17"][data-build="0"]')
   await press('PageUp');await check(5,2)
   assert.deepEqual(issues,[])
   console.log('PASS original builds, reveal, focus both maps, return, compare PPT, previous and next.')
 }catch(e){await snap('failure',0);console.error(issues,await L('body').innerText().then(s=>s.slice(0,250)));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
