// Use the real P16 entry, excluding only the presenter's toolbar from the standalone handout.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const fs=require('node:fs')
const work=resolve('制作校验.local/bayoriginal/p16')
const url='http://127.0.0.1:5173/?localCourse=bay-area-original&classroom=1&from=ppt-16'
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
   const p=await b.newPage({viewport:{width:1920,height:1080}})
   await p.goto(url)
   await p.waitForSelector('.original-stage[data-page="16"]',{timeout:8000})
   await p.addStyleTag({content:'.teacher-panel-fab,.original-nav{visibility:hidden!important}'})
   for(let i=1;i<=5;i++){
     await p.keyboard.press('PageDown')
     await p.waitForSelector('.original-stage[data-build="'+i+'"]')
     await p.waitForTimeout(90)
   }
   await p.waitForFunction(()=>document.querySelectorAll('.original-atlas img').length===2)
   await p.evaluate(()=>Promise.all([...document.querySelectorAll('.original-stage img')].map(img=>img.decode())))
   await p.waitForTimeout(1660)
   await p.screenshot({path:resolve('交付.local/第16页-战略意义.png')})
   const cdp=await p.context().newCDPSession(p)
   const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:91,clip:{x:0,y:0,width:1920,height:1080,scale:.25}})
   fs.writeFileSync(resolve(work,'ppt-16.jpg'),Buffer.from(data,'base64'))
   fs.copyFileSync(resolve(work,'ppt-16.jpg'),resolve('Project/bay-area-original/Assets/storyboard/ppt-16.jpg'))
   await p.setViewportSize({width:1440,height:810});await p.waitForTimeout(210)
   await p.screenshot({path:resolve('交付.local/第16页-两幅辐射图.jpg'),quality:96,clip:{x:35,y:477,width:1370,height:313}})
   console.log('Ready',url)
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
