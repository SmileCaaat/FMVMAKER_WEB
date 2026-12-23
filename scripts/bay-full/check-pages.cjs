// Visual rehearsal across all nodes and optional substeps. Chrome + Playwright.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {resolve}=require('node:path');
const dir=resolve('制作校验.local/bayfull',process.env.SNAPS||'screens');
fs.mkdirSync(dir,{recursive:true});
const source=process.env.BASE||'http://127.0.0.1:5173/?localCourse=bay-area-full&classroom=1';
const nodes=require('../../Project/bay-area-full/project.fmvmaker.json').nodes.slice(1);
const height=+(process.env.HEIGHT||810),width=+(process.env.WIDTH||1440);
const failed=[];
const wait=(p,ms)=>p.waitForTimeout(ms);
const num=n=>String(n).padStart(2,'0');
async function shot(p,name,delay=395){
 await wait(p,delay);
 const r=await p.evaluate(()=>{
   const page=document.querySelector('.lesson-stage');
   if(!page)return ['missing'];
   const b=page.getBoundingClientRect();
   return [...document.querySelectorAll('.lesson-stage :is(button,p,span,h1,h2,h3,h4,b,small,li,div)')].filter(e=>{
     if(!e.innerText?.trim()||!e.offsetWidth||e.children.length>1||e.closest('svg'))return false;
     const t=e.getBoundingClientRect(),style=getComputedStyle(e);
     return (e.scrollWidth>e.clientWidth+6 && style.display!=='inline' || t.left<b.left-6||t.right>b.right+6||t.bottom>b.bottom+4||t.top<b.top-6)&&style.visibility!=='hidden'&&style.opacity!=='0';
   }).slice(0,10).map(e=>e.className+': '+e.innerText.trim().slice(0,28));
 });
 if(r.length)console.log(name,r);
 await p.screenshot({path:resolve(dir,name+'.jpg'),quality:93});
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const p=await b.newPage({viewport:{width,height}});
 p.setDefaultTimeout(7000);
 p.on('pageerror',err=>{failed.push(err.stack);console.error(err.message)});
 p.on('console',msg=>{if(msg.type()==='error'&&!/favicon/.test(msg.text()))console.error(msg.text().slice(0,240))});
 try {
  if(!process.env.SKIP_EDITOR&&source.includes('localCourse=')){
   await p.goto(source.split('&classroom')[0]);
   await p.locator('.react-flow__node').first().waitFor();
   await wait(p,1450);
   await p.screenshot({path:resolve(dir,'editor.jpg'),quality:94});
  }
  const keep=process.argv.slice(2).map(Number);
  for(let i=0;i<nodes.length;i++){
   if(keep.length&&!keep.includes(i+1))continue;
   const {id}=nodes[i],name=num(i+1);
   await p.goto(source+'&from='+id,{waitUntil:'domcontentloaded'});
   await p.locator('.lesson-stage').first().waitFor();
   await p.evaluate(()=>document.fonts.ready);
   await shot(p,name,id.startsWith('bay-')?1090:700);
   console.log(name,(await p.locator('.lesson-stage').first().innerText()).slice(0,36).replace(/\n/g,' '));
   if(i===0){
    await p.keyboard.press('m');await shot(p,'menu');
    await p.keyboard.press('h');await shot(p,'guide');
    await p.keyboard.press('Escape');
   }
   if(process.env.STEPS){
    const len=await p.locator('.voy-steps button').count();
    for(let j=1;j<len;j++){
      await p.locator('.voy-steps button').nth(j).click();
      await shot(p,name+'-'+j,j===5&&i===5?1600:480);
    }
   }
  }
 }catch(e){console.error((await p.locator('body').innerText()).slice(0,500));failed.push(e.stack)}
 finally{await b.close()}
 if(failed.length){console.error(failed);process.exitCode=1}
})();
