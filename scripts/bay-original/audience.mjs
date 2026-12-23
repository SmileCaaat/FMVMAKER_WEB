// Build the optional static student page without publishing or overwriting any hosted content.
import {build,loadEnv} from 'vite'
import react from '@vitejs/plugin-react'
import JSZip from 'jszip'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
const root=process.cwd()
const outDir=resolve(root,'制作校验.local/bayoriginal/audience')
const env=loadEnv('production',root)
assert(env.VITE_CLOUDBASE_ENV_ID&&env.VITE_CLOUDBASE_ACCESS_KEY,'Set the CloudBase environment and browser publishable key before building.')
const result=await build({
  configFile:false,base:'./',publicDir:false,plugins:[react()],logLevel:'error',
  build:{outDir,emptyOutDir:true,cssCodeSplit:false,assetsInlineLimit:0,rollupOptions:{
    input:resolve(root,'src/standalone/audience.tsx'),
    output:{format:'es',entryFileNames:'assets/audience-[hash].js',assetFileNames:'assets/[name]-[hash][extname]',inlineDynamicImports:true}
  }}
})
const files=(Array.isArray(result)?result:[result]).flatMap(x=>x.output.map(a=>a.fileName))
const css=files.find(f=>f.endsWith('.css'))
const js=files.find(f=>f.endsWith('.js'))
assert(js&&css)
const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
 '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'+
 '<meta name="theme-color" content="#0a4145"><title>赤心画布 · 加入课堂</title>'+
 '<link rel="stylesheet" href="./'+css+'"></head><body><div id="root"></div>'+
 '<script type="module" src="./'+js+'"></script></body></html>'
await writeFile(join(outDir,'index.html'),html,'utf8')
const pkg=new JSZip()
pkg.file('index.html',html)
for(const file of files){
  const data=await readFile(join(outDir,file))
  if(file===js)assert(data.includes(Buffer.from('提交给老师'))&&data.includes(Buffer.from('生成我的行动卡')))
  pkg.file(file,data)
}
const zip=await pkg.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:8}})
await mkdir(resolve(root,'交付.local'),{recursive:true})
await writeFile(resolve(root,'交付.local/湾区课堂-CloudBase学生页.zip'),zip)
await JSZip.loadAsync(zip,{checkCRC32:true})
console.log('Verified standalone CloudBase student build',files,zip.length)
