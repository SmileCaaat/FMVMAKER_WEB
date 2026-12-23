// Resolve the project in the real editor. No project edits or saves.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'chrome'})
const dir=resolve('制作校验.local/bayfull/editor')
const project=JSON.parse(await readFile(new URL('../../Project/bay-area-full/project.fmvmaker.json',import.meta.url)))
const url='http://127.0.0.1:5173/?localCourse=bay-area-full'
const problems=[]
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage()
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>problems.push(e.message))
  page.on('console',m=>{if(m.text().includes("Couldn't create edge"))problems.push(m.text().slice(0,100))})
  const settled=async()=>{
    await page.waitForSelector('.bay-graph .react-flow__edge')
    await page.waitForFunction(()=>document.querySelectorAll('.bay-node img').length===25)
    await page.waitForTimeout(430)
  }
  const shot=async name=>page.screenshot({path:resolve(dir,name+'.jpg'),quality:93})
  for(const [width,height] of [[1280,720],[1366,768],[1920,1080],[1440,810]]){
    await page.setViewportSize({width,height})
    if(page.url()!==url) await page.goto(url)
    await settled()
    const layout=await page.evaluate(()=>{
      const rect=el=>el.getBoundingClientRect()
      const surface=rect(document.querySelector('.react-flow'))
      const list=sel=>[...document.querySelectorAll(sel)]
      const issues=[]
      const nodes=list('.react-flow__node')
      for (const n of nodes){
        const b=rect(n)
        for (const other of list('.react-flow__node,.react-flow__minimap,.react-flow__minimap-svg,.react-flow__controls,.node-toolbar')){
          if(other===n)continue
          const r=rect(other)
          if(b.left<r.right&&b.right>r.left&&b.bottom>r.top&&b.top<r.bottom)issues.push([n.dataset.id,other.className])
        }
        if(b.left<surface.left||b.top<surface.top||b.bottom>surface.bottom||b.right>surface.right)issues.push([n.dataset.id,'screen'])
        const title=n.querySelector('.fmv-node-label')
        if(title.scrollWidth>title.clientWidth+1)issues.push([n.dataset.id,'truncated'])
      }
      return {nodes:nodes.length,edges:list('.react-flow__edge').length,issues}
    })
    await shot('canvas-'+width)
    console.log(width,height,JSON.stringify(layout))
    assert.equal(layout.nodes,26)
    assert.equal(layout.edges,25)
    for(const issue of layout.issues) problems.push({width,issue})
  }
  const pageNodes=project.nodes.filter(n=>n.type==='Image')
  for(let i=0;i<5;i++) {
    await page.locator('.voyage-group-bar button').nth(i+1).click()
    await page.waitForTimeout(720);
    const group=pageNodes.slice(i*5,i*5+5)
    for(const [k,node] of group.entries()){
      const block=page.locator('.react-flow__node[data-id="'+node.id+'"]');
      const size=await block.boundingBox()
      assert.ok(size.width>130&&size.x>=0&&size.y>80,'row at '+size.width+'x'+size.height)
      if(k===0)await shot('row'+(i+1));
      if(node.id==='voy-decision'||node.id==='voy-cover'){
        await block.locator('.fmv-node-label').click()
        await page.waitForSelector('.lesson-mini .voy-scene')
        if(node.id==='voy-decision'){
          await page.locator('.lesson-mini .voy-steps button').nth(3).click()
          await page.waitForSelector('.lesson-mini .voy-quote')
        }
        await page.waitForTimeout(380)
        await shot('fields-'+node.id)
      }
    }
  }
  await page.locator('.voyage-group-bar button').first().click()
  await settled()
  for(const node of pageNodes){
    const block=page.locator('.react-flow__node[data-id="'+node.id+'"]')
    await block.locator('.bay-play-node').click()
    const lesson=node.data.lesson
    if(lesson.kind==='bayAtlas'){
      await page.waitForSelector('.player .bay-mast')
      assert.equal(await page.locator('.player .bay-mast b').first().innerText(),String(lesson.sourcePage))
    }else await page.waitForSelector('.player .voy-'+(lesson.kind==='flowBoard'?'position':lesson.mode))
    console.log('preview',node.id)
    await page.getByRole('button',{name:'退出预览',exact:true}).click()
    await settled()
  }
  await page.getByRole('button',{name:'课堂模式',exact:true}).click()
  await page.waitForSelector('.voy-cover')
  await page.getByRole('button',{name:'教师',exact:true}).click()
  const options=await page.locator('.teacher-panel-jump option').allTextContents()
  assert.deepEqual(options.slice(1),pageNodes.map(n=>n.data.title))
  assert.deepEqual(problems,[])
  console.log('PASS editor layout, 25 individual previews, five chapters and teacher navigation')
}catch(e){for(const p of browser.contexts()[0].pages())await p.screenshot({path:resolve(dir,'failed.jpg')});throw e}
finally{await browser.close()}
