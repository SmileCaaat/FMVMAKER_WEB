import fs from 'node:fs';
import '../../src/vendor/mapstage/mapstage-story.js';

// The river and settlement locations are geographic reference data only.
// See ../../public/lesson-maps/MAPS.txt for the ODbL extract. Routes are generalized.
const rivers=JSON.parse(fs.readFileSync(new URL('waterways.json',import.meta.url),'utf8'));
const base='Assets/image/';
const sites=[
  ['zunyi','遵义',106.92,27.69,46,12],
  ['tucheng','土城',105.996,28.277,-48,-39],
  ['maotai','茅台',106.37,27.859,-32,50],
  ['taiping','太平渡',106.037,28.142,-43,29],
  ['erlang','二郎滩',106.172,28.152,40,-47],
  ['zhaxi','扎西',105.046,27.847,-15,48],
  ['pass','娄山关',106.848,28.055,38,-26],
  ['yibin','宜宾',104.64,28.755,-45,32],
  ['luzhou','泸州',105.44,28.874,38,-35],
  ['east','湘西方向',109.8,28.73,12,-54],
  ['jiang','长江',105.04,28.82,48,-45,true],
  ['chishui','赤水河',106.26,28.03,-38,34,true],
  ['south','乌江',106.75,27.31,-20,46,true],
].map(([id,name,x,y,dx,dy,river=false])=>({id,name,lngLat:[x,y],offset:[dx,dy],river,
  confidence:'C',approx:true,tier:river?'pass':'medium',source:'OpenStreetMap · 区域示意'}));

const pos=Object.fromEntries(sites.map(s=>[s.id,s.lngLat]));
const paths=[
  ['zunyi',[106.76,27.96],[106.38,28.27],[106.03,28.45],[105.58,28.59],[105.14,28.78],[105.04,29.07]],
  ['zunyi',[107.41,27.84],[107.98,27.76],[108.43,27.88],[108.9,28.19],[109.34,28.33],'east'],
  ['zunyi',[106.81,27.75],[106.79,27.84],[106.68,27.91],[106.52,27.94],[106.44,28.02],[106.30,28.06],[106.14,27.94]],
  ['zunyi',[106.78,27.96],[106.55,28.2],[106.23,28.30],'tucheng',[105.80,28.25],[105.46,28.17],[105.25,28.01],'zhaxi'],
  ['zhaxi',[105.34,27.94],[105.67,27.98],[105.93,28.09],'taiping',[106.20,28.26],[106.45,28.33],[106.75,28.14],'pass','zunyi'],
  ['zunyi',[106.72,27.76],[106.53,27.84],'maotai',[106.2,27.83],[106.07,27.94],[105.89,28.01]],
  [[105.89,28.01],[106.05,28.055],'erlang',[106.31,28.19],[106.49,28.08],[106.57,27.89],[106.65,27.61],[106.60,27.45],[106.72,27.22]],
];
const focus=[
  ['yibin','luzhou','tucheng','zunyi'], ['zunyi','east'], ['tucheng','zunyi','maotai'],
  ['zunyi','zhaxi','tucheng','pass'], ['zunyi','zhaxi','taiping','erlang','pass'],
  ['zunyi','maotai','tucheng','erlang'], ['erlang','taiping','tucheng','south','zunyi'],
];
const active=[['jiang','zunyi'],['east','zunyi'],['zunyi','tucheng'],['tucheng','zhaxi'],['taiping','erlang'],['maotai'],['erlang','south']];
const primary=paths.map((line,i)=>({
  id:'march-'+i,side:'red',role:'primary',coords:line.map(p=>typeof p==='string'?pos[p]:p),curve:'none',
  draw:[i*6+.55,i*6+4.15],hold:(i+1)*6,ghost:i<3,confidence:'C',approx:true,
}));
export const story={
  version:1,id:'chishui-campaign',duration:42,fps:30,look:{skin:'parchment'},sites,
  routes:[...primary,
    {id:'block-north',side:'enemy',role:'reaction',coords:[[104.58,28.99],[104.96,28.97],[105.26,29.03],[105.57,29.05]],curve:'none',draw:[3.5,5.1],hold:6},
    {id:'block-east',side:'enemy',role:'reaction',coords:[[109.06,28.9],[108.94,28.47],[109.23,28.08],[109.49,27.88]],curve:'none',draw:[9.5,11.1],hold:12},
  ],
  shots:focus.map((fit,i)=>({t:i*6,fit,move:1.25,push:0.055})),
  beats:active.map((a,i)=>({t:i*6,active:a})),cards:[],compliance:{profile:'cn-video',full:[]},
};
globalThis.MapStage.validateStory(story);

