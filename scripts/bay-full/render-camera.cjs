const {chromium}=require('playwright'),build=require('esbuild').buildSync
const {writeFileSync,mkdirSync,existsSync}=require('node:fs')
const {join}=require('node:path')
;(async()=>{
  const out='制作校验.local/bayfull/frames'
  mkdirSync(out,{recursive:true})
  const code=build({entryPoints:[join(__dirname,'cinematography.js')],format:'iife',globalName:'Gba',bundle:true,loader:{'.gz':'dataurl'},write:false}).outputFiles[0].text
  const app=await chromium.launch({channel:'chrome',headless:true})
  try{
    const page=await app.newPage()
    page.on('pageerror',console.error)
    page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
    await page.setContent('<html lang="zh-CN"></html>')
    await page.addScriptTag({content:code})
    await page.evaluate(async()=>window.shot=await Gba.setup(1920,1080))
    for(let i=0;i<10;i++){
      const t=Date.now()
      for(let j=0;j<144;j++){
        if(process.argv.includes('--sample')&&![0,72,143].includes(j))continue
        const name=join(out,String(i*144+j).padStart(4,'0')+'.jpg')
        if(existsSync(name)&&!process.argv.includes('--force'))continue
        const src=await page.evaluate(([k,f])=>window.shot(k,f),[i,j/144])
        writeFileSync(name,Buffer.from(src,'base64'))
      }
      console.log('Shot',i+1,Date.now()-t,'ms')
    }
  }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
