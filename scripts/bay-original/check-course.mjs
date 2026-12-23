// Read-only integrity checks. Optional --mcp checks the same course through the running editor.
import assert from 'node:assert/strict'
import {readFile,readdir,stat} from 'node:fs/promises'
import {join,resolve} from 'node:path'
const course='bay-area-original',dir=resolve('Project',course)
const project=JSON.parse(await readFile(join(dir,'project.fmvmaker.json'),'utf8'))
const {nodes,edges}=project,seen=new Set(),files=new Set(),ages=new Set(),rounds=new Set()
assert.equal(nodes.length,34);assert.equal(edges.length,33)
const slides=nodes.slice(1).map(n=>n.data.lesson).filter(l=>l.mode==='original')
assert.equal(slides.length,24)
assert.equal(slides.reduce((n,l)=>n+l.items.length-1,0),57)
assert.equal(nodes[6].data.lesson.voyage.film.path,'Assets/video/澳门一二三事件.mp4')
const atlas=nodes.find(n=>n.id==='ppt-16').data.lesson
assert.deepEqual(atlas.voyage.atlas.map(m=>[m.name,m.step]),[['新疆',3],['粤港澳大湾区',4]])
assert.equal(atlas.items[3].image,atlas.items[2].image)
assert.equal(atlas.items[4].image,atlas.items[2].image)
assert.equal(atlas.items[5].image,'Assets/slides/16-summary.png')
assert.equal(atlas.voyage.originals[0].image,'Assets/slides/16.png')
assert.deepEqual(nodes[11].data.lesson.voyage.originals.map(r=>r.page),['11','12','13'])
assert.equal(nodes[11].data.lesson.bloom,'Assets/image/莲花绽放.webp')
assert.equal(project.liveSession.localBoardOnly,false)
assert.equal(project.liveSession.cloudBoard,true)
assert.equal(project.liveSession.showDanmaku,true)
assert.deepEqual(nodes.slice(22,28).map(n=>n.data.lesson.sourcePage),[23,24,25,26,27,28])
assert.equal(nodes[0].type,'Start')
assert.equal(nodes[1].id,project.entryNodeId)
assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length)
for(const [i,n] of nodes.entries()){
  assert.equal(n.data.entryNodeId??n.data.nextNodeId,nodes[i+1]?.id)
  assert.deepEqual(edges.filter(e=>e.source===n.id).map(e=>e.target),nodes[i+1]?[nodes[i+1].id]:[])
  if(!i)continue
  const l=n.data.lesson,v=l.voyage
  assert.ok(v.guide.trim()&&v.label.trim())
  const [start,end=start]=v.pages.split('–').map(Number)
  for(let j=start;j<=end;j++)ages.add(j)
  const task=l.kind==='flowBoard'?l:v.activity
  if(task){assert.ok(task.round&&!rounds.has(task.round));rounds.add(task.round)}
  if(v.film?.cues.length)assert.equal(v.film.seconds,6*v.film.cues.length)
  if(l.kind==='flowBoard'){
    assert.deepEqual(l.discussion.obstacles,['制度','标准','通关','货币'])
    assert.deepEqual(l.discussion.quote.filter((s,i)=>i%2),['一个国家、两种制度、三个关税区、三种货币','国际上没有先例','要大胆闯、大胆试'])
    assert.deepEqual(l.columns.map(c=>c.items.length),[5,4,4])
    assert.equal(l.scenarios.flat().length,20)
  }
}
assert.deepEqual([...ages],Array.from({length:34},(_,i)=>i+1))
assert.deepEqual([...rounds],['route','choice'])
JSON.stringify(project,(_,v)=>{if(typeof v==='string'&&v.startsWith('Assets/'))seen.add(v);return v})
for(const f of await readdir(join(dir,'Assets'),{recursive:true})){
 const p=join(dir,'Assets',f),data=await stat(p)
 if(data.isFile()){assert.ok(data.size);files.add('Assets/'+f.replaceAll('\\','/'))}
}
assert.deepEqual(seen,files)
for(const asset of [...files].filter(file=>file.startsWith('Assets/slides/')||file.endsWith('.mp4'))
  .concat('原稿备份/第12次课，澳与湾区1219版(4).pptx')){
  assert.ok((await stat(join(dir,asset))).size>1024,asset+' 未下载完整，请运行 git lfs pull')
}
assert.equal([...files].filter(f=>f.startsWith('Assets/storyboard/')).length,33)
assert.equal([...files].filter(f=>f.endsWith('.mp4')).length,1)
console.log('PASS:',ages.size,'source pages,',nodes.length-1,'scenes,',rounds.size,'rounds,',files.size,'referenced media')
if(process.argv.includes('--mcp')){
 const endpoint='http://127.0.0.1:8080/mcp'
 const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream'}
 let counter=0
 async function call(method,params={}){
   const notify=method.startsWith('notifications/')
   const res=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({
     jsonrpc:'2.0',method,params,...(notify?{}:{id:++counter})
   })})
   assert.equal(res.status,notify?202:200)
   const session=res.headers.get('Mcp-Session-Id')
   if(method==='initialize')headers['Mcp-Session-Id']=session
   assert.ok(session&&headers['Mcp-Session-Id']===session)
   if(notify)return
   const {result,error}=await res.json()
   assert.ok(result&&!error&&!result.isError,JSON.stringify(error||result?.content?.[0]))
   return result
 }
 const server=await call('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'bay-original-course-check',version:'1.0'}})
 try{
   assert.equal(server.serverInfo.name,'chixin-canvas-mcp')
   headers['MCP-Protocol-Version']=server.protocolVersion
   await call('notifications/initialized')
   const {tools}=await call('tools/list')
   async function run(name){
     assert.ok(tools.some(t=>t.name===name))
     const result=await call('tools/call',{name,arguments:{course}})
     return JSON.parse(result.content[0].text)
   }
   const check=await run('validate_course')
   assert.equal(check.ok,true)
   assert.deepEqual(await run('read_course'),project)
   const media=await run('list_media')
   assert.deepEqual(new Set(media.items.map(m=>m.path)),seen)
   console.log('PASS MCP',server.serverInfo,await run('course_summary'),check,media.count,'media')
 }finally{
   assert.equal((await fetch(endpoint,{method:'DELETE',headers})).status,204)
 }
}
