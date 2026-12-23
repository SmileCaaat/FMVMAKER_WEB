const {chromium}=require('playwright')
const {join}=require('path')
const assert=require('assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await b.newPage({acceptDownloads:true})
 p.setDefaultTimeout(60000)
 p.on('pageerror',e=>console.error(e.message.slice(0,150)))
 await p.goto('http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1')
 await p.waitForSelector('.voy-cover')
 const track=p.waitForEvent('download').catch(()=>null)
 const result=await p.evaluate(async()=>{
   const {openLocalCourse}=await import('/src/lib/localProject.ts')
   const {packProjectToZip,downloadPackBlob}=await import('/src/lib/projectPackager.ts')
   const c=await openLocalCourse('bay-area-full')
   const res=await packProjectToZip(c.project,c.handle)
   downloadPackBlob(res.blob,res.filename)
   return [res.assetCount,res.skippedAssetCount,res.blob.size]
 })
 console.log('Native export: included, skipped, bytes',result)
 assert.equal(result[1],0);assert.equal(result[0],63)
 const dl=await track
 assert.ok(dl)
 await dl.saveAs(join(process.cwd(),'制作校验.local/bayfull/native.zip'))
 assert.equal(await dl.failure(),null)
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,720));process.exitCode=1})
