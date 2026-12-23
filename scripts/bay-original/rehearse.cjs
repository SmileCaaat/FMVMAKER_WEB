// Exercise the real classroom and the independent Windows export, including every PowerPoint click.
const {chromium}=require('playwright'), assert=require('node:assert/strict')
const {mkdirSync}=require('node:fs'), {resolve}=require('node:path'),{pathToFileURL}=require('node:url')
const project=require('../../Project/bay-area-original/project.fmvmaker.json')
const root=resolve('制作校验.local/bayoriginal',process.env.SNAPS||'live')
const drop=resolve(process.env.DROP||'交付.local/湾区智慧课堂-教师原稿版')
mkdirSync(root,{recursive:true})
;(async()=>{
 const pack=process.env.BASE==='pack'&&await (await import('../../public/pack-launcher/flow-server.mjs')).startFlowPlayer(drop)
 const url=pack?pack.url:process.env.BASE==='file'?pathToFileURL(resolve(drop,'index.html')).href:process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-original&classroom=1'
 const browser=await chromium.launch({channel:'chrome',headless:true,args:process.env.FALLBACK?['--disable-webgl']:[]})
 const pg=await browser.newPage({viewport:{width:+process.env.W||1440,height:+process.env.H||810}})
 pg.setDefaultTimeout(12000)
 const issues=[],remote=new Set()
 pg.on('pageerror',err=>issues.push(err.message))
 pg.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).hostname!=='127.0.0.1')remote.add(new URL(r.url()).origin)})
 pg.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))issues.push(r.status()+' '+r.url().slice(-100))})
 const L=s=>pg.locator(s), wait=t=>pg.waitForTimeout(t), on=sel=>L(sel).first().waitFor({state:'visible'})
 const click=name=>pg.getByRole('button',{name,exact:true}).first().click()
 const key=async(k='PageDown',ms=130)=>{await pg.keyboard.press(k);await wait(ms)}
 const snap=async(name,t=330)=>{await wait(t);await pg.screenshot({path:resolve(root,name+'.jpg'),quality:94})}
 const menu=async n=>{await key('m');await on('.voy-menu');await L('.voy-row button').nth(n-1).click();await wait(180)}
 const page=async(n,i)=>{
   await on('.original-stage[data-page="'+String(n).padStart(2,'0')+'"][data-build="'+i+'"]')
   await pg.waitForFunction(()=>document.querySelector('.original-slide img')?.naturalWidth===1920)
 }
 const visit=async(n)=>{
   const lesson=project.nodes.find(s=>s.id==='ppt-'+String(n).padStart(2,'0')).data.lesson
   if(n===14||n===29)await wait(50)
   for(let i=0;i<lesson.items.length;i++){
     if(i)await key('PageDown',65)
     await page(n,i)
     if(i===0&&n===6)assert.equal(await L('.original-film').count(),0)
     if(i===1&&n===5){await key('PageUp');await page(5,0);await L('.original-slide').click();await page(5,1)}
     if(i===1&&n===6){
       await snap('p6');await L('.original-film button').first().click()
       await on('.voy-cinema video')
       await pg.waitForFunction(()=>document.querySelector('.voy-cinema video')?.currentTime>.12)
       const v=L('.voy-cinema video')
       assert.equal(await v.evaluate(v=>v.videoWidth/v.videoHeight),4/3)
       assert.ok(Math.abs(await v.evaluate(v=>v.duration)-300.367)<.05)
       await key(' '); assert.equal(await v.evaluate(v=>v.paused),true)
       const stopped=await v.evaluate(v=>v.currentTime)
       await key('ArrowRight');assert.ok(Math.abs(await v.evaluate(v=>v.currentTime)-stopped-6)<.12)
       await click('影片声音');assert.equal(await v.evaluate(v=>v.muted),true)
       await snap('film')
       await key('Escape');await page(6,1);assert.equal(await v.count(),0)
       await key('v');await pg.waitForFunction(()=>document.querySelector('.voy-cinema video')?.currentTime>.05)
       await v.evaluate(v=>{v.currentTime=v.duration-.5})
       await pg.waitForFunction(()=>document.querySelector('.voy-cinema video')?.ended)
       await click('回到课堂');await page(6,1)
       await L('.original-film button').last().click();await page(7,0)
       await key('PageUp');await page(6,1)
     }
   }
   if([1,5,10,14,15,18,29,34].includes(n))await snap('p'+n)
   console.log('P'+n,lesson.items.length,'frames')
   await key()
 }
 const original=async(n)=>{
   await click('原稿');await on('.voy-source-picture')
   assert.equal(await L('.voy-source-picture').getAttribute('alt'),'原稿第 '+n+' 页')
   if(n===11)await click('第 12 页')
   await snap('source-'+n,150)
   await click('返回互动')
   assert.equal(await L('.voy-source-picture').count(),0)
 }
 try{
   await pg.goto(url,{timeout:50000});await page(1,0);await key('h');await on('.voy-guide');await key('Escape')
   await key('m');await on('.voy-menu');assert.equal(await L('.voy-row button').count(),33);await snap('menu')
   await key('Escape')
   if(process.env.ROUTE_ONLY)await menu(11)
   else for(let n=1;n<=10;n++)await visit(n)
   await on('.basin-ready.has-lotus');await snap('lotus0')
   if(!process.env.ROUTE_ONLY){await key('PageUp');await page(10,3);await key();await on('.basin-ready.has-lotus')}
   await click('看一条示例');await snap('route',1050)
   await original(11);await on('.basin-ready.has-lotus')
   await key();await on('.exchange');await snap('lotus',1800)
   await key();await on('.phase-1');await key();await on('.phase-2');await snap('quote')
   await key('p');await on('.voy-source-picture');assert.match(await L('.voy-source-picture').getAttribute('alt'),/12/);await key('Escape')
   await key();await on('.phase-3')
   await original(13)
   for(const block of ['制度','标准','通关','货币']){await click(block);await snap('block-'+block,650)}
   await key();await on('.voy-decision');await original(13)
   await key();await key();await on('.voy-challenge');await key();await key()
   assert.match(await L('.voy-quote [data-lit=true]').innerText(),/大胆试/)
   await original(12)
   await key();await key();await on('.stream-layer[data-flow=released]');await snap('release',650);await key()
   if(!process.env.ROUTE_ONLY)for(let n=14;n<=21;n++)await visit(n)
   else await menu(21)
   await on('.voy-platforms');await snap('platforms');await original(22)
   for(let i=0;i<4;i++){
     await L('.voy-regional-map button').nth(i).click();await on('.voy-project svg.lucide-check')
     await click('下一个项目')
   }
   await key()
   for(let n=23;n<=28;n++){
     await pg.waitForFunction(expected=>document.querySelector('.bay-mast .bay-kicker b')?.textContent===expected,String(n))
     await on('.bay-transit .geo-map[data-ready=true],.bay-transit .geo-fallback')
     await snap('p'+n,560);await original(n)
     await key()
   }
   for(let n=29;n<=34;n++)await visit(n)
   await page(1,0)
   assert.deepEqual(issues,[]);assert.deepEqual([...remote],[])
   console.log('PASS',url.split('?')[0],root)
 }catch(err){
   await snap('failure',0)
   console.error(issues.slice(0,4),await pg.locator('body').innerText().then(s=>s.slice(0,430)))
   throw err
 }finally{await browser.close();if(pack)pack.server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
