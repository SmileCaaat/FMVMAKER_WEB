import { useEffect, useRef, useState } from 'react';
import { useTeacherCue } from './useTeacherCue';
import type { CueAction } from '../../../hooks/teacherLink';
import { ArrowRight, Check, ChevronLeft, ChevronRight, MapPin, RotateCcw, X } from 'lucide-react';
import { project as estuary } from '../bay/estuary';
import LessonPicture from '../LessonPicture';
import { pad, type StoryProps } from './context';
import land from './land.json';

const rad=Math.PI/180;
// Compact scanlines sampled at equal surface spacing from Natural Earth 1:110m land.
function sphere(canvas:HTMLCanvasElement,step:number){
  const c=canvas.getContext('2d');
  if(!c)return;
  const [lon0,lat0]=[[88,35],[110,18],[110,18],[-10,37],[-82,35],[110,22],[110,22]][step];
  const point=(lon:number,lat:number)=>{
    const x=(lon-lon0)*rad,y=lat*rad,b=lat0*rad;
    const v=Math.cos(y)*Math.cos(x);
    return [570+507*Math.cos(y)*Math.sin(x),540-507*(Math.cos(b)*Math.sin(y)-Math.sin(b)*v),Math.sin(b)*Math.sin(y)+Math.cos(b)*v];
  };
  c.clearRect(0,0,1140,1080);
  const g=c.createRadialGradient(363,195,55,550,503,557);
  g.addColorStop(0,'#1f635f');g.addColorStop(.75,'#0b4148');g.addColorStop(1,'#031e2b');
  c.beginPath();c.arc(570,540,507,0,Math.PI*2);c.fillStyle=g;c.fill();
  c.strokeStyle='#639b99';c.lineWidth=1.8;c.stroke();
  c.beginPath();
  for(let i=-180;i<=180;i+=15)for(let j=-90;j<=90;j++){
    const [x,y,z]=point(i,j);
    if(z<=0||j===-90)c.moveTo(x,y);else c.lineTo(x,y);
  }
  for(let j=-75;j<=75;j+=15)for(let i=-180;i<=180;i++){
    const [x,y,z]=point(i,j);
    if(z<=0||i===-180)c.moveTo(x,y);else c.lineTo(x,y);
  }
  c.strokeStyle='#68969440';c.stroke();
  c.fillStyle='#8dc5b1';
  for(const row of land){
    const sep=1.24/Math.cos(row[0]*rad);
    for(let i=1;i<row.length;i+=2){
      for(let k=row[i];k<=row[i+1];k++){
        const [x,y,z]=point(k*sep,row[0]);if(z<.05)continue;
        c.globalAlpha=.16+.65*z;
        const r=1+z*2.6;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
      }
    }
  }
  c.globalAlpha=1;
  return point;
}
const directions=[
  [[109,34],[87.6,43.8],[66,42]],
  [[106.55,29.56],[113.72,22.52],[103.85,1.3]],
  [[103.85,1.3],[113.72,22.52],[106.55,29.56]],
  [[-.12,51.5]], [[-74,40.7]], [[121.47,31.23],[114.06,22.54]], [[121.47,31.23],[114.16,22.32]]
];
const pins=[
  [[100,88],[0,-94],[-98,70]],
  [[-133,-65],[148,-44],[85,117]],
  [[85,117],[148,-44],[-133,-65]],
  [[65,-85]], [[68,-82]], [[98,-70],[-88,95]], [[98,-70],[-88,95]]
];
function World({step,labels}:{step:number;labels:string[]}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [coords,set]=useState<number[][]>([]);
  useEffect(()=>{
    const project=sphere(canvas.current!,step);
    if(project)set(directions[step].map(([x,y])=>project(x,y)));
  },[step]);
  return <figure className="voy-world">
    <canvas width="1140" height="1080" ref={canvas}/>
    <svg viewBox="0 0 1140 1080">
      {!!coords.length&&<path className="voy-international" pathLength={1} d={coords.map(([x,y],i)=>i?
        'Q '+((coords[i-1][0]+x)/2+(step===1?28:-28))+' '+((coords[i-1][1]+y)/2-37)+' '+x+' '+y:'M '+x+' '+y).join(' ')} />}
      {coords.map(([x,y],i)=>{
        const [dx,dy]=pins[step][i],sx=x+dx,sy=y+dy;
        const w=labels[i].length*35+34;
        return <g key={i}>
          <path d={'M'+x+' '+y+'L'+sx+' '+sy} stroke="#fff2c5" strokeWidth="2" fill="none"/>
          <circle cx={x} cy={y} r={i===1?15:10} fill="#ffc17c" stroke="#193b42" strokeWidth="5"/>
          <rect x={sx-w/2} width={w} y={sy-32} height="64" rx="4" fill={i===1?'#ffd393':'#062532'}/>
          <text x={sx} y={sy+12} fontSize="35" fontWeight="700" textAnchor="middle" fill={i===1?'#112c2f':'#fffbec'}>{labels[i]}</text>
        </g>;
      })}
    </svg>
  </figure>;
}
export function Globe({lesson,pick,step}:StoryProps){
  const row=lesson.items[step];
  return <section className="voy-page voy-globe">
    <article>
      <h2>{lesson.title}</h2>
      <p>{lesson.prompt}</p>
      <nav>{lesson.items.map((v,i)=><button key={i} onClick={()=>pick(i)} aria-pressed={i===step}>{v.label}</button>)}</nav>
      <div key={step}><h3>{row.heading}</h3><p>{row.detail}</p></div>
    </article>
    <World key={step} step={step} labels={row.aside!.split('|')}/>
  </section>;
}

