import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, ChartNoAxesColumn, Check, Clapperboard, Download, Expand, List, MonitorUp, Pause, Play, QrCode, ScanLine, Volume2, VolumeX, X } from 'lucide-react';
import { getLesson, voyageSections, type Lesson, type LessonAsset } from '../../../types/lesson';
import type { FmvProject } from '../../../types/project';
import type { BoardHost, ClassMemory } from '../../../hooks/useBoardHost';
import { Join, HostDialog } from '../board/FlowStage';
import { VoyageContext, useVoyage, pad, type Overlay, type Place } from './context';
import { useTeacherCue } from './useTeacherCue';
import type { CueAction } from '../../../hooks/teacherLink';
import './controls.css';

interface Props {
  lesson: Lesson; course?: FmvProject; preview?:boolean; boardHost?: BoardHost;
  jump?: (id:string)=>void; onContinue:()=>void; resolve:LessonAsset; children:ReactNode;
}
function placesIn(course?:FmvProject) {
  const places:Place[]=[];
  for(const n of course?.nodes??[]) {
    const page=getLesson(n);
    if(page?.voyage)places.push({id:n.id,page,name:String(('title' in n.data&&n.data.title)||page.title).replace(/^[\d–-]+\s*/,'')});
  }
  return places;
}

function saveSummary(memory:ClassMemory) {
  const records=Object.values(memory.results??{});
  const text=records.map(({title,count,columns,counts})=>title+'（共 '+count+' 份）\n'+columns.map((col,i)=>
    col.label+'\n'+col.items.map((label,j)=>'  '+label.replaceAll('\n',' ')+'　'+counts[i][j]+' 份').join('\n')).join('\n')).join('\n\n');
  const a=document.createElement('a');
  a.download='湾区课堂汇总.txt';
  a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
  a.click();window.setTimeout(()=>URL.revokeObjectURL(a.href),500);
}

function Menu() {
  const {places,at,jump,memory,show,host}=useVoyage();
  const [ending,confirm]=useState(false);
  const [message,feedback]=useState('');
  async function download(){
    if(host&&!await host.summary()){feedback('刷新失败，请检查课堂连接后重试。');return;}
    feedback('已导出各题人数和选项分布，未包含留言。');saveSummary(memory);
  }
  const headlines=voyageSections;
  if(ending&&host?.session)return <article className="voy-guide">
    <div className="voy-caption">课堂收尾</div><h2>结束本次手机互动？</h2>
    <p>结束后，学生码失效，课堂中的回答、选稿和统计都会清除。需要留存人数和选项分布，可以先导出汇总。</p>
    <footer>
      <button onClick={()=>confirm(false)}>继续上课</button>
      <button onClick={()=>void download()}><Download/>导出汇总</button>
      <button className="bay-action" disabled={host.busy} onClick={async()=>{
        if(await host.control('end'))jump(places[0].id);
      }}>结束并清除</button>
    </footer>
    {!!(message||host.error)&&<small role="status">{host.error||message}</small>}
  </article>;
  return <div className="voy-menu">
    <div className="voy-caption">粤港澳大湾区</div>
    <h2>课堂目录</h2>
    {Array.from({length:Math.ceil(places.length/5)},(_,i)=><div className="voy-row" key={i}>
      <h3>{headlines[i] || '更多活动'}</h3>
      {places.slice(i*5,i*5+5).map((p,k)=><button key={p.id} aria-current={i*5+k===at?'step':undefined}
        onClick={()=>jump(p.id)}><small>{p.page.voyage!.pages}</small>{p.name}</button>)}
    </div>)}
    <footer><span role="status">{message||'方向键翻页　 M 目录　 H 提示　 Esc 返回'}</span>
      <button onClick={()=>show('guide')}><BookOpen/>讲课提示</button>
      <button onClick={()=>void download()} disabled={!host?.session&&!Object.keys(memory.results||{}).length}><Download/>导出汇总</button>
      {host?.session&&<button onClick={()=>confirm(true)}>结束互动</button>}</footer>
  </div>;
}

function Guide() {
  const {page,at,places,show,jump}=useVoyage();
  return <article className="voy-guide">
    <div className="voy-caption">{page.voyage!.pages}&emsp;教师提示</div>
    <h2>{places[at]?.name || page.title}</h2>
    <p>{page.voyage!.guide}</p>
    <footer><button onClick={()=>show('menu')}><List/>课堂目录</button>
      <button onClick={()=>show()}>返回讲解</button>
      {places[at+1]&&<button className="bay-action" onClick={()=>jump(places[at+1].id)}>跳到{places[at+1].name}<ArrowRight/></button>}
    </footer>
  </article>;
}

