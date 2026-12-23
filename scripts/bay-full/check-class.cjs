// One teacher laptop, two independent students and a paired teacher phone.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'), {resolve}=require('node:path');
const root=resolve('制作校验.local/bayfull',process.env.SNAPS||'class');
const base=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1';
const pages=require('../../Project/bay-area-full/project.fmvmaker.json').nodes;
fs.mkdirSync(root,{recursive:true});
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
const shot=async(p,name,ms=350)=>{await p.waitForTimeout(ms);
 await p.screenshot({path:resolve(root,name+'.jpg'),quality:93,fullPage:true});
 console.log(name)};
const text=p=>p.locator('body').innerText();
const delay=n=>new Promise(ok=>setTimeout(ok,n));
const issues=[];
let browser,pg,a,b,desk;
async function device(width=1440,height=810,phone=false){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:phone,hasTouch:phone,acceptDownloads:true});
 p.setDefaultTimeout(7500);
 p.on('pageerror',e=>issues.push(e.stack));
 p.on('request',r=>{if(r.url().startsWith('https:'))issues.push('Unexpected remote '+r.url().split('?')[0])});
 p.on('console',msg=>{if(msg.type()==='error'&&!/favicon|Failed to load resource/.test(msg.text()))console.error(msg.text().slice(0,140))});
 return p;
}
async function jump(n){
 await pg.keyboard.press('m');
 await pg.locator('.voy-row button').nth(n-1).click();
 await pg.locator('.voy-menu').waitFor({state:'hidden'});
 await delay(430);
}
const step=async(key='ArrowRight',ms=270)=>{await pg.keyboard.press(key);await delay(ms)};
async function send(p,k,route,note){
 const task=pages[k].data.lesson.voyage?.activity||pages[k].data.lesson;
 await p.getByRole('heading',{name:task.title.replaceAll('\n',''),exact:true}).waitFor();
 assert.equal(await p.locator('.ink-submit').isEnabled(),false);
 assert.equal(await p.locator('.pick-col button[aria-pressed=true]').count(),0);
 for(let i=0;i<route.length;i++)await p.locator('.pick-col').nth(i).getByRole('button').nth(route[i]).tap();
 if(note)await p.locator('.ink-note textarea').fill(note);
 await click(p,'提交给老师');
 await p.getByText('已提交给老师',{exact:true}).waitFor();
}
async function shown(s){await pg.locator(s).first().waitFor()}
(async()=>{
 try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:process.env.NO_GPU?['--disable-gpu']:[]});
  pg=await device();
  await pg.goto(base,{waitUntil:'domcontentloaded'});
  await click(pg,'开始上课');await shown('.voy-agenda');
  await step('q');await click(pg,'仅用局域网');await shown('.flow-join a img');
  const url=new URL(await pg.locator('.flow-join a').getAttribute('href'));
  await shot(pg,'01-join');
  [a,b,desk]=await Promise.all([device(390,844,true),device(360,740,true),device(412,915,true)]);
  const local=new URL(url);local.hostname='127.0.0.1';
  await Promise.all([a.goto(url.href),b.goto(local.href),desk.goto(url.href)]);
  await click(desk,'教师配对');
  await desk.waitForFunction(()=>/^\d{6}$/.test(document.querySelector('.ink-pair strong')?.textContent));
  await click(pg,'教师选稿');
  await pg.getByLabel('手机配对码').fill(await desk.locator('.ink-pair strong').innerText());
  await click(pg,'授权选稿');
  await desk.locator('.ink-decisions').waitFor();
  await click(pg,'回到大屏');
  await send(a,2,[3],'我想去澳门听音乐会。');
  await send(b,2,[1],'未入选的内容');
  await shot(a,'02-student');
  await click(pg,'班级分布');
  await pg.getByText(/已收到\s*2 份/).waitFor();
  assert.deepEqual(await pg.locator('.voy-bar b').allTextContents(),['0 份','1 份','0 份','1 份']);
  await shot(pg,'03-counts');
  await click(desk,'选取 1 号');await click(desk,'确认上屏');
  await shown('.voy-responses article');assert.ok(!(await text(pg)).includes('未入选'));
  await shot(pg,'04-show');
  await click(pg,'回到课堂');
  await jump(3);
  await a.getByText('暂停提交',{exact:true}).waitFor();
  await jump(4);
  await send(a,4,[1]);
  await jump(5);
  await shown('.voy-position');
  await step();
  await shown('.flow-stage .geo-map');
  await shot(pg,'05-route');
  await step('q');await shown('.join-class');await shot(pg,'06-qr');
  await send(a,5,[1,0,0]);
  await send(b,5,[0,3,2],'我想从珠海出发，和澳门同学一起办一场面向沿线国家的音乐节。');
  await shot(b,'07-route');
  await b.reload();await b.getByText('已提交给老师',{exact:true}).waitFor();
  assert.equal(await b.locator('.pick-col button[aria-pressed=true]').count(),3);
  await desk.getByText(/音乐节/).waitFor();await shot(desk,'08-desk');
  assert.ok(!(await text(pg)).includes('音乐节'));
  await click(desk,'选取 1 号');await click(desk,'选取 2 号');await click(desk,'对照上屏');
  await pg.getByText('02 号作品',{exact:true}).waitFor();
  await click(pg,'并排看');await shot(pg,'09-pair');
  await click(pg,'回到地图');await click(pg,'02 号作品');
  await shot(pg,'10-selected',1900);
  await b.locator('.ink-note textarea').fill('新稿尚未审核');
  await click(b,'更新我的作品');
  await desk.getByText('新稿尚未审核',{exact:true}).waitFor();
  assert.ok(!(await text(pg)).includes('新稿尚未审核'));
  assert.ok((await text(pg)).includes('音乐节'));
  await click(pg,'看湾区协作');await shown('.exchange');await shot(pg,'11-basin',2650);
  await click(pg,'看全湾汇流');await shot(pg,'12-network',2490);
  await click(pg,'看这条路线');
  await step();await shown('.phase-1');await shot(pg,'13-question');
  await step();await shown('.phase-2');await shot(pg,'14-quote');
  assert.ok((await pg.locator('.phase-2 .lit').innerText()).includes('三个关税区'));
  await step();await shown('.phase-3');
  for(const [k,label] of ['制度','标准','货币','通关'].entries()){
    await click(pg,label);await shot(pg,'15-jam-'+k,650);
  }
  await step();await shown('.voy-decide');await shot(pg,'16-decision');
  assert.match(await text(pg),/2 号作品/);
  await send(a,6,[2],'保留各自的职责，减少重复。');
  await click(pg,'回到湾区看堵点');await shown('.phase-3');await delay(790);
  assert.equal(await pg.locator('.talk-stops button[aria-pressed=true]').innerText(),'通关');
  assert.match(await pg.locator('.flow-actors').innerText(),/联合演出项目/);
  await step();await shown('.voy-decide');
  assert.match(await text(pg),/2 号作品/);
  await pg.locator('.voy-decide nav button').nth(2).click();
  await step();await shown('.voy-challenge');
  for(let k=0;k<2;k++){
    await step();await shown('.voy-quote');
    assert.equal(await pg.locator('.voy-quote [data-lit=true]').innerText(),k?'要大胆闯、大胆试':'国际上没有先例');
  }
  await step();await shown('.voy-reconnect');
  assert.match(await text(pg),/2 号作品/);
  await step();await shot(pg,'17-release',2100);
  assert.ok((await text(pg)).includes('查验')||(await text(pg)).includes('申报'));
  await jump(21);await send(b,21,[2]);await step('q');await shown('.voy-poll');
  await click(pg,'暂停提交');await a.getByText('暂停提交',{exact:true}).waitFor();
  await click(pg,'恢复提交');await step('Escape');
  await jump(22);await send(b,22,[2]);await shot(b,'18-study');
  assert.match(await b.locator('.ink-inquiry textarea').inputValue(),/广州南方学院.*三个优点/);
  await click(b,'复制问题');await b.locator('.ink-inquiry button').filter({hasText:/已复制|已选中/}).waitFor();
  await jump(24);await send(a,24,[2,1],'周五联系一家湾区企业，了解岗位要求。');
  await shot(a,'19-plan');
  assert.equal(await a.getByText('生成我的行动卡').count(),1);
  {
   await click(a,'生成我的行动卡'); await shot(a,'19b-card');
   const download=a.waitForEvent('download');
   await a.getByText('保存图片',{exact:true}).click();
   await (await download).saveAs(resolve(root,'personal.png'));
   await click(a,'回到课堂');
  }
  await jump(25);await click(pg,'写下我的七天计划');await shot(pg,'20-review');
  assert.match(await text(pg),/走访企业/);
  await step('Escape');
  await step('m');await shown('.voy-menu');
  const down=pg.waitForEvent('download');
  await click(pg,'导出汇总');
  const file=resolve(root,'results.txt');await (await down).saveAs(file);
  const content=fs.readFileSync(file,'utf8');
  assert.equal((content.match(/（共 /g)||[]).length,7);
  assert.ok(!content.includes('音乐节')&&!content.includes('周五')&&!content.includes('未入选')&&!content.includes('新稿'));
  assert.match(content,/人均产出也一定靠前吗？（共 1 份）/);
  await click(pg,'结束互动');await click(pg,'结束并清除');await shown('.voy-cover');
  if(issues.length)throw new Error(issues.join('\n'));
  console.log('PASS: 7 rounds, 2 student devices, paired phone moderation, immutable public selection, remembered route and jam, anonymous export and shutdown.');
 }catch(err){
  console.error(err,issues);
  for(const [i,p] of [pg,a,b,desk].entries())if(p&&!p.isClosed()) {
   console.error(i,(await text(p)).slice(0,240));
   await shot(p,'failed-'+i,0);
  }
  process.exitCode=1;
 }finally{await browser?.close()}
})();