const markets=[
  ['伦敦','伦敦','现货基准价','伦敦金银市场协会公布的伦敦金价，是伦敦交割黄金的重要参考价。拍卖以美元计价，交易日每天两次。','知道参考价格，能确定去哪里提金吗？'],
  ['纽约','纽约','黄金期货合约','纽约商品交易所（COMEX）的标准黄金期货合约为 100 金衡盎司，以美元报出每金衡盎司的价格。','期货价格和现货基准价，可以直接当作同一个数吗？'],
  ['沪深','上海|深圳','内地指定交割金库','上海期货交易所的黄金期货有指定交割金库。在上海、深圳等地都可以找到列入名单的金库。','这是上期所的安排。要在香港交割，应该再查哪一家交易所？'],
  ['沪港','上海|香港','国际板的人民币交易','上海黄金交易所国际板提供人民币计价交易。选择在香港交割的合约后，可以在香港指定仓库办理交割。','交割多了一个地点，能说明全球定价份额和结算货币也随之改变吗？']
];
export function GoldMarkets({back}:{back:()=>void}){
  const [i,choose]=useState(3);
  const [,cities,sub,copy,question]=markets[i];
  useTeacherCue({layer:-1,tools:markets.map(([name],j)=>[name,()=>choose(j),i===j])});
  return <section className="voy-page voy-globe voy-metals">
    <article>
      <h2>金价、合约和交割</h2>
      <p>同样说到黄金，四地各在讨论什么？</p>
      <nav>{markets.map(([v],j)=><button key={j} aria-pressed={j===i} onClick={()=>choose(j)}>{v}</button>)}</nav>
      <div key={i}><h3>{sub}</h3><p>{copy}</p><p className="voy-probe">{question}</p></div>
      <button className="voy-more" onClick={back}><RotateCcw/>回看交易过程</button>
    </article>
    <World key={i} step={i+3} labels={cities.split('|')}/>
  </section>;
}