const stamp=(time:number)=>Math.floor(time/60)+':'+pad(Math.floor(time%60));
function Cinema({resolve}:{resolve:LessonAsset}) {
  const {page,show}=useVoyage();
  const film=page.voyage!.film!;
  const ref=useRef<HTMLVideoElement>(null);
  const [paused,pause]=useState(true);
  const [time,tick]=useState(0);
  const [muted,mute]=useState(false);
  const [error,fail]=useState(false);
  const [hover,touch]=useState(true);
  const timer=useRef(0);
  const wake=()=>{touch(true);clearTimeout(timer.current);timer.current=window.setTimeout(()=>touch(false),1700);};
  const toggle=()=>{const v=ref.current;if(!v)return;if(v.paused)void v.play().catch(()=>pause(true));else v.pause();};
  const chapter=(k:number)=>{if(ref.current){ref.current.currentTime=k*6+1.25;ref.current.pause();wake();}};
  const segment=Math.min(Math.floor(time/6),film.cues.length-1);
  useTeacherCue({layer:6,title:'《'+film.title+'》',label:'课堂短片',next:['回到课堂',()=>show()],
    tools:error?[]:[[paused?'继续播放':'暂停影片',()=>{toggle();wake();}],
      ...film.cues.map((label,k):CueAction=>[label,()=>chapter(k),k===segment])]});
  useEffect(()=>{
    const v=ref.current!;
    let alive=true;
    wake();
    void Promise.resolve(resolve(film.path)).then(src=>{
      if(!alive)return;
      if(!src){fail(true);return;}
      v.src=src;v.volume=.68;void v.play().catch(()=>pause(true));
    }).catch(()=>{if(alive)fail(true);});
    const keyboard=(e:KeyboardEvent)=>{
      if(e.key===' '||e.key==='k'){e.preventDefault();e.stopImmediatePropagation();toggle();wake();}
      if(['ArrowRight','ArrowLeft','PageDown','PageUp'].includes(e.key)){
        e.preventDefault();e.stopImmediatePropagation();wake();
        v.currentTime=Math.min(film.seconds,Math.max(0,v.currentTime+(['ArrowRight','PageDown'].includes(e.key)?6:-6)));
      }
    };
    window.addEventListener('keydown',keyboard,true);
    return ()=>{alive=false;clearTimeout(timer.current);window.removeEventListener('keydown',keyboard,true);v.pause();v.removeAttribute('src');v.load();};
  },[film,resolve]);
  return <section className="voy-cinema" data-visible={paused||hover} onPointerMove={wake}>
    <video ref={ref} playsInline onClick={toggle} aria-label={film.title} onError={()=>fail(true)}
      onPlay={()=>pause(false)} onPause={()=>pause(true)} onTimeUpdate={e=>tick(e.currentTarget.currentTime)}/>
    {error?<p>无法打开影片，请检查视频文件。可关闭影片继续课堂。</p>:<>
      {paused&&<button className="voy-play" aria-label="播放影片" onClick={toggle}><Play fill="currentColor"/></button>}
      <div className="voy-flags">{film.cues.map((label,k)=><button key={k}
        aria-pressed={k===segment}
        onClick={()=>chapter(k)}>{label}</button>)}</div>
      <footer>
        <button onClick={toggle} aria-label={paused?'继续播放':'暂停影片'}>{paused?<Play/>:<Pause/>}</button>
        <span>{stamp(time)}</span>
        <input type="range" min={0} max={film.seconds} step={.1} value={time} aria-label="播放进度"
          onChange={e=>{if(ref.current)ref.current.currentTime=+e.target.value;tick(+e.target.value);}}/>
        <span>{stamp(film.seconds)}</span>
        <button aria-label="影片声音" onClick={()=>{if(ref.current)ref.current.muted=!muted;mute(!muted);}}>{muted?<VolumeX/>:<Volume2/>}</button>
        <button onClick={()=>show()}>回到课堂</button>
      </footer>
    </>}
  </section>;
}

