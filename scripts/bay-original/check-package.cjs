// Starts exactly the server and runtime shipped with the Windows edition, without launching a visible browser.
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve,join}=require('node:path');
const {createInterface}=require('node:readline');
const folder=resolve(process.env.PACK||'交付.local/湾区智慧课堂-教师原稿版');
const qa=resolve('制作校验.local/bayoriginal');
const pkg=JSON.parse(fs.readFileSync(join(folder,'project.fmvmaker.json'),'utf8'));
const exe=join(folder,'runtime/node.exe');
const config={
 cloud:['../bay-original/check-cloud.cjs','pack-cloud-original'],
 test:['rehearse.cjs','pack-stages'], fallback:['rehearse.cjs','fallback-stages'],
 class:['check-class.cjs','pack-class'],atlas:['check-atlas.cjs','pack-atlas'],
 chat:['check-danmaku.cjs','pack-comments'],lotus:['check-lotus.cjs','pack-lotus'],basin:['../bay-full/check-basin.mjs','pack-basin'],performance:['../bay-full/check-performance.mjs','pack-performance']
};
const run=(cmd,args,options)=>new Promise((done,fail)=>{
  const proc=spawn(cmd,args,{windowsHide:true,stdio:'inherit',...options});
  proc.once('exit',code=>code===0?done():fail(new Error(args[0]+' exited with '+code)));
  proc.once('error',fail);
});
async function verify(url){
 const index=await fetch(url);assert.ok(index.ok);
 assert.ok((await index.text()).includes('fmv-pack-config'));
 assert.deepEqual(pkg.nodes.flatMap(n=>n.data.lesson?.voyage?.film?.path??[]),['Assets/video/澳门一二三事件.mp4']);
 assert.deepEqual(fs.readdirSync(join(folder,'Assets/video')).filter(f=>f.endsWith('.mp4')),['澳门一二三事件.mp4']);
 for(const n of pkg.nodes){
  const film=n.data.lesson?.voyage?.film;if(!film)continue;
  const {path}=film,total=fs.statSync(join(folder,path)).size;
  for(const [i,j] of [[0,1023],[total-4096,total-1]]){
   const check=await fetch(new URL(path,url),{headers:{Range:'bytes='+i+'-'+j}});
   assert.equal(check.status,206);assert.equal(check.headers.get('Content-Range'),'bytes '+i+'-'+j+'/'+total);
   assert.equal(Buffer.compare(fs.readFileSync(join(folder,path)).subarray(i,j+1),Buffer.from(await check.arrayBuffer())),0);
  }
 }
 console.log('PASS: byte ranges on the 1966 Macau film');
}
(async()=>{
  const server=spawn(exe,[join(folder,'flow-server.mjs')],{windowsHide:true,stdio:['ignore','pipe','inherit']});
  try {
    const lines=createInterface({input:server.stdout});
    const url=await new Promise((done,fail)=>{
      const t=setTimeout(()=>fail(new Error('local server did not open')),12000);
      const resume=line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m){clearTimeout(t);done(m[0]);lines.off('line',resume)}};
      server.on('error',fail);
      lines.on('line',resume);
    });
    await verify(url);
    for(const name of (process.argv[2]?process.argv.slice(2):['test','class'])){
      const [script,out]=config[name];
      await run(process.execPath,[resolve('scripts/bay-original',script),url,out,...(name==='cloud'?['--live']:[])],{env:{
        ...process.env,EDITION:'original',BASE:url,SNAPS:out,FALLBACK:name==='fallback'?'1':'',W:process.env.W||'1440'
      }});
    }
  }finally{server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
