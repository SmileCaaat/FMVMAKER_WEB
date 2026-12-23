// Reproduce the film from the portable classroom. Only the two device layouts
// are composited here. All interaction and lesson footage uses the actual app.
const fs=require('node:fs'),{resolve}=require('node:path'),{chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.BASE;
assert(url?.startsWith('http://127.0.0.1:'),'Start with node scripts/bay-full/check-package.cjs preview');
const retake=process.env.PATCH_CUE==='1';
const master=resolve('制作校验.local/bayfull/preview');
const dir=retake?resolve(master,'cue'):master;
fs.mkdirSync(dir,{recursive:true});
const width=1920,height=1080;
const clips=[],errors=[];
const sleep=n=>new Promise(r=>setTimeout(r,Math.max(n,0)));
const button=(page,name)=>page.getByRole('button',{name,exact:true}).first().click();
let browser,p,maker,student,teacher,peer,focus,cdp,shot=0;
async function device(phone=false){
  const page=await browser.newPage({viewport:phone?{width:390,height:808}:{width,height},
    isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,locale:'zh-CN'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https:/.test(r.url()))errors.push('unexpected remote host')});
  return page;
}
function store(data,elapsed=0){
  if(!focus)return;
  const file=String(++shot).padStart(5,'0')+'.jpg';
  fs.writeFileSync(resolve(dir,file),data);
  focus.frames.push({elapsed,file});
}
async function session(page){
  const stream=await page.context().newCDPSession(page);
  stream.on('Page.screencastFrame',frame=>{
    const tick=Date.now();
    stream.send('Page.screencastFrameAck',{sessionId:frame.sessionId}).catch(()=>{});
    if(!focus||stream!==cdp)return;
    const stamp=frame.metadata.timestamp*1000;
    const t=Math.round((Math.abs(stamp-tick)<2000?stamp:tick)-focus.start);
    if(t<0||t>=focus.seconds*1000||t-focus.frames.at(-1).elapsed<22)return;
    store(Buffer.from(frame.data,'base64'),t);
  });
  await stream.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:width,maxHeight:height,everyNthFrame:1});
  return stream;
}
async function clip(name,seconds,fn,page=p){
  await page.mouse.move(0,0);
  await page.evaluate(async()=>{await document.fonts.ready});
  const initial=await page.screenshot({type:'jpeg',quality:96});
  if(!cdp||cdp.source!==page){
    if(cdp){await cdp.send('Page.stopScreencast');await cdp.detach();}
    cdp=await session(page);cdp.source=page;
  }
  const active={name,seconds,frames:[],start:Date.now()};
  focus=active;store(initial);
  const at=async offset=>sleep(active.start+offset-Date.now());
  if(fn)await fn(at);
  await at(seconds*1000+25);
  focus=null;
  clips.push(active);
  console.log(clips.reduce((n,c)=>n+c.seconds,0)+'s',name,active.frames.length,'frames');
  fs.writeFileSync(resolve(dir,'clips.json'),JSON.stringify(clips));
}
const click=name=>button(p,name);
const find=sel=>p.locator(sel);
const key=k=>p.keyboard.press(k);
const step=async(i)=>find('.voy-steps button').nth(i).click();
async function jump(n){
  await key('m');await find('.voy-row button').nth(n-1).click();
  await find('.voy-menu').waitFor({state:'hidden'});
  await sleep(560);await p.mouse.move(0,0);
}
async function join(){
  await click('邀请学生');
  const code=find('.flow-join a');
  await code.waitFor();
  const local=new URL(await code.getAttribute('href'));local.hostname='127.0.0.1';
  [student,teacher,peer]=await Promise.all([device(true),device(true),device(true)]);
  await Promise.all([student,teacher,peer].map(d=>d.goto(local.href)));
  await button(teacher,'教师配对');
  await teacher.waitForFunction(()=>/^\d{6}$/.test(document.querySelector('.ink-pair strong')?.textContent));
  await click('教师选稿');
  await p.getByLabel('手机配对码').fill(await teacher.locator('.ink-pair strong').innerText());
  await click('授权选稿');await teacher.locator('.ink-decisions').waitFor();
  await click('回到大屏');await click('回到路线');
  for(const [i,id] of [1,0,0].entries())await pick(peer,i,id);
  await button(peer,'提交给老师');
  await teacher.getByText(/国际金融市场/).first().waitFor();
}
const pick=(page,col,i)=>page.locator('.pick-col').nth(col).getByRole('button').nth(i).tap();
const mobileScreen=async (page)=>'data:image/png;base64,'+(await page.screenshot()).toString('base64');
async function renderPhone(id,page){
  const url=await mobileScreen(page);
  await maker.evaluate(async ([id,url])=>{
    const target=document.getElementById(id);
    const preload=new Image();preload.src=url;await preload.decode();target.src=url;
  },[id,url]);
}
async function layout(final=false){
  const title=final?'给自己留一件<br>七天内能做的事':'我想把一场音乐节<br>带到更远的地方';
  const line=final?'同伴访谈之后，选好方向和下一步。<br>把计划存进手机，七天后再回看。':'如果我是人才，从珠海、澳门出发，<br>谁会和我一起把这件事做成？';
  const tab=final?'07　行动计划':'03　你的湾区路线';
  await maker.setContent('<!doctype html><html lang="zh"><meta charset="utf-8"><style>'+
    '*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;background:radial-gradient(ellipse 1300px 980px at 84% 95%,#164747,#08282f 62%,#051c25);color:#fff8e8;display:flex;gap:55px;align-items:center;padding:0 98px;font-family:"Microsoft YaHei",sans-serif}'+
    'article{width:735px;flex-shrink:0}small{font-size:28px;font-weight:bold;color:#85d5c9;letter-spacing:3px}h1{font:780 72px/1.45 "Noto Serif SC",serif;letter-spacing:1px;margin:56px 0 34px}p{line-height:1.9;font-size:31px;color:#e1eee8}footer{border-top:1px solid #6a8383;padding-top:30px;margin-top:84px;font-weight:bold;font-size:29px;color:#ffd69b;width:93%}'+
    'section{width:435px;display:flex;flex-direction:column;align-items:center;gap:23px}img{width:410px;height:849.5px;border-radius:21px;box-shadow:0 18px 40px #00161f77;outline:2px solid #adcac259}h2{font-size:28px;font-weight:600;color:#f4f2df;letter-spacing:2px}</style>'+
    '<article><small>'+tab+'</small><h1>'+title+'</h1><p>'+line+'</p><footer>'+(final?'说给同伴听　→　写下计划　→　保存行动卡':'学生点选　→　教师选稿　→　大屏展示')+'</footer></article>'+
    '<section><h2>'+(final?'选好下一步':'学生手机')+'</h2><img id="s"></section><section><h2>'+(final?'我的七天计划':'教师手机')+'</h2><img id="t"></section></html>');
  await Promise.all([renderPhone('s',student),renderPhone('t',final?student:teacher)]);
}
async function routePhones(){
  await layout();
  await clip('学生点选，教师选稿',9,async at=>{
    for(const [i,id] of [0,3,2].entries()){
      await at(550+900*i);await pick(student,i,id);await renderPhone('s',student);
    }
    await at(3280);
    await student.getByRole('textbox').fill('我想从珠海出发，和澳门同学一起办一场面向沿线国家的音乐节。');
    await student.getByRole('textbox').blur();
    await renderPhone('s',student);
    await at(4500);await button(student,'提交给老师');
    await student.getByText('已提交给老师',{exact:true}).waitFor();
    await renderPhone('s',student);
    await teacher.getByText(/音乐节/).waitFor();
    await renderPhone('t',teacher);
    await at(5950);await button(teacher,'选取 2 号');await renderPhone('t',teacher);
    await at(7320);await button(teacher,'确认上屏');await sleep(200);await renderPhone('t',teacher);
    await p.getByText(/我想从珠海出发/).first().waitFor();
  },maker);
}
async function card(){
  await student.getByRole('button',{name:'提交给老师',exact:true}).waitFor();
  await pick(student,0,2);await pick(student,1,1);
  await student.getByRole('textbox').fill('星期五联系一家湾区企业，了解实习岗位和要求。');
  await button(student,'提交给老师');
  await student.getByText('已提交给老师',{exact:true}).waitFor();
  await layout(true);
  await button(student,'生成我的行动卡');await student.getByText('保存图片',{exact:true}).waitFor();
  await sleep(340);
  await renderPhone('t',student);
  await clip('保存行动卡',3,null,maker);
}
async function speakerScene(){
  // Capture the two real screens at the same decision. No phone UI on the projector.
  await sleep(640);
  await button(teacher,'讲课');
  await teacher.locator('.ink-cue').waitFor();
  const option='保留差异，衔接规则';
  await teacher.getByRole('button',{name:option,exact:true}).waitFor();
  await maker.setContent('<!doctype html><html lang="zh"><meta charset="utf-8"><style>'+
    '*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;background:linear-gradient(135deg,#153f43,#061e28 65%);color:#faf7e8;display:flex;gap:64px;justify-content:center;align-items:center;font:600 30px "Microsoft YaHei",sans-serif;overflow:hidden}'+
    'section{display:grid;gap:23px;text-align:center;letter-spacing:2px}img{display:block;box-shadow:0 22px 55px #02111c77;outline:2px solid #96bfb954}#s{width:410px;border-radius:19px}#t{width:1300px;border-radius:6px}span{color:#f4c992;font-size:25px;letter-spacing:1px;padding-top:9px}</style>'+
    '<section>教师手机<img id="s"></section><section>教室大屏<img id="t"><span>老师在手机上选择方案，全班一起讨论。</span></section></html>');
  const update=()=>Promise.all([renderPhone('s',teacher),renderPhone('t',p)]);
  await update();
  // Capture both displays together after painting. Avoid retaining an intermediate
  // compositor frame when the phone and projector arrive a few milliseconds apart.
  const snap=async ()=>{
    await maker.evaluate(async()=>{await Promise.all([...document.images].map(n=>n.decode()));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    return maker.screenshot({type:'jpeg',quality:96});
  };
  const start=await snap();
  await teacher.getByRole('button',{name:option,exact:true}).tap();
  await find('.voy-decide nav button[aria-pressed=true]').waitFor();
  await teacher.locator('.ink-cue-tool[aria-pressed=true]').waitFor();
  await sleep(445);await update();
  const finish=await snap();
  focus={name:'如果全部统一',seconds:3,frames:[],start:Date.now()};
  store(start);store(finish,1100);
  clips.push(focus);focus=null;
}

async function movie(index) {
  await key('v');
  await find('.voy-cinema video').waitFor();
  await find('.voy-flags button').nth(index).click();
  await click('继续播放');
  await p.waitForFunction(t=>{const v=document.querySelector('.voy-cinema video');return v&&v.readyState>=2&&!v.seeking&&v.currentTime>=t},6*index+1.4);
}
(async()=>{
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    [p,maker]=await Promise.all([device(),device()]);
    await p.goto(url);await find('.voy-cover').waitFor();await sleep(710);
    await p.evaluate(()=>{
      document.addEventListener('pointerdown',ev=>{
        const ring=document.createElement('div');
        ring.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;left:'+(ev.clientX-24)+'px;top:'+(ev.clientY-24)+'px;width:48px;height:48px;box-sizing:border-box;border-radius:50%;border:3px solid #efa753;box-shadow:0 0 0 2px #fff7d788;background:#ffc66c4d';
        document.body.append(ring);
        ring.animate([{opacity:1,transform:'scale(.38)'},{opacity:0,transform:'scale(1.57)'}],{duration:550,easing:'ease-out'}).onfinish=()=>ring.remove();
      },true);
    });
    if(retake){
      await jump(5);await click('进入湾区');await join();await routePhones();
      await click('看湾区协作');await find('.exchange').waitFor();await click('追问堵点');
      await find('.phase-1').waitFor();await key('PageDown');await find('.phase-2').waitFor();
      await key('PageDown');await find('.phase-3').waitFor();await click('通关');
      await sleep(370);await key('PageDown');await find('.voy-decide').waitFor();
      await speakerScene();
      const path=resolve(master,'clips.json'),story=JSON.parse(fs.readFileSync(path,'utf8'));
      assert.equal(story.reduce((n,c)=>n+c.seconds,0),90);
      const fresh=clips.at(-1);
      assert.equal(fresh.frames.length,2);
      const replace=story.findIndex(c=>c.name===fresh.name);
      assert.equal(story[replace].seconds,fresh.seconds);
      fresh.frames.forEach(f=>f.file='cue/'+f.file);
      story[replace]=fresh;
      assert.deepEqual(errors,[]);
      fs.writeFileSync(path,JSON.stringify(story));
      console.log('Verified phone and projector cut',fresh.frames);
      return;
    }
    await clip('潮起珠江',3);
    await jump(3);
    await clip('从一张照片开始',3,async at=>{
      await at(1030);await find('.voy-options button').first().click();
    });
    await movie(2);await clip('同饮一江水',3);await key('Escape');
    await jump(4);await step(2);await sleep(570);
    await clip('换一个指标',3,async at=>{
      await at(450);await click('按数值排序');await at(1480);
      await find('.voy-dataview nav button').nth(2).click();
    });
    await jump(5);
    await clip('什么是战略支点',3,async at=>{await at(2210);await click('进入湾区')});
    await join();await routePhones();
    await clip('选中的路线',3,async at=>{await at(180);await click('再演示')});
    await click('看湾区协作');await find('.exchange').waitFor();
    await clip('从人才到联合演出',3);
    await click('看全湾汇流');await clip('全湾汇流',3);
    await click('追问堵点');await find('.phase-1').waitFor();await sleep(420);
    await clip('从堵点到引文',3,async at=>{await at(1170);await key('PageDown');await find('.phase-2').waitFor()});
    await key('PageDown');await find('.phase-3').waitFor();
    await clip('通关受阻',3,async at=>{await at(350);await click('通关')});
    await key('PageDown');await find('.voy-decide').waitFor();
    await speakerScene();
    await key('PageDown');await find('.voy-challenge').waitFor();
    await clip('如何破局',3,async at=>{await at(770);await key('PageDown');await at(1850);await key('PageDown')});
    await key('PageDown');await find('.voy-reconnect').waitFor();
    await clip('试着疏通',3,async at=>{await at(350);await click('试着疏通')});
    await jump(7);
    await clip('沪港黄金',3,async at=>{await at(1430);await find('.voy-guess button').last().click()});
    await step(4);await find('.voy-metals').waitFor();await sleep(570);
    await clip('四个市场',3,async at=>{await at(960);await find('.voy-metals nav button').nth(0).click()});
    await jump(10);await find('.voy-regional-map button').filter({hasText:'珠海'}).first().click();await sleep(600);
    await clip('城市协作',3,async at=>{await at(730);await click('看看推荐搭档')});
    await jump(12);
    await clip('平台选址',3,async at=>{await at(830);await find('.voy-regional-map button').first().click()});
    await jump(13);await find('.geo-map[data-ready=true]').waitFor();await sleep(850);
    await clip('沿线飞行',6,async at=>{await at(440);await click('沿线飞行')});
    await jump(12);await movie(5);await clip('一小时的距离',3);await key('Escape');
    await jump(18);await find('.geo-map[data-ready=true]').waitFor();await sleep(600);
    await clip('口岸查验',3,async at=>{await at(210);await click('环绕')});
    await jump(19);await clip('软联通',3,async at=>{await at(880);await click('执业资格互认')});
    await jump(20);await clip('龙船故事',3,async at=>{await at(1270);await key('PageDown')});
    await jump(22);await clip('小组探究',3,async at=>{await at(530);await find('.voy-lab>nav button').nth(2).click();await at(1270);await click('开始计时')});
    await jump(24);await clip('同伴访谈',3,async at=>{await at(420);await click('开始计时');await at(1660);await key('PageDown')});
    await card();await jump(25);await clip('向海而行',3);
    assert.equal(clips.reduce((n,c)=>n+c.seconds,0),90);
    assert.deepEqual(errors,[]);
    console.log('PASS classroom + real participant, peer and moderator sessions',shot);
  }catch(e){
    console.error(e,errors);
    for(const [i,d] of [p,student,teacher,maker].entries())if(d){
      console.log(i,(await d.locator('body').innerText()).slice(0,420));
      await d.screenshot({path:resolve(dir,'fail-'+i+'.jpg')});
    }
    process.exitCode=1;
  }finally{await browser?.close()}
})();
