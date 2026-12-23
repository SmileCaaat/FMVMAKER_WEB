// Capture the actual new page numbers, route and lotus. Keep the earlier course's thumbnails untouched.
const {chromium}=require('playwright')
const {writeFileSync,copyFileSync,mkdirSync}=require('node:fs')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const project=require('../../Project/bay-area-original/project.fmvmaker.json')
const dir=resolve('制作校验.local/bayoriginal/preview-frames')
mkdirSync(dir,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
   const p=await b.newPage({viewport:{width:1440,height:810}})
   const cdp=await p.context().newCDPSession(p)
   const shown=s=>p.locator(s).first().waitFor()
   const jump=async i=>{
     await p.keyboard.press('m')
     await p.locator('.voy-row button').nth(i-1).click()
     await p.waitForTimeout(430)
   }
   const targets=[]
   const capture=async(i,delay=700)=>{
     const n=project.nodes[i]
     const target=n.data.lesson.voyage.thumbnail
     assert.equal(target,'Assets/storyboard/'+n.id+'.webp')
     await p.waitForTimeout(delay)
     const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:90,clip:{x:0,y:0,width:1440,height:810,scale:1/3}})
     const file=resolve(dir,n.id+'.webp')
     const buf=Buffer.from(data,'base64')
     assert.equal(buf.subarray(8,12).toString(),'WEBP')
     writeFileSync(file,buf)
     targets.push([file,resolve('Project/bay-area-original',target)])
   }
   await p.goto('http://127.0.0.1:5173/?localCourse=bay-area-original&classroom=1')
   await shown('.original-stage')
   await jump(11)
   await shown('.basin-lotus .lotus-motion[data-ready] img')
   await p.getByRole('button',{name:'看一条示例'}).click()
   await capture(11,3200)
   if(process.argv.includes('--route-only')){
     if(process.argv.includes('--apply'))for(const [file,target] of targets)copyFileSync(file,target)
     return
   }
   await jump(12)
   await p.locator('.voy-steps button').nth(5).click()
   await shown('.voy-reconnect .is-jam')
   await capture(12)
   await jump(21);await shown('.voy-platforms');await capture(21)
   for(let i=22;i<=27;i++){
     await jump(i)
     await shown('.bay-transit .geo-map[data-ready=true]')
     assert.equal(await p.locator('.bay-mast .bay-kicker b').innerText(),String(i+1))
     await capture(i,910)
   }
   if(process.argv.includes('--apply'))for(const [file,target] of targets)copyFileSync(file,target)
   console.log('Captured',targets.length,'new frames.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
