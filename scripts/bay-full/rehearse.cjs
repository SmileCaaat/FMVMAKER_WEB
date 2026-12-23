// Rehearse teaching the whole class with a clicker. The same checks run on the Windows offline export.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const source=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1';
const root=resolve('制作校验.local/bayfull',process.env.SNAPS||'stages');
fs.mkdirSync(root,{recursive:true});
const nodes=require('../../Project/bay-area-full/project.fmvmaker.json').nodes;
const w=Number(process.env.W||1440),h=Number(process.env.H||810);
const errors=[],remote=new Set();
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:process.env.FALLBACK?['--disable-webgl']:[],headless:true});
 const pg=await browser.newPage({viewport:{width:w,height:h}});
 pg.setDefaultTimeout(7300);pg.setDefaultNavigationTimeout(45000);
 pg.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 pg.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).hostname!=='127.0.0.1')remote.add(new URL(r.url()).origin)});
 pg.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.status()+' '+r.url().slice(-90))});
 pg.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,159))});
 const L=s=>pg.locator(s),wait=t=>pg.waitForTimeout(t),on=async sel=>L(sel).first().waitFor();
 const click=async name=>pg.getByRole('button',{name,exact:true}).first().click();
 const key=async(k,n=1,ms=235)=>{for(let i=0;i<n;i++){await pg.keyboard.press(k);await wait(ms)}};
 const go=async(n=1)=>key('PageDown',n);
 const here=async i=>{
   const l=nodes[i].data.lesson;
   const cls=l.kind==='flowBoard'?'.voy-position':l.kind==='bayVoyage'?'.voy-'+l.mode:'.bay-atlas.mode-'+l.mode;
   await on(cls);
   if(l.kind==='bayAtlas'){
    await pg.waitForFunction(expected=>document.querySelector('.bay-mast .bay-kicker b')?.textContent===expected,String(l.sourcePage));
   }
   console.log(i,nodes[i].data.title);
 };
 const shot=async(name,d=365)=>{
   await wait(d);
   await pg.screenshot({path:resolve(root,name+'.jpg'),quality:94});
 };
 const film=async(i)=>{
   const data=nodes[i].data.lesson.voyage.film;
   await key('v');await on('.voy-cinema');
   await pg.waitForFunction(()=>document.querySelector('.voy-cinema video')?.currentTime>.1);
   const len=await L('.voy-cinema video').evaluate(v=>v.duration);assert.ok(Math.abs(len-data.seconds)<.01);
   await key(' ');assert.equal(await L('.voy-cinema video').evaluate(v=>v.paused),true);
   assert.equal(await L('.voy-flags button').count(),data.cues.length);
   assert.equal(await L('.voy-cinema video').evaluate(v=>v.videoWidth/v.videoHeight),4/3);
   await L('.voy-cinema video').evaluate(v=>{v.currentTime=92.5});
   await pg.waitForFunction(()=>{const v=document.querySelector('.voy-cinema video');return v.readyState>=2&&!v.seeking&&Math.abs(92.5-v.currentTime)<.18});
   await shot('film-'+i);
   await key('ArrowLeft');
   assert.ok(Math.abs(86.5-await L('.voy-cinema video').evaluate(v=>v.currentTime))<.22);
   await click('影片声音');assert.equal(await L('.voy-cinema video').evaluate(v=>v.muted),true);
   await click('继续播放');await key('Escape');assert.equal(await L('.voy-cinema').count(),0);await here(i);
 };
 try{
   if(source==='file')await pg.goto(pathToFileURL(resolve('交付.local/湾区智慧课堂-全程版/index.html')).href);
   else await pg.goto(source);
   if(process.env.SKIP_TO_CITIES){
     await here(1);await key('m');await L('.voy-row button').nth(9).click()
   }else {
   await here(1);await key('h');await on('.voy-guide');await key('Escape');await go();await here(2);
   await go();await here(3);await film(3);
   await L('.voy-options button').nth(1).click();await shot('archive-guess');
   await go(7);await on('.voy-album.is-end');await shot('album');await go();
   await here(4);await go();await click('先猜结果');assert.equal(await L('.voy-bars b').first().innerText(),'？');await click('公布结果');
   await click('按数值排序');await shot('sort',780);
   for(let i=0;i<7;i++){await L('.voy-dataview nav button').nth(i).click();await wait(100)}
   await L('.voy-dataview nav button').nth(2).click();await go();
   await here(5);await go();await on('.basin-ready');await go();await on('.exchange');await go();await on('.phase-1');
   await go();await on('.phase-2');await go();await on('.phase-3');await click('货币');await go();
   await here(6);await go();await go();await on('.voy-challenge');await go(2);
   assert.match(await L('.voy-quote [data-lit=true]').innerText(),/大胆试/);
   await go(2);await on('.stream-layer[data-flow=released]');await go();await here(7);
   await go(4);await on('.voy-metals');
   for(const i of [0,1,2,3]){
     await L('.voy-metals nav button').nth(i).click();await on('.voy-world svg text');
     await shot('gold-'+i,520);
   }
   await go();await here(8);await go(3);await here(9);
   await pg.getByRole('switch',{name:'软联通'}).click();await shot('lost');
   assert.equal(await L('.voy-journeyline button[data-lit=true]').count(),2);
   await click('恢复全部条件');await go(2);
   }
   await here(10);
   const places=L('.voy-regional-map button');
   for(let j=0;j<11;j++){
     await places.nth(j).click();
     await click('看看推荐搭档');assert.equal(await L('.voy-regional-map button[aria-pressed=true]').count(),2);
     await L('.voy-view-plan').click();await on('.voy-duo');for(const el of await L('.voy-duo button').all())await el.click();
     if([2,3,4,10].includes(j))await shot('team-'+j);
     assert.equal(await L('.voy-duo button[aria-pressed=true]').count(),2);
     await key('Escape',1,80);
   }
   await click('重新选城');await click('自由配对');await places.nth(1).click();await shot('pair');
   await L('.voy-view-plan').click();await on('.voy-alliance');await go();await on('.voy-alliance');await key('Escape');
   await go();await here(11);
   for(let k=0;k<3;k++){await L('.voy-options button').nth(nodes[11].data.lesson.items[k].answer).click();if(k<2)await go()}
   assert.match(await L('.voy-retrieval aside p').innerText(),/3 \/ 3/);await go();await here(12);
   await key('v');assert.equal(await L('.voy-cinema').count(),0);
   for(let i=0;i<4;i++){
     await places.nth((i+1)%4).click();
     if(i===0)await shot('site-wrong');
     await places.nth(i).click();await on('.voy-project svg.lucide-check');
     if(i===2)await shot('site');
     await click('下一个项目');
   }
   await L('.voy-project .voy-more').click();await shot('site-law');await key('Escape');await go();
   for(let i=13;i<=18;i++){
     await here(i);await on('.bay-transit .geo-map[data-ready=true],.bay-transit .geo-fallback');
     if(i===13){await shot('bridge',1200);await click('课堂追问');await on('.bay-shade');await key('Escape');await key('h');await on('.voy-guide');await key('Escape')}
     await go();
   }
   await here(19);
   for(const [i,c] of nodes[19].data.lesson.cases.entries()){if(i>0)await click('下一道题');await click(c.match)}
   await on('.bay-match-credit');await shot('rules');await go();await here(20);
   await key('v');assert.equal(await L('.voy-cinema').count(),0);await go(2);await shot('dragon');await go();
   await here(21);await click('认识吉祥物');await shot('games');await key('Escape');await go();
   await here(22);
   await L('.voy-lab>nav button').nth(2).click();await click('开始计时');await wait(1170);
   await L('.voy-task .voy-more').click();await shot('ai');
   const t=await L('.voy-time strong').innerText();
   await wait(1240);assert.equal(await L('.voy-time strong').innerText(),t);
   await key('Escape');await click('暂停计时');await go();await here(23);
   for(let i=0;i<5;i++)await L('.voy-tomorrow nav button').nth(i).click();
   await shot('future-5');await go();await here(24);
   await click('3 分钟');assert.equal(await L('.voy-time strong').innerText(),'03:00');await go(4);
   await click('交换角色');assert.match(await L('.voy-converse article').innerText(),/B 采访 A/);
   await go(5);await here(25);await click('写下我的七天计划');await shot('closing');await key('Escape');await go();await here(1);
   assert.equal(remote.size,0,JSON.stringify([...remote]));
   assert.deepEqual(errors,[]);
   console.log('PASS: clicker teaching loop, four markets, one 1966 Macau film and no other video prompts, 11 pairs, four platforms, city collaboration, 3D atlas, quiz, timer and closing. No remote requests.');
 }catch(e){
   console.error(e.stack,errors);
   console.error((await L('body').innerText()).slice(0,450));
   await shot('failed',0);
   process.exitCode=1;
 }finally {await browser.close()}
})();
