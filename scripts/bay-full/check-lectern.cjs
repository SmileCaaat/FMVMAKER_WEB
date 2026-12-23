// Moderator can teach without sharing the private prompt or opening another window.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{resolve}=require('node:path');
const base=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1';
const dir=resolve('制作校验.local/bayfull',process.env.SNAPS||'lectern');
const project=require('../../Project/bay-area-full/project.fmvmaker.json');
fs.mkdirSync(dir,{recursive:true});
let p,t,s,b;
const issues=[],taps=[];
const button=(d,name)=>d.getByRole('button',{name,exact:true}).first();
const click=(d,name)=>button(d,name).click();
const wait=ms=>p.waitForTimeout(ms);
const display=sel=>p.locator(sel).first().waitFor();
const tap=async name=>{
  const el=typeof name==='string'?button(t,name):name;
  await el.waitFor();
  const old=await t.locator('.ink-cue').elementHandle();
  const label=await el.innerText();
  const stamp=Date.now();
  await el.tap();
  await old.waitForElementState('hidden',{timeout:4200});
  taps.push(Date.now()-stamp);
  if(await t.locator('.ink-cue').count())assert.ok(await t.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  return label;
};
const next=()=>tap(t.locator('.ink-cue-next'));
const expect=async(i)=>{
  const l=project.nodes[i].data.lesson;
  const target=i===5?'什么是战略支点？':l.title.replaceAll('\n','');
  await t.getByRole('heading',{name:target,exact:true}).waitFor();
  if(i!==5){
    assert.equal(await t.locator('.ink-cue p').innerText(),l.voyage.guide);
    assert.ok(!(await s.locator('body').innerText()).includes(l.voyage.guide));
    assert.ok(!(await p.locator('body').innerText()).includes(l.voyage.guide));
  }
  console.log(i,target);
};
const jump=async n=>{
  await p.keyboard.press('m');await p.locator('.voy-row button').nth(n-1).click();
  await expect(n);
};
const shot=async(suffix)=>{
  await wait(220);
  await t.screenshot({path:resolve(dir,suffix+'.jpg'),quality:95,fullPage:true});
  if(suffix==='09' || suffix==='10')await p.screenshot({path:resolve(dir,suffix+'-screen.jpg'),quality:92});
};
async function page(width,height,phone=false){
 const d=await b.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:phone,hasTouch:phone});
 d.setDefaultTimeout(6900);
 d.on('pageerror',e=>issues.push(e.message));
 d.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))issues.push(r.status()+' '+r.url().split('/').at(-1).slice(0,24))});
 return d;
}
(async()=>{
 try{
  b=await chromium.launch({channel:'chrome'});
  [p,t,s]=await Promise.all([page(1440,810),page(390,844,true),page(360,740,true)]);
  await p.goto(base);await click(p,'开始上课');await p.keyboard.press('q');await click(p,'仅用局域网');
  const join=p.locator('.flow-join a');await join.waitFor();
  const url=new URL(await join.getAttribute('href'));url.hostname='127.0.0.1';
  await Promise.all([t.goto(url.href),s.goto(url.href)]);
  await click(t,'教师配对');await t.waitForFunction(()=>/^\d{6}$/.test(document.querySelector('.ink-pair strong')?.textContent));
  await click(p,'教师选稿');await p.getByLabel('手机配对码').fill(await t.locator('.ink-pair strong').innerText());
  await click(p,'授权选稿');await t.locator('.ink-decisions').waitFor();
  await click(p,'回到大屏');await click(t,'讲课');await button(t,'班级分布').waitFor();
  await tap('班级分布');await display('.voy-results');await shot('01');
  await tap('回到课堂');await expect(2);await shot('02');await next();await expect(3);
  await tap('澳门历史影像');await display('.voy-cinema');await button(t,'暂停影片').waitFor();
  await tap('暂停影片');
  await p.waitForFunction(()=>{const v=document.querySelector('.voy-cinema video');
    return v.paused&&!v.seeking&&v.readyState>=2&&Math.abs(v.duration-300)<1});
  await shot('03');await tap('回到课堂');await expect(3);await tap('共同线索');await display('.voy-album.is-end');
  await next();await expect(4);await next();await tap('经济总量');await tap('按数值排序');await shot('04');
  await tap('人均产出');await next();await expect(5);await next();
  await display('.basin-ready');await t.locator('.ink-switch-view').tap();await t.locator('.ink-decisions').waitFor();
  await s.getByRole('heading',{name:'你的湾区路线'}).waitFor();
  for(const [c,i] of [0,3,2].entries())await s.locator('.pick-col').nth(c).getByRole('button').nth(i).tap();
  await s.locator('.ink-note textarea').fill('让珠海和澳门的青年乐手一起登台。');
  await click(s,'提交给老师');await click(t,'选取 1 号');await click(t,'确认上屏');
  await p.getByText(/青年乐手/).first().waitFor();
  await click(t,'讲课');await tap('看湾区协作');await display('.exchange');
  await tap('看全湾汇流');await tap('看这条路线');await shot('05');
  await next();await display('.phase-1');await shot('06');
  await next();await display('.phase-2');await shot('07');
  await next();await display('.phase-3');
  for(const v of ['标准','货币','制度','通关']){
    await tap(v);assert.equal(await p.locator('.talk-stops button[aria-pressed=true]').innerText(),v);
  }
  await shot('09');await next();await expect(6);
  await tap('保留差异，衔接规则');await shot('10');await next();await display('.voy-challenge');
  await next();await display('.voy-quote');await next();await next();await next();
  await display('.stream-layer[data-flow=released]');await shot('11');
  await next();await expect(7);for(let i=0;i<4;i++)await next();await tap('伦敦');await tap('沪港');
  await next();await expect(8);await next();await next();await next();await expect(9);
  await next();await next();await next();await expect(10);
  await tap('珠海');await tap('推荐搭档');await tap('两城分工');await tap('珠海');await tap('澳门');
  await shot('12');await tap('返回地图');await next();await expect(11);
  await jump(12);await tap('横琴');await tap('下一个项目');await next();await expect(13);
  await display('.geo-map[data-ready=true], .geo-fallback');
  await tap('60 秒巡览');await tap('暂停巡览');await shot('13');
  await tap('继续巡览');await tap('停在本页');
  for(let i=14;i<=19;i++){await next();await expect(i)}
  await tap('执业资格互认');await tap('下一道题');await shot('14');await next();await expect(20);
  await next();await next();await next();await expect(21);
  await next();await expect(22);await tap('城市推介官');await tap('开始计时');await tap('用 AI 找线索');
  await tap('回到小组');await tap('暂停计时');await shot('15');await next();await expect(23);
  await next();await expect(24);await tap('开始计时');await tap('交换角色');
  assert.match(await p.locator('.voy-converse article').innerText(),/B 采访 A/);
  await shot('16');for(let i=0;i<5;i++)await next();await expect(25);
  await tap('七天计划');await display('.voy-final');await tap('返回');await next();await expect(1);
  await p.keyboard.press('PageDown');await expect(2);
  await p.keyboard.press('m');await click(p,'结束互动');await click(p,'结束并清除');await display('.voy-cover');
  assert.deepEqual(issues,[]);
  console.log('PASS 25 lessons, private teacher notes,',taps.length,'phone operations, desktop handoff. p95',taps.sort((a,b)=>a-b)[Math.floor(taps.length*.95)],'ms incl. a touch and next prompt.');
 }catch(e){
  console.error(e,issues.slice(-4));
  for(const [name,page] of Object.entries({p,t,s}))if(page){
    console.log(name,(await page.locator('body').innerText()).slice(0,320));
    await page.screenshot({path:resolve(dir,'failed-'+name+'.jpg'),quality:93,fullPage:true});
  }
  process.exitCode=1;
 }finally{await b?.close()}
})();
