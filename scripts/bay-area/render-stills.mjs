// Bake the fixed camera relief for the default WebGL-free route sequence.
// Run npm run build:bay first. This only loads the locally generated scene.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({channel:'chrome', headless:true})
try {
  const page = await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
  const dir = new URL('../../Project/bay-area/Assets/image/',import.meta.url)
  // Include the static edge shading in the opaque image. Otherwise each
  // branch change can re-rasterize three full-screen gradients on weak GPUs.
  await page.setContent('<style>*{margin:0}canvas,main{width:100vw;height:100vh;display:block}.geo-shade{position:absolute;inset:0}</style><main class="geo-map is-flow"><canvas></canvas><div class="geo-shade"></div></main>')
  await page.addStyleTag({path:fileURLToPath(new URL('../../src/components/lesson/board/world.css',import.meta.url))})
  await page.addScriptTag({path:fileURLToPath(new URL('../../public/pack-template/bay-scene.js',import.meta.url))})
  for (const [step,name] of ['湾区地形','熔炉汇流','熔炉受阻'].entries()) {
    await page.evaluate(async step=>{
      const stage=document.querySelector('main')
      const params={type:'flow',step,bake:true,marks:[-1,-1,-1],path:'',replay:0,overview:false}
      if (step===0) {
        window.view=await window.ChixinEstuary.mount(stage,params,()=>{},
          ()=>{throw Error('WebGL is required for baking')},()=>{})
      } else window.view.update(params)
      await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(res))))
    },step)
    await page.waitForSelector('main[data-ready="true"]')
    const data=await page.screenshot({type:'jpeg',quality:95})
    assert.ok(data.length>47000)
    const {writeFile}=await import('node:fs/promises')
    await writeFile(new URL(name+'.jpg',dir),data)
    console.log(name,data.length)
  }
  await page.evaluate(()=>window.view.destroy())
} finally {await browser.close()}