function Poll() {
  const {page,host,show,preview}=useVoyage();
  const task=page.voyage!.activity!;
  const [tab,select]=useState(0);
  const [column,pick]=useState(0);
  const screen=host?.screen;
  const shown=screen?.projected||[];
  const key=shown.map(n=>n.number+'-'+n.revision).join('|');
  const [last,remember]=useState('');
  if(last!==key){remember(key);if(key)select(2);else if(tab===2)select(1);}
  const total=screen?.count||0;
  const available=!!host&&!preview&&window.location.protocol!=='file:';
  const tools:CueAction[]=[['学生码',()=>select(0),tab===0],['班级分布',()=>select(1),tab===1]];
  if(shown.length)tools.push(['入选回答',()=>select(2),tab===2]);
  if(tab===1&&task.columns.length>1)task.columns.forEach((q,j)=>tools.push([q.label,()=>pick(j),column===j]));
  useTeacherCue({layer:6,label:'班级互动',title:task.title,tools:host?.room?tools:[],next:['回到课堂',()=>show()]});
  return <section className="voy-poll">
    <header><div className="voy-caption">全班互动</div><h2>{task.title}</h2></header>
    {!host?.room?<div className="voy-wait">
      <p>{host?.error||(available?'学生扫码一次，后续题目会自动切换。':'从“启动互动课堂.bat”或本地课堂模式开课，即可接收手机回答。')}</p>
      {available&&<button disabled={host.busy} className="bay-action" onClick={()=>void host.start(task)}><QrCode/>{host.busy?'正在连接…':'开启手机互动'}</button>}
      <button onClick={()=>show()}>返回大屏讨论</button>
    </div>:<>
      <nav>{[<QrCode/>,<ChartNoAxesColumn/>,<MonitorUp/>].map((icon,i)=><button key={i} aria-pressed={tab===i}
        disabled={i===2&&!shown.length} onClick={()=>select(i)}>{icon}{['学生码','班级分布','入选回答'][i]}</button>)}
        <b>{screen?.accepting?'已收到':'已暂停'}&emsp;{total} 份</b>
      </nav>
      {tab===0?<div className="voy-scan">
        <Join links={host.room.links}/>
        <div><h3>用手机点选你的答案</h3>
        <p>已加入课堂的同学，回到刚才的页面即可。<br/>可在提交后改选，统计以最后一次提交为准。</p>
        <small>无需登录。请勿填写姓名、学号或联系方式。</small></div>
      </div>:tab===1?<div className="voy-results">
        {task.columns.length>1&&<div>{task.columns.map((c,i)=><button key={i} aria-pressed={i===column} onClick={()=>pick(i)}>{c.label}</button>)}</div>}
        {task.columns[column].items.map((v,j)=>{
          const count=screen?.counts?.[column]?.[j]??0;
          const share=total?count/total:0;
          return <div className="voy-bar" key={j}><span>{v}</span><i><em style={{width:share*100+'%'}}/></i>
            <b>{count} 份</b><span>{total?Math.round(share*100)+'%':'—'}</span></div>;
        })}
      </div>:<div className="voy-responses">{shown.map(entry=><article key={entry.number}>
        <b>{pad(entry.number)} 号</b>
        <h3>{entry.choice.route.map((n,i)=>task.columns[i].items[n]).join('　')}</h3>
        <p>{entry.choice.note}</p>
      </article>)}</div>}
      <footer><button onClick={()=>show('desk')}><ScanLine/>教师选稿</button>
        <button disabled={host.busy} onClick={()=>void host.control('pause',{accepting:!screen?.accepting})}>{screen?.accepting?'暂停提交':'恢复提交'}</button>
        {!!shown.length&&<button onClick={()=>void host.control('project',{picks:[]})}>撤下作品</button>}
        <span role="status">{host.error}</span>
        <button className="bay-action" onClick={()=>show()}>回到课堂<ArrowRight/></button></footer>
    </>}
  </section>;
}

function OverlayCue(){
  const {show,panel}=useVoyage();
  useTeacherCue(panel?{layer:5,label:panel==='menu'?'课堂目录':panel==='guide'?'讲课提示':'教师配对',
    next:[panel==='desk'?'回到互动':'回到课堂',()=>show(panel==='desk'?'poll':undefined)]}:undefined);
  return null;
}

