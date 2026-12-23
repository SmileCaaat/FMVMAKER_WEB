import { useRef, useState } from 'react';
import { Check, Copy, Download, NotebookPen } from 'lucide-react';
import './study-tools.css';

export function Inquiry({question}:{question:string}) {
  const [notice,done]=useState('');
  const el=useRef<HTMLTextAreaElement>(null);
  const copy=async()=>{
    try {
      if(!navigator.clipboard)throw new Error('insecure context');
      await navigator.clipboard.writeText(question);
      done('已复制');
    }catch{
      // Many classroom LAN addresses use HTTP. Keep a selectable fallback.
      const t=el.current;
      if(!t)return;
      t.focus();t.select();
      let ok=false;
      try{ok=document.execCommand('copy');}catch{/* manual copy */}
      done(ok?'已复制':'已选中，可长按复制');
    }
  };
  return <aside className="ink-inquiry">
    <div><strong>小组探究题</strong>
      <button onClick={()=>void copy()}>{notice==='已复制'?<Check size={15}/>:<Copy size={15}/>}{notice||'复制问题'}</button>
    </div>
    <textarea ref={el} readOnly rows={5} value={question} aria-label="可复制的探究题" onClick={e=>e.currentTarget.select()}/>
    <small>可以把问题带给 AI，再打开学校或政府原文核实。请写出一项发现和出处。</small>
  </aside>;
}

function renderCard(goal:string,next:string,note:string){
  // Render locally from the student's own choices. No file is uploaded.
  const el=document.createElement('canvas');el.width=960;el.height=1320;
  const c=el.getContext('2d')!;
  const sand='#fff5de',sea='#094649',mint='#096862',orange='#ac4d27';
  const font=(size:number,bold=false,serif=false)=>{
    c.font=(bold?'bold ':'')+size+'px '+(serif?'"Songti SC","Noto Serif SC","SimSun",serif':'"PingFang SC","Microsoft YaHei",sans-serif');
  };
  const write=(text:string,x:number,y:number,colour=sea)=>{c.fillStyle=colour;c.fillText(text,x,y)};
  const line=(x:number,y:number,u:number,v:number,colour:string,width=2)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=colour;c.lineWidth=width;c.stroke();
  };
  c.fillStyle=sand;c.fillRect(0,0,960,1320);
  const sky=c.createLinearGradient(0,0,860,430);
  sky.addColorStop(0,'#062d3c');sky.addColorStop(.62,'#0e575b');sky.addColorStop(1,'#428783');
  c.fillStyle=sky;c.fillRect(0,0,960,427);
  c.beginPath();c.arc(768,198,92,0,2*Math.PI);c.fillStyle='#ffcf86';c.fill();
  for(let i=0;i<9;i++){
    c.beginPath();c.moveTo(0,381+i*6);
    c.bezierCurveTo(280,350+i*7,600,432+i*5,960,360+i*8);
    c.lineTo(960,428);c.lineTo(0,428);c.fillStyle=i%2?'#0a4149':'#116569';c.fill();
  }
  for(const x of [584,851]){
    c.fillStyle='#145052';c.fillRect(x-7,207,14,187);
    for(let j=1;j<=8;j++){
      line(x,211+7*j,x-16*j,327,'#f8e5b3',2.1);line(x,211+7*j,x+16*j,327,'#f8e5b3',2.1);
    }
    line(x,195,x,334,sand,9);
  }
  line(0,330,960,330,sand,10);
  for(let x=29;x<960;x+=92)line(x,330,x+3,385,'#cfe5d7',6);
  font(29,true);write('粤港澳大湾区',72,98,'#9fe4cd');
  font(70,true,true);write('我的七天计划',68,204,sand);
  const date=new Date();
  const days=Array.from({length:7},(_,i)=>new Date(date.getFullYear(),date.getMonth(),date.getDate()+i));
  const stamp=(d:Date)=>d.getMonth()+1+' 月 '+d.getDate()+' 日';
  font(31);write(stamp(date)+'   至   '+stamp(days[6]),71,270,'#ffdb9e');
  font(28,true);write('我在探索',70,518,mint);write('准备先做',492,518,mint);
  font(55,true,true);write(goal,68,609);write(next,489,609);
  line(70,661,890,661,'#b9c9b9');
  font(29,true);write('给自己的一句话',70,738,orange);
  font(37);
  let row='',y=808;
  const words=note.trim()||'七天内，先完成一次“'+next+'”，再和同伴聊聊我发现了什么。';
  for(const character of words.replace(/\s+/g,' ')){
    if(c.measureText(row+character).width>810){write(row,70,y);row='';y+=57;}
    row+=character;
  }
  if(row)write(row,70,y);
  line(70,1035,890,1035,'#b9c9b9');
  days.forEach((day,i)=>{
    const x=121+i*119;
    c.beginPath();c.arc(x,1110,30,0,Math.PI*2);c.strokeStyle=mint;c.lineWidth=3;c.stroke();
    c.textAlign='center';font(28,true);
    write(day.getMonth()+1+'/'+day.getDate(),x,1200,mint);
  });
  c.textAlign='left';font(28);write('做到了，就在这一天画个勾。',70,1280);
  return el.toDataURL('image/png');
}

export function ActionCard({labels,note}:{labels:string[];note:string}){
  const [image,view]=useState('');
  return <div className="ink-card-link">
    <button onClick={()=>view(renderCard(labels[0],labels[1],note))}><NotebookPen size={18}/>生成我的行动卡</button>
    {image&&<section className="ink-card" role="dialog" aria-label="我的七天计划" aria-modal="true">
      <img src={image} alt="个人七天行动卡"/>
      <p>只在本机生成。也可长按图片保存。</p>
      <div>
        <button onClick={()=>view('')}>回到课堂</button>
        <a className="ink-primary" download="我的湾区行动卡.png" href={image}><Download size={17}/>保存图片</a>
      </div>
    </section>}
  </div>;
}