// These two-way prompts are classroom hypotheses, not a record of a command meeting.
// The positions of the choice labels indicate broad directions only.
const predictions=[
  ['土城之后，下一步往哪走？','土城战斗后，原来准备北渡长江。眼下该继续北上，还是先换一个方向？','tucheng',
    ['继续北上',106.31,28.59],['向西转移',105.39,28.04],1],
  ['抵达扎西后，怎样找空隙？','敌军把兵力调往川南，黔北防守转弱。此时会往哪边走？','zhaxi',
    ['折回黔北',106.52,28.32],['继续西进',104.54,27.71],0],
  ['再调敌军，往哪里走？','遵义战役后，敌军继续追堵。如果要让对方以为红军仍想北渡长江，可以怎样行动？','zunyi',
    ['直接南下',106.83,27.34],['向西渡河',106.12,27.96],1],
  ['对手北调，怎样利用空隙？','三渡之后，敌军向北调动。在对方调整部署之前，红军会向哪里转移？',[105.89,28.01],
    ['折返向东',106.51,27.73],['继续向北',105.96,28.42],0],
].map(([title,prompt,origin,a,b,actual])=>({
  title,prompt,origin:typeof origin==='string'?pos[origin]:origin,actual,
  options:[a,b].map(([label,x,y])=>({label,target:[x,y]})),
}));

export function campaign(groups,contextNodeId) {
  const details=[
    ['北上入川','江对岸，谁在等？','长江险渡','课堂假设　A','北渡长江可以接近友军。可要让大队人马过江，哪一个条件最要紧？','长江沿线已有重兵设防。渡口、船只和过江时间都会限制行动。','讲稿第 54、60 段 · 长江沿线',[105.10,28.91],'渡口受阻'],
    ['东返湘西','折返能出其不意吗？','湘西隘口','课堂假设　B','掉头东进有望接近友军。如果对手也预判了会合方向呢？','湖南方向布有重兵。越是容易预见的行军目标，越可能让对手提前封堵。','讲稿第 55、60 段 · 湖南方向',[109.15,28.33],'合围风险'],
    ['就地扎根','粮食能撑多久？','山乡余粮','课堂假设　C','山地便于隐蔽。数万人的队伍停下来，每天需要从哪里获得给养？','川黔边境物产有限。长期停留会加大筹粮压力，也会给对手留下收紧包围的时间。','讲稿第 56、60 段 · 川黔边境',[106.14,27.94],'补给承压'],
    ['一渡','为什么先向西？','土城夜渡','1935 年 1 月 29 日','土城战斗后，原定的北渡长江计划还能照常实施吗？','中央红军从土城、元厚等地西渡赤水，转入川南，随后向扎西地区集结。','中央纪委网站《四渡赤水出奇兵》',pos.tucheng,'土城西渡'],
    ['二渡','回到黔北，是退回原点吗？','娄山关晨光','1935 年 2 月 18—21 日','敌军把兵力调往川南时，原来的哪一处防线出现了空隙？','红军转向东进，经太平渡、二郎滩等渡口再渡赤水，夺取娄山关，重占遵义。','云南省委宣传部《中央红军“巧渡金沙江”巧在哪》',pos.taiping,'回师黔北'],
    ['三渡','再向西，会让对手怎样判断？','茅台河岸','1935 年 3 月 16—17 日','同一条河又向西渡了一次。如果对手推测红军将要北渡长江，会怎样调兵？','红军由茅台及附近地区三渡赤水，再入川南。敌军以为红军仍将北渡长江，向北调兵。','《中国共产党历史知识问答》· 四渡赤水',pos.maotai,'茅台西渡'],
    ['四渡','方向再变，主动权在谁手里？','赤水浮桥','1935 年 3 月 21—22 日','若对手把注意力转向北面，红军可以怎样利用时间差？','红军经二郎滩、太平渡等地再向东渡河，随后南渡乌江。行军方向不断调整，逐步摆脱围堵。','云南省委宣传部《中央红军“巧渡金沙江”巧在哪》',pos.erlang,'折返向南'],
  ];
  return {
    kind:'campaign',chapter:'第二幕　转折',title:'路线点评 · 对照史实',next:'观看四渡赤水',
    contextNodeId,terrain:base+'赤水战局地貌.jpg',story,rivers,
    stages:details.map(([title,headline,image,when,prompt,fact,evidence,focus,caption],i)=>({
      title,headline,image:base+image+'.png',when,prompt,fact,evidence,focus,caption,blockId:groups[i]?.blockId,
      prediction:predictions[i-3],
    })),
  };
}
