// Compare identical projection sequences with a real browser clock. Run alone.
import { createRequire } from 'node:module'
import { mkdir,writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const { chromium }=createRequire(import.meta.url)('playwright')
const url=process.argv[2]||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1&from=bay-09'
const name=process.argv[3]||'performance'
const original=process.env.EDITION==='original'
const report=resolve('制作校验.local/'+(original?'bayoriginal':'bayfull'),name)
await mkdir(report,{recursive:true})
const width=Number(process.env.W||1440),height=Math.round(width*9/16)
const browser=await chromium.launch({channel:'chrome',args:process.env.BAY_SOFT==='1'?['--disable-webgl']:process.env.BAY_CPU==='1'?['--use-angle=swiftshader']:[]})
const errors=[]
try{
  const p=await browser.newPage({viewport:{width,height}})
  p.on('pageerror',e=>errors.push(e.message.slice(0,110)))
  p.setDefaultTimeout(13000)
  await p.addInitScript(()=>{
    const data=window.stats={triangles:0,calls:0,gpuFrames:0,flushed:0,blocks:0,blocked:0,animations:0}
    let drew=false, armed=false
    if(typeof WebGL2RenderingContext!=='undefined') for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const proto=WebGL2RenderingContext.prototype,original=proto[method]
      proto[method]=function(...args){
        data.calls++; drew=true
        if(args[0]===4) data.triangles+=(method.startsWith('drawArrays')?args[2]:args[1])*(method.endsWith('Instanced')?args.at(-1):1)/3
        return original.apply(this,args)
      }
    }
    const old=window.requestAnimationFrame
    window.requestAnimationFrame=function(fn){return old.call(window, time=>{if(armed)data.animations++;fn(time)})}
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')) new PerformanceObserver(list=>{
      for(const event of list.getEntries()){if(armed){data.blocks++;data.blocked+=event.duration}}
    }).observe({type:'longtask'})
    window.measure=(duration,action)=>new Promise((done,reject)=>{
      let start,prev,first
      const times=[]
      function tick(t){
        if(!start){
          for(const k in data)data[k]=0
          drew=false;armed=true;start=t;prev=t
          if(action) try { action() } catch(e){armed=false;reject(e);return}
        } else {
          times.push(t-prev);prev=t
          first??=t-start
          if(drew)data.gpuFrames++
          drew=false
        }
        if(t-start<duration){old.call(window,tick);return}
        armed=false
        const sorted=times.sort((a,b)=>a-b)
        done({ms:Math.round(t-start),fps:+(1000*times.length/(t-start)).toFixed(1),firstFrame:Math.round(first),
          p95:Math.round(sorted[Math.floor(.95*sorted.length)]),max:Math.round(sorted.at(-1)),late:times.filter(n=>n>34).length,
          gpuFrames:data.gpuFrames,calls:data.calls,triangles:Math.round(data.triangles),longTasks:data.blocks,longMs:data.blocked,callbacks:data.animations})
      }
      old.call(window,tick)
    })
  })
  await p.goto(url)
  if(await p.locator('.voy-position,.voy-cover,.original-stage,.basin-ready').first().waitFor().then(()=>true)){
    if(await p.locator('.voy-cover,.original-stage').count()){
      await p.keyboard.press('m');await p.locator('.voy-row button').nth(original?10:4).click()
    }
    if(!original)await p.getByRole('button',{name:'进入湾区',exact:true}).click()
  }
  await p.waitForSelector('.flow-world')
  await p.waitForSelector('.flow-world .geo-map[data-ready=true],.flow-world .geo-fallback,.flow-world .basin-ready')
  const basin=await p.locator('.basin-ready').count()
  if(basin) {
    await p.waitForSelector('.basin-terrain img.at-light')
    await p.evaluate(async()=>{await Promise.all(Array.from(document.querySelectorAll('.basin-terrain img'),i=>i.decode()))})
  }
  const results={name,width,height,ready:Math.round(await p.evaluate(()=>performance.now()))}
  const click=label=>p.getByRole('button',{name:label,exact:true}).first().click()
  const record=async(key,duration,action)=>{
    results[key]=await p.evaluate(([ms,a])=>window.measure(ms,()=>{
      if(!a)return
      const button=Array.from(document.querySelectorAll('button')).find(v=>
        (v.getAttribute('aria-label')===a||v.innerText.trim()===a)&&v.checkVisibility({visibilityProperty:true}))
      if(!button)throw Error('Missing '+a)
      button.click()
    }),[duration,action])
    console.log(key,JSON.stringify(results[key]))
  }
  await p.waitForTimeout(2100)
  await record('idle',2700)
  await record('route',4950,'看一条示例')
  await p.screenshot({path:resolve(report,'route.png')})
  await record('settled',2400)
  await click('追问堵点');await click('看原话')
  await record('blocked',3700,'回到湾区熔炉')
  await click('通关')
  await p.waitForTimeout(1490)
  await p.screenshot({path:resolve(report,'block.png')})
  await record('queue',2100)
  if(basin) {
    await click('如果全部统一？')
    await p.locator('.voy-steps button').nth(5).click()
    await p.waitForSelector('.voy-reconnect .stream-layer')
    await p.waitForTimeout(850)
    await record('release',4000,'试着疏通')
    await p.screenshot({path:resolve(report,'release.png')})
    await p.locator('.voy-steps button').nth(0).click()
    await click('回到湾区看堵点')
    await click('回到互动')
    await record('fusion',4500,'湾区熔炉')
    await p.screenshot({path:resolve(report,'fusion.png')})
    await record('network',4700,'看全湾汇流')
    await p.screenshot({path:resolve(report,'network.png')})
    await click('回到地图')
    for (const key of ['idle','route','settled','blocked','queue','release','fusion','network']) {
      assert.equal(results[key].calls,0,key+' WebGL overhead')
    }
    assert.equal(results.idle.callbacks,0,'unexpected idle animation')
    assert.equal(results.settled.callbacks,0,'unexpected settled animation')
  } else await click('回到互动')
  await p.keyboard.press('m');await p.locator('.voy-row button').nth(original?21:12).click()
  await p.waitForSelector('.bay-transit .geo-map[data-ready=true],.bay-transit .geo-fallback')
  await p.waitForTimeout(1900)
  await record('bridge',2700)
  results.gpu=await p.evaluate(()=>{
    const gl=document.querySelector('.geo-map canvas')?.getContext('webgl2')
    const detail=gl?.getExtension('WEBGL_debug_renderer_info')
    return detail ? gl.getParameter(detail.UNMASKED_RENDERER_WEBGL) : 'unavailable'
  })
  console.log('GPU:',results.gpu,'ready',results.ready)
  await writeFile(resolve(report,'performance.json'), JSON.stringify(results,null,2))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
