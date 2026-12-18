/** Build the separate classroom edition from a read_course snapshot or the original on disk.
 * Run with node scripts/long-march/build.mjs [snapshot.json]. Existing output needs --rebuild.
 * Keeps original media and files independent. Artwork and relief images live in the new course.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { buildMaps, writeOptions } from './maps.mjs';
import { campaign } from './campaign.mjs';
const root = fileURLToPath(new URL('../../Project/', import.meta.url));
const source = path.join(root,'weidazhuanzheclean');
const out = path.join(root,'weidazhuanzhe-smart');
const output = path.join(out,'project.fmvmaker.json');
if (fs.existsSync(output) && !process.argv.includes('--rebuild')) throw Error('交互版已存在，覆盖需要 --rebuild');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const original = read(path.join(source,'project.fmvmaker.json'));
const snapshot = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const project = snapshot ? read(snapshot) : original;
if (JSON.stringify(project) !== JSON.stringify(original)) throw Error('MCP 快照与磁盘不符，请重新读取');
const old = Object.fromEntries(project.nodes.map(n => [n.id,n]));
const find = id => {
  if (!old[id]) throw Error('缺少原节点 ' + id);
  return old[id];
};
const uid = (type, key) => type + '_' + createHash('sha256').update(key).digest('hex').slice(0,8);
const byTitle = name => {
  const nodes = project.nodes.filter(n => n.data.title === name);
  if (nodes.length !== 1) throw Error('标题缺失或重名 ' + name);
  return nodes[0];
};
const page = (id, title, image, lesson) => ({
  id:'node_image_' + id, type:'Image', data:{
    title, image:'Assets/image/'+image, fit:'contain', backgroundColor:'#1c130e',
    advanceMode:'click', autoAdvanceSeconds:3, lesson,
    enterTransitionMode:'crossfade', enterTransitionDurationMs:350,
  }
});
const question = (id, title, image, chapter, mode, text, hint, next, responses=false) =>
  page(id,title,image+'.png',{kind:'question',chapter,mode,title:text,hint,next,responses});
const sequence = (id,title,image,chapter,heading,items,next) =>
  page(id,title,image+'.png',{kind:'sequence',chapter,title:heading,items:items.map(([title,detail])=>({title,detail})),next});
const maps=buildMaps();
const intro='第一幕　绝境';
const struggle='第二幕　转折';
const newEra='第三幕　新境';
const background=question('a1e028d1','长征背景 · 弹幕','于都夜渡',intro,'弹幕交流',
  '中央红军为什么要实行\n战略转移呢？','或者说红军长征的背景是什么？','回看出发前',true);
const context=sequence('a1e028d2','出发前的危局','灯下行军图',intro,'出发前的危局',[
  ['第五次反“围剿”失利','1934年4月，广昌战役失利，中央苏区北部门户洞开。'],
  ['“铁桶围剿”计划','铁丝网、碉堡层层推进，根据地的生存空间越来越小。'],
  ['情报送到瑞金','项与年冲破封锁送出情报，中央决定提前转移。']
],'各路红军');
const teams=question('a23d6100','几支队伍 · 口答','灯下行军图',intro,'口头作答',
  '大家知道当时有几支队伍\n进行了长征吗？','请说出你知道的队伍。','展开行军图');
const overview=page('a23d6101','各路红军 · 行军图','各路红军地势.jpg',maps.armies);
const marsh=question('b5012ad1','三过草地 · 弹幕与分享','草地相扶',struggle,'弹幕交流　·　起立分享',
  '这支部队是红四方面军，\n它为什么要三过草地？','结合课前查阅的资料，分享你的观点。','回到松潘草地',true);
const crossings=page('b5012ad2','三过草地 · 北上与南下','松潘草地地势.jpg',maps.grass);
const first=question('b607bce0','最先到达陕北 · 口答','陕北山塬',struggle,'口头作答',
  '长征的四支队伍中，\n是哪一支最先到的陕北？','想一想刚才视频中的行军历程。','揭晓答案');
const red25=question('b607bce1','红25军 · 辨析与分享','陕北山塬',struggle,'红25军　·　1935年9月15日抵达永坪镇',
  '为什么会是这支部队\n先到达呢？','先到，就一定先出发吗？\n请用一句话说说你的理由。','梳理四个原因',true);
const why=sequence('b607bce2','红25军 · 四个原因','灯下行军图',struggle,'为什么是红25军？',[
  ['较早出发，目标明确','中央红军10月出发，红25军同年11月从何家冲出发，打出北上抗日的旗号。'],
  ['轻装上阵，队伍年轻','出发时全军2980人，平均年龄十七八岁。'],
  ['独立自主，决策果断','在沣峪口获悉中央红军动向，决定西征北上。'],
  ['落脚有依托','途中有鄂豫陕根据地，到陕北有红26、红27军接应。']
],'回到课程主题');
const turning=question('c708a2f1','伟大转折 · 弹幕','群峰破晓',newEra,'弹幕交流',
  '为什么说长征不仅是一次\n战略转移，更是一场深刻的\n伟大转折呢？','请用一两个词或一句话来总结。','展开三大转变',true);
const changes=sequence('c708a2f2','伟大转折 · 三大转变','群峰破晓',newEra,'三大转变',[
  ['军事指挥方针','从教条僵化到灵活机动'],
  ['思想路线','从照搬经验到独立自主、实事求是'],
  ['战略目标','从国内革命战争转向抗日民族战争']
],'长征精神');
const today=question('c8092f01','我们这代人的长征 · 发言','青年的长征',newEra,'起立分享　·　2–3人',
  '作为新时代的青年，\n你们认为你们还有\n“长征”吗？','或者说，还需要发扬长征精神吗？','结课自评');

// Keep the existing voting Context ID so the final chart resolves to this round.
const vote=byTitle('沙盘推演');
const recon={id:'node_imagecontext_410aa001',type:'ImageContext',data:{...vote.data,title:'沙盘推演 · 观察战局'}};
vote.data.image='Assets/image/赤水沙盘地势.jpg';
const discussion=byTitle('三条路线讨论');
const geo=['block_mediatoggleblock_b71fe491','block_mediatoggleblock_6a969954','block_mediatoggleblock_11839a34'].map(find);
const options=['block_mediatoggleblock_b37e3249','block_mediatoggleblock_3e87537a','block_mediatoggleblock_2dd9b7d6'].map(find);
const closeVote=find('block_videoblock_8a7c18d7');
const controlStyle={backgroundColor:'#8f2116',color:'#fff8e6',fontSize:21,borderRadius:5,borderWidth:1,borderColor:'#fee1ac',motion:'lift'};
const button=(id,label,dest,rect)=>({id:'block_videoblock_'+id,type:'VideoBlock',
  data:{decisionText:label,destinationNodeId:dest.id,buttonRect:rect,buttonStyle:controlStyle,participateInVote:false}});
const startVoting=button('410aa011','开始路线投票',vote,{x:.744,y:.863,width:.219,height:.081});
const voteArt={id:'block_imageblock_410aa012',type:'ImageBlock',data:{
  image:'Assets/image/三条行动方案.svg',x:0,y:0,width:1,height:1,opacity:1,showTiming:'always'
}};
const groups=[
  {title:'北上入川',statement:'北渡长江，进入四川，与红四方面军会合。',review:'长江沿线已有重兵，强渡面临封锁。'},
  {title:'东返湘西',statement:'掉头向东，转战湘西，与红二、红六军团会合。',review:'湖南方向已有重兵，折返可能再入合围。'},
  {title:'就地扎根',statement:'建立根据地，开展游击战争。',review:'川黔边境物产匮乏，难以长期供养数万人的队伍。'},
].map((group,i)=>({...group,blockId:options[i].id}));
const comments=page('410aa003','路线点评 · 对照史实','灯下行军图.png',campaign(groups,vote.id));
comments.id='node_imagecontext_410aa003';
Object.assign(discussion,page('410aa002','三条路线讨论','灯下行军图.png',{
  kind:'discussion',chapter:'第二幕　转折',title:'你为什么选择这条路线？',next:'路线图解',
  prompt:'选择同一路线的同学一组，每组派一名代表阐述理由。',
  reviewTitle:'再看这三条路线',reviewPrompt:'如果站在对手的角度，这些路线会遇到什么困难？',
  seconds:120,contextNodeId:vote.id,groups
}),{id:'node_imagecontext_5bfe6031'});
geo.forEach((n,i)=>Object.assign(n.data,{
  exclusiveGroup:'战局',buttonStyle:{...controlStyle,backgroundColor:'#192921e6',fontSize:18},
  buttonRect:{x:.026,y:.082+i*.102,width:.158,height:.074},participateInVote:false
}));
options.forEach((n,i)=>Object.assign(n.data,{
  exclusiveGroup:'路线推演',mediaPath:'Assets/image/方案'+'ABC'[i]+'.svg',
  buttonRect:{x:.039,y:[.291,.49,.689][i],width:.249,height:.073},
  buttonStyle:{...controlStyle,backgroundColor:'#693623',fontSize:22},showTiming:'always',
  mediaRect:{x:0,y:0,width:1,height:1},participateInVote:true,variableEffects:[],variableConditions:[]
}));
Object.assign(closeVote,button('8a7c18d7','收票，进入讨论',discussion,{x:.753,y:.87,width:.213,height:.077}));
project.variables=project.variables.filter(v=>v.id!=='var_57f78b');
fs.mkdirSync(path.join(out,'Assets/image'),{recursive:true});
writeOptions(path.join(out,'Assets/image'),groups);

const recap=byTitle('雪山草地过程');
recap.data.title='长征回顾';
recap.data.advanceMode='click';
byTitle('湘江战役').data.isLooping=false;
byTitle('互动提问2湘江战役').data.title='湘江战役 · 战损之问';
byTitle('互动提问2湘江战役要点').data.title='湘江战役 · 讨论要点';
byTitle('课前导入引导').data.responseWall=true;
byTitle('湘江战役 · 战损之问').data.responseWall=true;
byTitle('现场统计').data.classroomRecap={
  chapter:newEra,title:'回望这段长征',next:'长征关键数据',
  prompt:'回到开课时的问题。现在说到长征，你最先想到的是什么？',
  questions:[
    '哪一次抉择改变了红军的命运？',
    '你会用哪个词来概括这场转折？',
    '你打算怎样走好自己的长征路？',
  ],
};
const order=[
  byTitle('开始'),byTitle('开启征途'),byTitle('课前导入引导'),byTitle('AI数据换算'),
  background,context,teams,overview,
  byTitle('湘江战役'),byTitle('湘江战役 · 战损之问'),byTitle('湘江战役 · 讨论要点'),
  byTitle('走进遵义'),byTitle('会议影像'),byTitle('遵义会议要点'),byTitle('遵义会议意义'),byTitle('遵义会议小结'),
  byTitle('四渡赤水影像'),byTitle('四渡赤水'),byTitle('沙盘推演视频'),recon,vote,discussion,comments,
  byTitle('四渡赤水动画'),byTitle('四渡赤水路线'),marsh,crossings,recap,first,red25,why,turning,changes,
  byTitle('长征精神封面'),byTitle('轮播'),byTitle('长征精神解读'),byTitle('长征精神内涵'),today,
  byTitle('结课自评'),byTitle('现场统计'),byTitle('长征关键数据'),byTitle('结束')
];
const children=new Map();
for (const e of project.edges.filter(e=>e.targetHandle==='block-in')) {
  if (!children.has(e.target)) children.set(e.target,[]);
  children.get(e.target).push(find(e.source));
}
children.set(recon.id,[...geo,startVoting]);
children.set(vote.id,[voteArt,...options,closeVote]);
children.set(comments.id,[]);
const edges=[],nodes=[];
const flow=project.edges.filter(e=>e.sourceHandle==='flow-out');
order.forEach((node,i)=>{
  const next=order[i+1]?.id ?? '';
  node.position={x:300*i-640,y:-165};
  nodes.push(node);
  if (['Image','Video','LiveAnalytics'].includes(node.type)) node.data.nextNodeId=next;
  if (next) edges.push({
    id:flow.find(e=>e.source===node.id)?.id ?? uid('edge',node.id),
    source:node.id,target:next,sourceHandle:'flow-out',targetHandle:'flow-in'
  });
  (children.get(node.id) ?? []).forEach((child,index)=>{
    if (['VideoBlock','HotspotBlock'].includes(child.type)) {
      child.data.participateInVote=node.data.title==='结课自评';
      child.data.destinationNodeId=next;
    }
    child.position={x:node.position.x+24,y:node.position.y+100+index*72};
    nodes.push(child);
    edges.push({id:'edge_'+child.id+'_'+node.id,source:child.id,target:node.id,sourceHandle:'block-out',targetHandle:'block-in'});
  });
});
project.nodes.filter(n=>n.type==='Comment').forEach((n,i)=>{
  n.position={x:byTitle('会议影像').position.x+(i-1)*300,y:-380};
  nodes.push(n);
});
const all=new Set(nodes.map(n=>n.id));
if (nodes.length!==all.size || project.nodes.some(n=>!all.has(n.id))) throw Error('节点遗漏或重复');
Object.assign(project,{nodes,edges,projectName:'伟大的转折 · 智慧课堂版'});
if (new Set(edges.map(e=>e.id)).size!==edges.length) throw Error('连线重复');
const assetPaths=new Set();
function collect(x) {
  if (typeof x==='string' && x.startsWith('Assets/')) assetPaths.add(x);
  if (x && typeof x==='object') Object.values(x).forEach(collect);
}
collect(project);
for (const asset of assetPaths) {
  const dest=path.join(out,asset);
  if (asset.includes('..')) throw Error(asset);
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    const originalAsset = path.join(source,asset);
    if (!fs.existsSync(originalAsset)) throw Error('请从版本库还原智慧课堂版素材 ' + asset);
    fs.copyFileSync(originalAsset,dest,fs.constants.COPYFILE_EXCL);
  }
}
fs.writeFileSync(output,JSON.stringify(project,null,2)+'\n');
console.log({pages:order.length-1,nodes:nodes.length,edges:edges.length,assets:assetPaths.size});