const offsets=[[35,-78],[115,-47],[118,35],[-104,69],[-118,-23],[-102,36],[110,-48],[68,-68],[-65,-60],[-102,30],[0,-74]];
const zones=[[-45,-35],[-32,-52],[45,-28],[50,30]];
export function Region({lesson,resolve,pick,step}:StoryProps){
  const platform=lesson.mode==='platforms';
  const [mate,select]=useState(-1);
  const [pairing,enable]=useState(false);
  const [goal,setGoal]=useState(0);
  const [law,open]=useState(false);
  const [project,disclose]=useState<number|null>(null);
  const [attempt,trySite]=useState(-1);
  const [left,top,width,height]=platform?[343,377,564,488]:[-185,60,1310,889];
  const coords=lesson.items.map(m=>estuary(m.coords!));
  const links=lesson.items.map((m,i)=>lesson.items.findIndex((v,j)=>v.label===m.pair&&j!==i));
  const each=(i:number)=>{
    if(platform){trySite(i);pick(i);return;}
    if(pairing&&i!==step){select(i);enable(false);return;}
    enable(false);select(-1);pick(i);
  };
  const card=lesson.items[step],site=lesson.items[goal];
  const ok=attempt===goal;
  const selectGoal=(i:number)=>{setGoal((i+4)%4);trySite(-1);};
  const peer=lesson.items[mate];
  const plan=links[step]===mate?card.plan:links[mate]===step&&peer?.plan?
    [peer.plan[0],peer.plan[2],peer.plan[1],peer.plan[3]]:undefined;
  const correctChoice=platform?attempt:step;
  const tools:CueAction[]=lesson.items.map((q,i)=>[q.label,()=>each(i),i===correctChoice||i===mate]);
  if(platform)tools.push(['下一个项目',()=>selectGoal(goal+1)],['查看条例',()=>open(true)]);
  else if(peer)tools.push(['两城分工',()=>disclose(0)],['重新选城',()=>each(step)]);
  else tools.push(['推荐搭档',()=>{select(links[step]);enable(false);}],['自由配对',()=>enable(!pairing),pairing]);
  useTeacherCue(project!==null&&peer?{layer:1,title:card.label+' × '+peer.label,
    tools:[card,peer].map((q,i)=>[q.label,()=>disclose(project^(1<<i)),!!(project&(1<<i))]),next:['返回地图',()=>disclose(null)]}:
    law?{layer:1,next:['回到项目',()=>open(false)]}:{layer:-1,tools});
  return <section className={'voy-page voy-region'+(platform?' voy-sites':'')}>
    <article>
      <div className="voy-overline">{platform?'四大合作平台':'9 + 2　城市群'}</div>
      <h2>{lesson.title}</h2>
      {platform?<div className="voy-project">
        <nav><button onClick={()=>selectGoal(goal-1)} aria-label="上一个项目"><ChevronLeft/></button>
          <b>项目 {pad(goal+1)} / 04</b><button onClick={()=>selectGoal(goal+1)} aria-label="下一个项目"><ChevronRight/></button></nav>
        <h3>{site.aside}</h3>
        {attempt<0?<p>点选地图上的合作平台，看看哪一处的定位与需求更接近。</p>:
          <div key={attempt}><span>{ok?<><Check/>这个平台很合适</>:'比较一下平台的侧重点'}</span>
            <h4>{card.heading}</h4><p>{card.detail}</p></div>}
        <button className="voy-more" onClick={()=>open(true)}>港澳青年在广东就业创业 <ArrowRight/></button>
      </div>:<>
        <p>{lesson.prompt}</p>
        <div className="voy-city" key={step+'-'+mate}>
          <h3>{card.label}{peer&&' × '+peer.label}</h3>
          <strong>{card.heading}{peer&&' ＋ '+peer.heading}</strong>
          <p>{peer&&mate!==links[step]?'假如这两座城市一起做一个项目，各自能带来什么？合作中还缺哪一项条件？':card.detail}</p>
        </div>
        <div className="voy-link-actions"><button className="bay-action" onClick={()=>{enable(!pairing);select(-1);}}>
          <MapPin/>{pairing?'再点一座城':peer?'换个搭档':'自由配对'}</button>
          {peer?<button onClick={()=>each(step)}><RotateCcw/>重新选城</button>:
            <button onClick={()=>{select(links[step]);enable(false);}}>看看推荐搭档<ArrowRight/></button>}
        </div>
        {peer&&<button className="voy-more voy-view-plan" onClick={()=>disclose(0)}>
          {plan?plan[0]:'试着给两座城市分工'}<ArrowRight/></button>}
      </>}
    </article>
    <figure className="voy-regional-map" style={{aspectRatio:width+'/'+height}}>
      <div className="voy-water" style={{width:1080/width*100+'%',height:960/height*100+'%',left:-left/width*100+'%',top:-top/height*100+'%'}}>
        <LessonPicture path={platform?lesson.items[0].image!:lesson.art} resolve={resolve}/>
      </div>
      <svg viewBox={[left,top,width,height].join(' ')} aria-hidden="true">
        {mate>=0&&<path className="voy-partner-link" key={step+'-'+mate} pathLength={1} d={'M'+coords[step].join(' ')+'Q'+
          ((coords[mate][0]+coords[step][0])/2+68)+' '+((coords[mate][1]+coords[step][1])/2-69)+' '+coords[mate].join(' ')}/>}
        {coords.map(([x,y],i)=>{
          const [dx,dy]=(platform?zones:offsets)[i],active=correctChoice===i||mate===i;
          return <g key={i} stroke={active?'#ac4122':'#155558'} strokeWidth={platform?1.6:3}>
            <path d={'M'+x+' '+y+'l'+dx+' '+dy} fill="none"/><circle cx={x} cy={y} r={platform?5:11} fill={active?'#cd4a1f':'#126058'} stroke="white"/>
          </g>;
        })}
      </svg>
      {coords.map(([x,y],i)=>{
        const [dx,dy]=(platform?zones:offsets)[i];
        return <button key={i} onClick={()=>each(i)} aria-pressed={i===correctChoice||i===mate}
          style={{left:(x+dx-left)/width*100+'%',top:(y+dy-top)/height*100+'%'}}>{lesson.items[i].label}</button>;
      })}
      {!platform&&<div className="voy-lens">
        {peer?<><LessonPicture path={peer.image!} resolve={resolve}/><span>{peer.label}</span></>:
          <><LessonPicture path={card.image!} resolve={resolve}/><span>{card.label}</span></>}
      </div>}
      {platform&&<div className="voy-site-caption">广州南沙&emsp;深圳前海、河套&emsp;珠海横琴</div>}
    </figure>
    {project!==null&&peer&&<div className="bay-shade" onClick={e=>{if(e.currentTarget===e.target)disclose(null);}}>
      <article className="voy-alliance" role="dialog" aria-label="两城分工">
        <button aria-label="关闭分工" className="bay-close" onClick={()=>disclose(null)}><X/></button>
        <div className="voy-overline">{plan?'项目构想':'自由组队'}</div>
        <h2>{plan?.[0]||card.label+'和'+peer.label+'，能合作做什么？'}</h2>
        <div className="voy-duo">
          {[card,peer].map(({label,heading,image},i)=>{
            const visible=!!(project&(1<<i));
            return <button key={i} aria-pressed={visible} onClick={()=>disclose(project^(1<<i))}>
              <LessonPicture path={image!} resolve={resolve}/>
              <strong>{label}</strong>
              <span>{heading}</span>
              <p>{visible?(plan?.[i+1]||'用好“'+heading+'”的优势，'+(i?'你能接过伙伴的哪一项需求？':'你能给伙伴提供什么资源？')):'这座城市可以做什么？'}</p>
              <small>{visible?'收起分工':'看看分工'} <ArrowRight/></small>
            </button>;
          })}
        </div>
        <footer><p>{project===3?plan?.[3]||'两地一起做事，首先要协调什么规则？':'请先说说两地各能做什么，再分别点开两座城市。'}</p>
          <button className="bay-action" onClick={()=>disclose(null)}>返回地图</button></footer>
      </article>
    </div>}
    {law&&<div className="bay-shade" role="dialog"><article className="bay-dialog">
      <button className="bay-close" aria-label="关闭条例" onClick={()=>open(false)}><X/></button>
      <div className="voy-overline">2024 年 9 月 1 日起施行</div>
      <h3>港澳青年到内地九市就业创业</h3><p>《广东省促进港澳青年在粤港澳大湾区内地九市就业创业条例》为港澳青年提供支持。假如你准备跨城创业，最希望先问清哪一项服务？</p>
      <button className="bay-action" onClick={()=>open(false)}>回到项目</button>
    </article></div>}
  </section>;
}
