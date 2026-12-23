// Check all supported routes and four physical blockages with no WebGL.
// Uses real DOM coordinates, including variable length Chinese labels.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
const {chromium}=createRequire(import.meta.url)('playwright')
const url=process.argv[2]||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1&from=bay-09'
const original=process.env.EDITION==='original'
const dir=resolve('制作校验.local/'+(original?'bayoriginal':'bayfull'),process.argv[3]||'basin')
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
const errors=[]
try {
  const width=Number(process.env.W||1366)
  const page=await browser.newPage({viewport:{width,height:Math.round(width*.625)},reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().includes('bay-scene.js')) errors.push('Unexpected 3D module')})
  page.on('console',msg=>{if(msg.text().startsWith('routes'))console.log(msg.text())})
  await page.goto(url)
  await page.locator('.voy-position,.voy-cover,.original-stage,.basin-ready').first().waitFor()
  if(await page.locator('.voy-cover,.original-stage').count()){
    await page.keyboard.press('m');await page.locator('.voy-row button').nth(original?10:4).click()
  }
  if(!original)await page.getByRole('button',{name:'进入湾区',exact:true}).click()
  await page.waitForSelector('.lotus-motion[data-ready]')
  await page.waitForSelector('.basin-terrain img')
  await page.evaluate(async()=>Promise.all([...document.querySelectorAll('.basin-terrain img')].map(p=>p.decode())))
  const products=createRequire(import.meta.url)('../../Project/bay-area-'+(original?'original':'full')+'/project.fmvmaker.json').nodes.find(n=>n.id==='bay-09').data.lesson.scenarios.map(row=>row.map(s=>s.product))
  const result=await page.evaluate(async ({limited,products})=>{
    const one=q=>document.querySelector(q)
    const all=q=>Array.from(document.querySelectorAll(q))
    const issues=[]
    let route='',routes=0,holds=0,opened=0
    const check=(condition,what)=>{if(!condition)issues.push(route+' '+what)}
    const tap=async(el)=>{
      if(typeof el==='string') el=all('button').find(b=>(b.getAttribute('aria-label')===el||b.innerText.trim()===el)&&b.checkVisibility({visibilityProperty:true}))
      if(!el) throw Error('Missing control '+route)
      el.click()
      await Promise.resolve()
    }
    async function ready(q){
      const end=performance.now()+5000
      while(!one(q)){if(performance.now()>end)throw Error('Timeout '+route+' '+q);await new Promise(r=>setTimeout(r,10))}
    }
    const screen=one('.flow-world').getBoundingClientRect()
    const rect=el=>el.getBoundingClientRect()
    function legible() {
      const labels=all('.flow-actors>div,.flow-actors>.partner,.roadblock span,.talk-stops,.phase-3 h2,.phase-3 p,.basin-explain p,.bay-foot:has(.toggle-flow),.basin-explain .bay-foot,.geo-tag>button,.east-bank,.basin-entry:not(.lotus-trigger),.overview-banks span')
        .filter(el=>el.checkVisibility({visibilityProperty:true}))
      for (const [i,item] of labels.entries()) {
        const box=rect(item)
        check(box.left>=screen.left-1&&box.right<=screen.right+1&&box.top>=screen.top-1&&box.bottom<=screen.bottom+1,'outside '+item.className)
        for(const other of labels.slice(i+1)){
          const b=rect(other)
          if(box.left<b.right-1&&box.right>b.left+1&&box.top<b.bottom-1&&box.bottom>b.top+1)
            issues.push(route+' collision '+item.innerText+' / '+other.innerText)
        }
      }
      const motion=all('.stream-packets i').some(b=>b.getAnimations().length)
      check(!motion,'motion under reduced motion')
    }
    const visiblePath=()=>{
      const layer=one('canvas.stream-strokes')
      check(layer.dataset.step==='market','missing completed route')
      const box=rect(layer)
      const ctx=layer.getContext('2d')
      for(const el of all('.geo-tag button,.east-bank,.basin-entry:not(.lotus-trigger)')) {
        const b=rect(el)
        const x=Math.max(0,Math.round((b.left+1-box.left)*layer.width/box.width))
        const y=Math.max(0,Math.round((b.top+1-box.top)*layer.height/box.height))
        const w=Math.round((b.right-1-box.left)*layer.width/box.width)-x
        const h=Math.round((b.bottom-1-box.top)*layer.height/box.height)-y
        if(w<=0||h<=0)continue
        const pixels=ctx.getImageData(x,y,w,h).data
        for(let i=3;i<pixels.length;i+=4) {
          if(pixels[i]>160) {issues.push(route+' obscured path under '+el.innerText);break}
        }
      }
    }
    check(!one('.flow-world .geo-map>canvas'),'WebGL mounted at rest')
    await tap('湾区熔炉')
    check(all('.overview-banks span').length===9,'missing markets or factors')
    legible()
    await tap('回到地图')
    for(let i=0;i<(limited?1:5);i++) for(let g=0;g<4;g++) for(let j=0;j<4;j++){
      route=[i,g,j].join('-')
      await tap(all('.bank-0 button')[i])
      await tap(all('.geo-tag.is-gate button')[g])
      await tap(all('.bank-2 button')[j])
      const expected=one('.world-choices').innerText
      const product=products[i][g]
      check(!one('.basin-entry small,.basin-entry strong')&&!expected.includes(product),'premature answer')
      check(!!product,'missing outcome')
      legible()
      visiblePath()
      await tap('湾区熔炉')
      legible()
      check(one('.actor-product b').innerText===product,'mismatch')
      check(all('.flow-actors>.partner').length===2,'missing supporting inputs')
      await tap('追问堵点')
      await tap('看原话')
      await tap('回到湾区熔炉')
      const positions=new Set()
      for (const [index,label] of ['制度','标准','通关','货币'].entries()) {
        route=[i,g,j,index].join('-')
        await tap(label)
        check(one('.roadblock span').innerText===label+'受阻','wrong gate')
        const barrier=one('.stop-gate')
        positions.add(one('.roadblock').getAttribute('style'))
        check(barrier&&rect(barrier).width>0,'missing stop gate')
        check(all('.stream-packets .is-queue').length===6,'wrong queue size')
        check(!!one('.stream-strokes[data-step=held]'),'downstream still moving')
        const badge=rect(one('.roadblock span'))
        for(const bit of all('.is-queue')){
          const b=rect(bit)
          check(b.right<badge.left||b.left>badge.right||b.bottom<badge.top||b.top>badge.bottom,'queue hidden')
        }
        legible()
        holds++
        await tap('如果全部统一？')
        await ready('.voy-steps')
        await tap(all('.voy-steps button')[5])
        await ready('.voy-reconnect .roadblock')
        check(one('.roadblock span').innerText===label+'受阻','changed across decision')
        await tap('试着疏通')
        check(!one('.stop-gate,.roadblock,.is-queue')&&!!one('[data-flow=released] [data-step=market]'),'closed after release')
        check(one('.actor-product b').innerText===product,'lost product')
        await tap('再次设堵')
        check(one('.roadblock span').innerText===label+'受阻','failed to stop again')
        await tap(all('.voy-steps button')[0])
        await tap('回到湾区看堵点')
        await ready('.phase-3')
        check(one('.roadblock span').innerText===label+'受阻','changed across return')
        opened++
      }
      check(positions.size===4,'repeat gate location')
      check(one('.roadblock span').innerText==='货币受阻','repeat did not match')
      await tap('回到互动')
      check(one('.world-choices').innerText===expected,'lost selection')
      routes++
      if(routes%10===0)console.log('routes',routes,'issues',issues.length)
    }
    return {width:screen.width,routes,holds,opened,issues}
  },{limited:!!process.env.QUICK,products})
  await writeFile(resolve(dir,'basin.json'),JSON.stringify(result,null,2))
  console.log(JSON.stringify({...result,issues:result.issues.length,first:result.issues.slice(0,10)}))
  assert.equal(result.issues.length,0)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
