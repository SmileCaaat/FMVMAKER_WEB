// Exercise the shipped seven rounds with anonymous participants, on loopback only.
const fs=require('node:fs'),assert=require('node:assert/strict'),{randomBytes}=require('node:crypto');
const {resolve}=require('node:path');
const base=process.env.BASE;
assert(base?.startsWith('http://127.0.0.1:'));
const pack=resolve(process.env.PACK||'交付.local/湾区智慧课堂-全程版');
const definitions=JSON.parse(fs.readFileSync(resolve(pack,'project.fmvmaker.json')));
const tasks=definitions.nodes.map(n=>n.data.lesson).map(l=>l?.voyage?.activity??(l?.kind==='flowBoard'?l:null)).filter(Boolean);
assert.equal(tasks.length,7);
const authors=Array.from({length:500},()=>randomBytes(16).toString('hex'));
async function send(url,expected,body,key){
  const req=await fetch(url,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})}});
  const data=await req.json();
  assert.equal(req.status,expected,data.error);return data;
}
(async()=>{
  const {id,owner,desk,links}=await send(base+'api/ink',201,tasks[0]);
  const host=base+'api/ink/'+id+'/';
  const peer='http://127.0.0.1:'+new URL(links[0]).port+'/api/ink/'+id+'/';
  const expect={},projected={};
  const request=(act,data,status=200)=>send(host+act,status,data,owner);
  const submit=(data,code=200)=>send(peer+'submit',code,data);
  let prior;
  try{
    // A single-use teacher action must not advance the subsequent slide.
    const cue={pages:'01',label:'开场',title:'开场',guide:'教师专用提示',actions:[{role:'next',label:'下一步'}]};
    const enter=async id=>{
      const result=request('cue',{...cue,id});
      for(let i=0;i<40;i++){
        const state=await send(peer+'desk',200,undefined,desk);
        if(state.cue?.id===id)return {result};
        await new Promise(done=>setTimeout(done,20));
      }
      throw Error('Instructor prompt did not reach the desk');
    };
    const first=await enter(1);
    assert.deepEqual(Object.keys(await send(peer+'task',200)).sort(),['accepting','board']);
    assert.doesNotMatch(JSON.stringify(await send(peer+'task',200)),/教师专用提示/);
    await send(peer+'tap',200,{id:1,index:0},desk);
    assert.equal((await first.result).index,0);
    await send(peer+'tap',409,{id:1,index:0},desk);
    const second=await enter(2);
    const third=await enter(3);
    assert.deepEqual(await second.result,{});
    await send(peer+'tap',409,{id:2,index:0},desk);
    await send(peer+'tap',200,{id:3,index:0},desk);
    assert.equal((await third.result).index,0);
    console.log('PASS private notes, single-use taps and stale classroom controls');
    for(const [index,board] of tasks.entries()){
      const {round,columns}=board;
      if(index){
        const sw=await request('switch',board);
        assert.equal(sw.count,0);assert.equal(sw.projected.length,0);
        assert.deepEqual(sw.previous.counts,expect[prior.round]);
        await submit(prior,409);
      }
      const choices=authors.map((author,n)=>({author,round,note:'内部演练'+n,route:columns.map(c=>{
        const slot=n%c.items.length;n=Math.floor(n/c.items.length);return slot;
      })}));
      const answers=[];
      for(let i=0;i<500;i+=50)answers.push(...await Promise.all(choices.slice(i,i+50).map(q=>submit(q))));
      assert.equal(new Set(answers.map(a=>a.number)).size,500);
      const status=await send(peer+'desk?round='+round,200,undefined,desk);
      assert.equal(status.entries.length,500);
      if(round==='route')assert.equal(new Set(status.entries.map(e=>e.choice.route.join('-'))).size,80);
      await submit({...choices[0],author:randomBytes(16).toString('hex')},429);
      const selected=await request('project',{round,picks:answers.slice(0,2)});
      assert.equal(selected.projected.length,2);
      projected[round]=selected.projected;
      choices[0].route[0]=1;choices[0].note='新稿待选';
      const updated=await submit(choices[0]);
      assert.equal(updated.number,answers[0].number);
      await request('project',{round,picks:answers.slice(0,2)},409);
      const after=await request('screen');
      assert.deepEqual(after.projected,projected[round]);
      const count=columns.map((c,i)=>c.items.map((_,j)=>choices.filter(v=>v.route[i]===j).length));
      expect[round]=count;
      assert.deepEqual(after.counts,count);assert.equal(after.count,500);
      prior=choices[20];
      await request('pause',{round,accepting:false});await submit(prior,409);
      console.log(round,after.count,JSON.stringify(count));
    }
    const totals=await request('summary');
    assert.equal(Object.keys(totals).length,7);
    assert.doesNotMatch(JSON.stringify(totals),/演练|新稿待选|author|note|projected/);
    for(const t of tasks.slice().reverse()){
      const {round}=t;
      const back=await request('switch',t);
      assert.deepEqual(back.counts,expect[round]);assert.deepEqual(back.projected,projected[round]);
      assert.deepEqual(totals[round],{round,title:t.title,columns:t.columns,count:500,counts:expect[round]});
    }
  }finally{await request('end',{})}
  await request('summary',undefined,410);
  console.log('PASS 500 simulated submissions per round, 7 rounds, 50 concurrent requests per batch, stale and paused submissions, updates, teacher selections, re-entry and anonymous export.');
})().catch(e=>{console.error(e);process.exitCode=1});
