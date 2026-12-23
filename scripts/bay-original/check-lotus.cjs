// Run the same teaching actions on both exports, including reduced motion and a touch display.
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict'),{resolve}=require('node:path')
const full=process.env.EDITION==='full'||process.argv.includes('--full')
const folder=resolve('制作校验.local/'+(full?'bayfull':'bayoriginal'),process.env.SNAPS||'review-lotus')
const url=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-'+(full?'full':'original')+'&classroom=1'
fs.mkdirSync(folder,{recursive:true})
const faults=[]
async function review(browser,touch){
 const p=await browser.newPage({viewport:touch?{width:1024,height:768}:{width:1440,height:810},hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'})
 const wait=n=>p.waitForTimeout(n)
 const btn=name=>p.getByRole('button',{name,exact:true}).first()
 const L=sel=>p.locator(sel)
 const shot=async (name,ms=350)=>{await wait(ms);await p.screenshot({path:resolve(folder,name+'.jpg'),quality:96})}
 const jump=async n=>{
   await p.keyboard.press('m')
   await L('.voy-row button').nth(n-1).click()
   await L('.voy-menu').waitFor({state:'hidden'})
   await wait(360)
 }
 p.setDefaultTimeout(11500)
 p.on('pageerror',e=>faults.push(e.message))
 p.on('request',r=>{if(/\.(mp4|m4v|webm)/i.test(r.url()))assert.match(decodeURI(r.url()),/澳门一二三事件\.mp4/)})
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await L(full?'.voy-cover':'.original-stage').first().waitFor()
  if(!touch){
   await jump(full?3:6)
   const trigger=L(full?'.voy-archive-copy .voy-more':'.original-film button').first()
   if(full)await L('.voy-steps button').nth(7).click()
   else await p.keyboard.press('PageDown')
   await trigger.waitFor()
   await shot('macau',650)
   await trigger.click()
   await p.waitForFunction(()=>document.querySelector('.voy-cinema video')?.currentTime>.1)
   const video=L('.voy-cinema video')
   assert.ok(Math.abs(await video.evaluate(v=>v.duration)-300.367)<.05)
   assert.equal(await video.evaluate(v=>v.videoWidth/v.videoHeight),4/3)
   await p.keyboard.press('Space');await wait(180)
   assert.equal(await video.evaluate(v=>v.paused),true)
   await p.keyboard.press('Escape');await trigger.waitFor()
   await p.keyboard.press('v')
   await p.waitForFunction(()=>document.querySelector('.voy-cinema video')?.currentTime>.05)
   await video.evaluate(v=>{v.currentTime=v.duration-.35})
   await p.waitForFunction(()=>document.querySelector('.voy-cinema video')?.ended)
   await btn('回到课堂').click();await trigger.waitFor()
   assert.equal(await video.count(),0)
   console.log('PASS: play and replay the 1966 Macau film, pause, end, return to same reveal')
  }
  await jump(full?5:11)
  if(full)await btn('进入湾区').click()
  await L('.lotus-motion[data-ready] img').waitFor()
  await btn('看一条示例').click()
  await p.mouse.move(5,8)
  await wait(touch?380:1950)
  const trigger=L('.lotus-trigger'),words=L('.lotus-words span')
  const frame=()=>L('.lotus-motion img').evaluate(el=>Number(getComputedStyle(el).getPropertyValue('--lotus-frame')))
  assert.equal(await frame(),0)
  assert.equal(await words.first().isVisible(),false)
  assert.equal(await L('.basin-entry strong,.basin-entry small').count(),0)
  assert.doesNotMatch(await L('.flow-world').innerText(),/联合演出项目|合拍纪录片|数字展览|湾区文创商品|数字文化档案/)
  if(!touch)await shot('route',610)
  if(touch)await trigger.tap()
  else await trigger.hover()
  await shot(touch?'touch':'hover',720)
  assert.equal(await frame(),15)
  assert.deepEqual(await words.allInnerTexts(),['制度','通关','标准','货币'])
  assert.equal(await words.last().isVisible(),true)
  assert.equal(await words.evaluateAll(nodes=>{
   const tags=[...document.querySelectorAll('.geo-tag button,.east-bank')]
   return nodes.some((s,i)=>{
    const a=s.getBoundingClientRect()
    return [...tags,...nodes.slice(i+1)].some(t=>{
     const b=t.getBoundingClientRect()
     return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
    })
   })
  }),false)
  if(touch)await trigger.tap()
  else{
   await p.mouse.move(5,8);await wait(490)
   assert.equal(await frame(),0)
   await L('.east-bank').focus();await p.keyboard.press('Tab');await wait(550)
   assert.equal(await frame(),15)
   await p.keyboard.press('Enter')
  }
  await L('.exchange').waitFor()
  assert.equal(await L('.actor-product small').innerText(),'协作示例')
  console.log('PASS: '+(touch?'two taps with reduced motion':'hover, leave, keyboard focus and Enter')+' / 16 frames / 4 words')
  if(!touch){
    await shot('exchange',1450)
    if(full)for(const i of [12,20]){
      await jump(i);await p.keyboard.press('v');await wait(300)
      assert.equal(await L('.voy-cinema,video[src]:visible').count(),0)
      assert.equal(await L('video').evaluateAll(els=>els.some(v=>!v.paused||v.currentSrc)),false)
      await shot('stage'+i)
    }
  }
 }catch(e){
   console.error((await L('body').innerText()).slice(0,350))
   console.error(e.message)
   await shot('failed',50).catch(()=>{})
   throw e
 }finally{await p.close()}
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:process.env.NO_GPU?['--disable-gpu']:[]})
 try{await review(b,false);await review(b,true);assert.deepEqual(faults,[])}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
