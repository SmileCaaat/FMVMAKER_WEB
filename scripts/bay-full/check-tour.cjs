const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),{resolve}=require('node:path');
const url=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1';
const dir=resolve('制作校验.local/bayfull',process.env.SNAPS||'tour');
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const p=await b.newPage({viewport:{width:1366,height:768}});
 const click=async name=>p.getByRole('button',{name,exact:true}).first().click();
 const wait=n=>p.waitForTimeout(n);
 const screenshot=async n=>p.screenshot({path:resolve(dir,n+'.jpg'),quality:91});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  p.setDefaultTimeout(6700);
  await p.goto(url);
  await p.locator('.voy-cover').waitFor();await p.keyboard.press('m');
  await p.locator('.voy-row button').nth(12).click();
  await p.locator('.geo-map[data-ready=true]').waitFor();
  await click('60 秒巡览');await wait(1760);
  await click('暂停');await wait(230);
  const before=await p.locator('.bay-tour-track i').getAttribute('style');
  await wait(1220);
  assert.equal(await p.locator('.bay-tour-track i').getAttribute('style'),before);
  await click('继续');
  const time=Date.now(),visited=new Set();
  while(await p.locator('.bay-tour-track').count()){
   const n=await p.locator('.bay-kicker b').first().innerText();
   if(!visited.has(n)){
    visited.add(n);console.log(n,'elapsed',Math.round((Date.now()-time)/1000));
    await wait(1820);await screenshot(n);
    assert.equal(await p.locator('.geo-map canvas').count(),1);
   }
   if(Date.now()-time>70000)throw Error('tour did not end');
   await wait(490);
  }
  await wait(560);
  assert.deepEqual([...visited],['22','23','24','25','26','27']);
  assert.equal(await p.locator('.bay-kicker b').first().innerText(),'27');
  await p.keyboard.press('PageDown');await p.locator('.bay-match').waitFor();
  assert.deepEqual(errors,[]);console.log('PASS six real-time 3D stops, pause, resume, final transition to rules.');
 }catch(e){await screenshot('failed');console.error(e);process.exitCode=1}finally{await b.close()}
})();
