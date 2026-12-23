/**
 * Seed only the new, teacher-deck project. Run render.ps1 before this step.
 * Example: node scripts/bay-original/compose.mjs <video.mp4> [render-directory]
 */
import assert from 'node:assert/strict'
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import applyMaps from './apply-atlas.cjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const source=resolve(root,'Project/bay-area-full')
const dir=resolve(root,'Project/bay-area-original')
const frames=resolve(process.argv[3]||'制作校验.local/bayoriginal')
const output=resolve(dir,'project.fmvmaker.json')
if(existsSync(output)&&!process.argv.includes('--replace-seed'))throw Error('已存在原稿版。请保留画布编辑成果。')
assert(process.argv[2]&&existsSync(process.argv[2]),'请传入老师提供的 MP4')
const read=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const base=read(resolve(source,'project.fmvmaker.json'))
const count=read(resolve(frames,'steps.json'))
const stages=[]
const copied=new Set()
const number=n=>String(n).padStart(2,'0')
const slide=n=>'Assets/slides/'+number(n)+'.png'
const thumb=n=>'Assets/storyboard/ppt-'+number(n)+'.jpg'
const video='Assets/video/澳门一二三事件.mp4'
function copy(path,from){
  const to=resolve(dir,path)
  mkdirSync(dirname(to),{recursive:true})
  copyFileSync(from,to)
  copied.add(path)
  return path
}
const topics={
  1:['久久为功','从标题入手，请同学说一个自己与粤港澳大湾区的联系。'],
  2:['课程目录','认识湾区、看早收清单，再讨论个人的成长。'],
  3:['课堂讨论','请大家先记住这两个问题，课末回到这里。'],
  4:['图片猜猜看','先猜拍摄地点，再分别揭晓水库与大楼的线索。'],
  5:['历史的联系','先猜两张图的背景，再追问它们和前一页图片的共同点。'],
  6:['共同的联系','揭示最后的结论后，点左下角播放澳门“一二三”事件视频，或按 V。按 Esc 回到本页，向右翻页继续。'],
  7:['初识湾区','先在图上找到珠江口，再揭晓经济与产业信息。'],
  8:['四大湾区','先请学生比较各项数据，再逐项点击，找出优势和差距。'],
  9:['湾区人的认识','从经济总量、土地面积和人口引出对湾区的认识。'],
  10:['战略定位','依次显示三重定位与问题。翻页后，请学生选择要素、入口和市场。'],
  14:['黄金交易','按原稿逐步展开交易平台、交割地点和境外机构的选择，联系刚才的堵点。'],
  15:['再读原话','点击突出“国际上没有先例”。请同学联系刚才的黄金交易案例。'],
  16:['战略意义','先看三重定位，再依次展开战略意义和两幅地图。'],
  17:['政策核心','回看规划纲要，区分交通、规则和人文三个层次的联通。'],
  18:['内地九市','先问各城市群的定位，再逐条揭晓两岸分工。'],
  19:['香港定位','按原稿逐项讨论香港的功能。'],
  20:['澳门定位','从旅游休闲、文化交汇和美食谈澳门的特点。'],
  21:['本章小结','请学生复述支点、差异和分工，再进入四大平台。'],
  29:['规则机制','从刚才的口岸查验过渡到规则衔接，再逐项展开例子。'],
  30:['心联通','请学生从身边找一个青年交流的例子。'],
  31:['小海豚','先看三地志愿服务，再讨论跨区域组织服务的条件。'],
  32:['小组任务','三选一，说明资料来源、分工和展示方法。'],
  33:['本章小结','回扣科技创新、合作平台和区域协同。'],
  34:['职业规划','回到开课的两个问题，完成采访与点评。需要时按 M 导出手机互动汇总。']
}
const sections=['课堂导入','初识湾区','战略支点','城市定位','平台交通','跨境往来','青年行动']
const original=n=>{
  const page=number(n), [title,guide]=topics[n]
  const items=Array.from({length:count[n]+1},(_,index)=>{
    const image=n===15&&index===0||n!==15&&index===count[n]?slide(n):
      copy('Assets/slides/'+page+'-'+index+'.png',resolve(frames,'steps/'+n+'-'+index+'.png'))
    return {label:index===0?'进入页面':'点击 '+index,heading:'',detail:'',image}
  })
  const voyage={pages:page,label:'教师原稿',thumbnail:thumb(n),guide}
  if(n===6)voyage.film={title:'澳门“一二三”事件',seconds:300.366667,path:copy(video,process.argv[2]),cues:[]}
  stages.push({id:'ppt-'+page,name:title,lesson:{kind:'bayVoyage',mode:'original',chapter:sections[Math.floor(stages.length/5)],
    title,prompt:'',art:slide(n),voyage,items}})
  if(n===16)applyMaps(stages.at(-1).lesson,(path,file)=>copy(path,resolve(frames,'p16',file)))
}
function retained(id,name,pages){
  const {data}=base.nodes.find(n=>n.id===id)
  const lesson=structuredClone(data.lesson)
  const meta=lesson.voyage
  meta.pages=pages.length===1?number(pages[0]):pages.map(number).join('–')
  const compare=lesson.kind==='flowBoard'?[11,12,13]:lesson.mode==='decision'?[13,12]:pages
  meta.originals=compare.map(n=>({page:number(n),image:slide(n),
    moment:n===12?'quote':n===13?'obstacles':undefined}))
  if(lesson.kind==='flowBoard'){
    meta.guide='请同学点选要素、湾区入口和市场，或点“看一条示例”。鼠标停在金色莲花上，依次看制度、通关、标准、货币。点击莲花看协作示例，请学生提出其他可能。追问“堵点？”，看第 12 页原话，再回到同一条路线查看堵点。'
    lesson.lotus=['汇流','受阻'].map(state=>{
      const path='Assets/image/莲花'+state+'.jpg'
      const archived=resolve(frames,'../bayarea/pre-regional/bay-area/Assets/image/熔炉'+state+'.jpg')
      if(existsSync(archived))return copy(path,archived)
      assert(existsSync(resolve(dir,path)),path)
      copied.add(path)
      return path
    })
    const strip=resolve(frames,'lotus/莲花绽放.webp')
    lesson.bloom='Assets/image/莲花绽放.webp'
    if(existsSync(strip))copy(lesson.bloom,strip)
    else {
      assert(existsSync(resolve(dir,lesson.bloom)),'Run node scripts/bay-original/bloom.cjs first')
      copied.add(lesson.bloom)
    }
  }else if(lesson.kind==='bayAtlas'){
    // The transit engine uses page as its stable camera key. sourcePage is the new printed number.
    lesson.sourcePage=pages[0]
  }
  stages.push({id,name,lesson})
}
for(let i=1;i<=34;i++){
  copy(slide(i),resolve(frames,'slides/'+i+'.png'))
  if(topics[i]){
    const atlasThumb=resolve(frames,'p16/ppt-16.jpg')
    copy(thumb(i),i===16&&existsSync(atlasThumb)?atlasThumb:resolve(frames,'thumbs/'+i+'.jpg'))
    original(i)
  }else if(i===11)retained('bay-09','战略支点',[11,12])
  else if(i===13)retained('voy-decision','堵点与破局',[13])
  else if(i===22)retained('voy-platforms','四大平台',[22])
  else if(i>=23&&i<=28)retained('bay-'+(i-2),['跨海大桥','广深港高铁','深中通道','城际接驳','车辆跨境','口岸查验'][i-23],[i])
}
assert.equal(stages.length,33)
const entryNodeId=stages[0].id
const nodes=[{...base.nodes[0],data:{title:'开始',entryNodeId}}], edges=[]
stages.forEach(({id,name,lesson},i)=>{
  const next=stages[i+1]
  lesson.next=next?.name||'回到开场'
  lesson.voyage.section=sections[Math.floor(i/5)]
  const position={x:(i%5)*284,y:Math.floor(i/5)*227}
  const data={title:lesson.voyage.pages+' '+name,image:lesson.art,fit:'contain',backgroundColor:'#061f28',advanceMode:'click',lesson}
  if(next)data.nextNodeId=next.id
  edges.push({id:'edge-'+id,source:nodes.at(-1).id,target:id,sourceHandle:'flow-out',targetHandle:'flow-in'})
  nodes.push({type:'Image',id,position,data})
})
const project={...base,projectName:'久久为功 · 推动粤港澳大湾区建设（教师原稿版）',nodes,edges,entryNodeId}
project.liveSession={...project.liveSession,localBoardOnly:false,cloudBoard:true,showDanmaku:true}
const json=JSON.stringify(project,null,2)+'\n'
const media=new Set([...json.matchAll(/"(Assets\/[^"]+)"/g)].map(m=>m[1]))
for(const path of media)if(!copied.has(path)){
  const preview=resolve(frames,'preview-frames',path.split('/').at(-1))
  if(path.startsWith('Assets/storyboard/')&&existsSync(preview))copy(path,preview)
  else if(path.startsWith('Assets/storyboard/')&&existsSync(resolve(dir,path)))copied.add(path)
  else copy(path,resolve(source,path))
}
assert.equal(copied.size,media.size)
writeFileSync(output,json)
console.log(project.projectName,nodes.length,'nodes',edges.length,'edges',media.size,'media')
