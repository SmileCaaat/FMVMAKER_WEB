// Update only the maps in the teacher's p. 16, preserving every other authored node.
const {readFileSync,copyFileSync,writeFileSync,existsSync}=require('node:fs')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const dir=resolve('Project/bay-area-original')
const work=resolve('制作校验.local/bayoriginal/p16')
function applyMaps(lesson,asset){
  const meta=lesson.voyage
  assert.equal(meta.pages,'16')
  assert.equal(lesson.items.length,6)
  const base=lesson.items[2].image
  // Both intermediate views have the same native background. The conclusion follows the second map.
  const builds=meta.originals?.[0]?.builds??{3:lesson.items[3].image,4:lesson.items[4].image}
  meta.originals=[{page:'16',image:lesson.art,builds}]
  meta.atlas=[
    {name:'新疆',step:3,image:asset('Assets/image/新疆向西开放.svg','west.svg'),
      still:asset('Assets/image/新疆向西开放.png','west.png'),width:822},
    {name:'粤港澳大湾区',step:4,image:asset('Assets/image/湾区向海开放.svg','sea.svg'),
      still:asset('Assets/image/湾区向海开放.png','sea.png'),width:978}
  ]
  meta.label='开放方向对照'
  meta.guide='先看新疆怎样从陆路连接中亚和欧洲，再看粤港澳大湾区怎样从海上连接世界。点图放大，按 Esc 返回。请学生对照两图，说说两种通道怎样共同服务内地、联系国际市场。最后点出原稿结论。'
  for(const [index,title] of [[3,'新疆向西开放'],[4,'大湾区向海开放']]){
    lesson.items[index].label=title
    lesson.items[index].image=base
  }
  lesson.items[5].image=asset('Assets/slides/16-summary.png','16-summary.png')
}
module.exports=applyMaps
if(require.main===module){
  const file=resolve(dir,'project.fmvmaker.json')
  const project=JSON.parse(readFileSync(file,'utf8'))
  const node=project.nodes.find(n=>n.id==='ppt-16')
  assert.equal(node.data.lesson.mode,'original')
  const snapshot=resolve(work,'initial.json')
  if(!existsSync(snapshot))copyFileSync(file,snapshot)
  applyMaps(node.data.lesson,(asset,file)=>{
    copyFileSync(resolve(work,file),resolve(dir,asset))
    return asset
  })
  writeFileSync(file,JSON.stringify(project,null,2)+'\n')
  console.log('Updated',node.id)
}