export function VoyageShell({lesson,course,preview,boardHost:host,jump:go,onContinue,resolve,children}:Props){
  const [panel,display]=useState<Overlay>();
  const [scratch]=useState<ClassMemory>(()=>({visits:{}}));
  const memory=host?.memory??scratch;
  const places=useMemo(()=>placesIn(course),[course]);
  // More than one activity can use a single source slide, notably both closing activities on p. 33.
  const at=places.findIndex(p=>p.page===lesson||(
    p.page.voyage?.pages===lesson.voyage?.pages&&p.page.kind===lesson.kind&&
    (lesson.kind!=='bayVoyage'||p.page.kind==='bayVoyage'&&p.page.mode===lesson.mode)
  ));
  const route=places.find(p=>p.page.kind==='flowBoard')?.page;
  const projected=host?.screen.projected.map(n=>n.number+'-'+n.revision).join(',');
  const active=lesson.voyage?.activity?.round;
  useEffect(()=>{
    if(!active||!host?.room)return;
    const seen=memory.approved??={};
    if(projected&&projected!==seen[active])display(old=>old||'poll');
    seen[active]=projected||'';
  },[active,host?.room,projected,memory]);
  const show=(name?:Overlay)=>{
    if(name==='poll'&&host&&!host.busy&&!host.room&&!preview&&window.location.protocol!=='file:'&&lesson.voyage?.activity)void host.start(lesson.voyage.activity);
    display(name);
  };
  useEffect(()=>{
    if(!active||active!==memory.nextPoll)return;
    memory.nextPoll=undefined;show('poll');
  });
  const jump=(id?:string)=>{display(undefined);if(id&&go)go(id);else if(preview)onContinue();};
  const next=()=>{
    if(at===places.length-1&&at>=0){
      memory.visits={};memory.phase=-1;memory.decision=undefined;memory.obstacle=undefined;
      jump(places[0].id);
    }else onContinue();
  };
  const prev=()=>{if(at>0)jump(places[at-1].id);else if(preview)onContinue();};
  useEffect(()=>{
    if(preview)return;
    function handle(e:KeyboardEvent){
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.key!=='Escape'&&e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"],.teacher-panel'))return;
      const k=e.key.toLowerCase();
      if(panel==='cinema'&&[' ','k','arrowright','arrowleft','pagedown','pageup'].includes(k))return;
      if(panel&&['arrowright','arrowleft','pageup','pagedown',' '].includes(k)){e.preventDefault();e.stopImmediatePropagation();return;}
      if(document.querySelector('.lesson-stage .bay-shade')&&!panel)return;
      if(k==='escape'&&panel){e.preventDefault();e.stopImmediatePropagation();display(panel==='desk'?'poll':undefined);return;}
      const panelByKey:Record<string,Overlay>={m:'menu',h:'guide'};
      if(lesson.voyage?.activity)panelByKey.q='poll';
      if(lesson.voyage?.film)panelByKey.v='cinema';
      const name=panelByKey[k];
      if(name&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();show(panel===name?undefined:name);}
    }
    window.addEventListener('keydown',handle,true);
    return()=>window.removeEventListener('keydown',handle,true);
  });
  return <VoyageContext.Provider value={{places,at,page:lesson,route:route?.kind==='flowBoard'?route:undefined,
    show,panel,jump,host,memory,prev,next,preview}}>
    {children}
    {panel&&<OverlayCue/>}
    {panel&&<div className={'lesson-stage bay-stage voy-overlay panel-'+panel} role="dialog" aria-modal="true"
      aria-label={({menu:'课堂目录',guide:'讲课提示',poll:'班级互动',desk:'选稿',cinema:'视频剧场'})[panel]}>
      {panel==='menu'&&<Menu/>}
      {panel==='guide'&&<Guide/>}
      {panel==='cinema'&&lesson.voyage?.film&&<Cinema resolve={resolve}/>}
      {panel==='poll'&&lesson.voyage?.activity&&<Poll/>}
      {panel==='desk'&&host&&<HostDialog host={host} close={()=>display('poll')}/>}
      {panel!=='desk'&&<button className="voy-x" onClick={()=>display(undefined)} aria-label="关闭浮层"><X/></button>}
    </div>}
  </VoyageContext.Provider>;
}

export function Tools({mini=false}:{mini?:boolean}){
  const {page,show,host,preview}=useVoyage();
  const film=page.voyage?.film;
  return <>
    {!preview&&<button onClick={()=>show('menu')} aria-label="课堂目录"><List/>{!mini&&'目录'}</button>}
    <button onClick={()=>show('guide')} aria-label="讲课提示"><BookOpen/>{!mini&&'提示'}</button>
    {film&&<button onClick={()=>show('cinema')}><Clapperboard/>{film.seconds} 秒短片</button>}
    {page.voyage?.activity&&<button className="voy-q" onClick={()=>show('poll')}><QrCode/>{host?.room?'班级互动 '+host.screen.count:'手机互动'}</button>}
  </>;
}

export function Fullscreen(){
  const [full,toggle]=useState(!!document.fullscreenElement);
  useEffect(()=>{const sync=()=>toggle(!!document.fullscreenElement);document.addEventListener('fullscreenchange',sync);
    return()=>document.removeEventListener('fullscreenchange',sync);},[]);
  if(!document.fullscreenEnabled)return null;
  return <button onClick={()=>{void (full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});}}>{full?<Check/>:<Expand/>}{full?'退出全屏':'全屏'}</button>;
}
