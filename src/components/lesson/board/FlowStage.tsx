import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowRight, ChevronDown, CircleHelp, Monitor, QrCode, ScanLine, X } from 'lucide-react';
import type { FlowLesson, LessonAsset } from '../../../types/lesson';
import type { BoardTask } from '../../../types/flowBoard';
import type { BoardHost } from '../../../hooks/useBoardHost';
import LessonPicture from '../LessonPicture';
import FlowWorld from './FlowWorld';
import { useJourney } from '../voyage/context';
import { Tools } from '../voyage/VoyageShell';
import { useTeacherCue } from '../voyage/useTeacherCue';

export function Join({ links,teacher=false }: {links: string[];teacher?:boolean}) {
  const [index, setIndex] = useState(0);
  const [src, change] = useState('');
  const link = links[index]??links[0];
  const online=new URL(link).searchParams.has('audience');
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(link, { width: 640, margin: 3, errorCorrectionLevel: 'M',
      color: { dark: '#092f33', light: '#ffffff' } }).then(v => { if (active) change(v); });
    return () => { active = false; };
  }, [link]);
  const local = link.startsWith('http://127.');
  return <div className="flow-join">
    <a href={link} target="_blank" rel="noopener noreferrer" title={teacher?'教师配对':'打开学生页'}>
      {src && <img src={src} alt={teacher?'教师配对二维码':'学生互动二维码'}/>}
    </a>
    <b>{teacher?'仅教师配对':local ? '仅供本机试选' : online?'扫码加入课堂':'同一网络，扫码加入'}</b>
    {online?<div>已加入的同学无需再扫</div>:<div>
      <select aria-label="互动网络地址" value={index} onChange={e => setIndex(+e.target.value)}>
        {links.map((item, i) => <option key={item} value={i}>{new URL(item).host}</option>)}
      </select><ChevronDown/>
    </div>}
  </div>;
}

export function CloudSteps({host,task}:{host:BoardHost;task:BoardTask}){
  if(!host.online||!host.room||task.columns.length<2)return null;
  const {cloud}=host;
  return <section className="cloud-steps" aria-label="手机选项">
    <span>{!host.screen.accepting?'已暂停':cloud.ready?'手机选项':'同步中'}</span>
    {task.columns.map(({label},i)=><button key={i} aria-pressed={i===cloud.step}
      disabled={!host.screen.accepting} onClick={()=>cloud.choose(i)}
      title={'向手机发送「'+label+'」选项'} aria-label={'发送'+label+'选项'}>
        {task.round==='route'?['要素','入口','市场'][i]:label}<b>{cloud.counts[i]||0}</b>
    </button>)}
  </section>;
}

export function HostDialog({ host, close }: { host: BoardHost; close: () => void }) {
  const [code, type] = useState('');
  const [paired, mark] = useState(false);
  const [ending, confirm] = useState(false);
  const { busy, control, error } = host;
  const room=host.room??host.chatRoom;
  if (!room) return null;
  return <div className="bay-shade" onClick={e => { if (e.currentTarget === e.target) close(); }}>
    <div className="bay-dialog" role="dialog" aria-label="教师选稿">
      <button className="bay-close" onClick={close} aria-label="关闭"><X/></button>
      <h2>教师选稿</h2>
      {ending ? <>
        <p>结束后会清除本机选稿与统计，大屏回到教师演示。只想暂时停收，请用“暂停提交”。</p>
        <div className="bay-dialog-controls">
          <button onClick={() => confirm(false)}>取消</button>
          <button className="bay-action" disabled={busy} onClick={() => void control('end').then(close)}>结束并清除</button>
        </div>
      </> : <>
        {host.online?<div className="flow-teacher-pair"><Join links={room.links} teacher/>
          <p>仅教师手机需与授课电脑同网。点「教师配对」，在下方输入自己手机上的六位码。学生留在原课堂即可。</p></div>:
          <p>老师用自己的手机扫学生码，点页面下方“教师配对”。只输入自己手机上的六位码。</p>}
        <form className="bay-pair" onSubmit={async e => {
          e.preventDefault();
          if (code.length === 6 && await control('pair', {code})) { mark(true); type(''); }
        }}>
          <input type="text" aria-label="手机配对码" placeholder="六位配对码" inputMode="numeric" maxLength={6} value={code}
            onChange={e => type(e.target.value.replace(/\D/g, ''))}/>
          <button type="submit" className="bay-action" disabled={busy || code.length !== 6}>授权选稿</button>
        </form>
        <p role="status" className="bay-feedback">{error || (paired ? '配对成功，请在手机选稿。' : '重新配对会取消上一台教师手机的权限。')}</p>
        <hr/>
        <p>有扩展屏时，可将选稿窗口放在教师屏。镜像投屏时请用手机，避免公开未选作品。</p>
        <div className="bay-dialog-controls">
          <button onClick={() => window.open(room.links.at(-1) + '#' + room.desk, '_blank', 'noopener,noreferrer,width=940,height=780')}>
            <Monitor/>电脑选稿</button>
          <button onClick={() => confirm(true)}>{room.round?'结束整堂互动':'结束本轮'}</button>
          <button className="bay-action" onClick={close}>回到大屏</button>
        </div>
      </>}
    </div>
  </div>;
}

export default function FlowStage({task, host, onContinue, resolve, preview}: {
  task: FlowLesson; host?: BoardHost; onContinue: () => void; resolve: LessonAsset; preview?: boolean;
}) {
  const [modal, toggleModal] = useState(false);
  const journey=useJourney();
  // The deck edition already presented the strategic positioning on its own slide.
  const firstPhase=journey&&!task.voyage?.originals?-1:0;
  const [phase, setPhase] = useState(Math.max(firstPhase,journey?.memory.phase??firstPhase));
  const [join, showCode] = useState(false);
  const [hint, showHint] = useState(false);
  const enter=useRef<()=>void>(null);
  const room = host?.room;
  const { projected = [], accepting, count } = host?.screen || {};
  const shown = projected.length > 0;
  const workKey = projected.map(s => s.number + '-' + s.revision).join('+');
  const [previous, last] = useState(journey?.memory.projection??workKey);
  const restoring=!!(journey&&host?.session&&!room);
  if (!restoring&&workKey!==previous) {
    last(workKey); setPhase(0); showCode(false);
  }
  useEffect(()=>{
    if(!journey||restoring)return;
    journey.memory.projection=workKey;
    journey.memory.phase=phase;
  },[journey,phase,restoring,workKey]);
  function discuss(n:number) {
    showCode(false);
    if(journey){
      if(n<firstPhase){journey.prev();return;}
      if(n===4){journey.memory.phase=3;onContinue();return;}
      journey.memory.phase=n;
    }
    setPhase(n);
  }
  const offline = window.location.protocol === 'file:';
  const dismiss=()=>{toggleModal(false);showHint(false);showCode(false);};
  const nextLabels=['进入湾区','看湾区协作','看原话','回到湾区熔炉','如果全部统一？'];
  const tips=[
    '带着刚才的数字想一想。一个人带着一项技术走进湾区，会遇到谁？他离开时可能带走什么？',
    task.voyage?.guide,
    '先别解释。请学生举一个例子，刚才这件事从哪里开始变得困难？',
    '读出画面中强调的四个条件。请学生带着它们回到同一条线路，找一个具体的困难。',
    '让学生指出谁在等，等的是什么。试着把困难说成一件可以解决的事。'
  ];
  useTeacherCue(modal||hint||join?{layer:4,label:join?'学生码':'教师配对',next:['回到路线',dismiss]}:{
    back:()=>phase===-1?journey?.prev():discuss(phase-1),
    next:[nextLabels[phase+1]||'下一步',()=>phase===0?enter.current?.():discuss(phase+1)],
    guide:tips[phase+1],title:phase===-1?'什么是战略支点？':phase===1?'堵点？':phase===2?'回到原话':undefined,
    tools:phase===0&&room?[['学生码',()=>showCode(true)],
      ...(host.online?task.columns.map(({label},i):[string,()=>void,boolean]=>['发送'+label,()=>host.cloud.choose(i),host.cloud.step===i]):[])]
      :phase===3?[['回到路线',()=>discuss(0)]]:[]
  });
  useEffect(() => {
    if (preview||journey?.panel) return;
    function keyboard(e: KeyboardEvent) {
      if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('.flow-world .exchange')||
        e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"],.teacher-panel')) return;
      if(journey&&!modal&&!hint&&phase===0&&e.key.toLowerCase()==='q'){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat) document.querySelector<HTMLButtonElement>('.flow-foot .flow-invite')?.click();
        return;
      }
      if (task.discussion && !modal && !hint) {
        const next=['ArrowRight','PageDown'].includes(e.key);
        const back=['ArrowLeft','PageUp'].includes(e.key);
        if(journey && (next||back)){
          e.preventDefault();e.stopPropagation();
          if(e.repeat)return;
          if(join){showCode(false);return;}
          if(back && phase===-1){journey.prev();return;}
          if(next&&phase===0){
            enter.current?.();
            return;
          }
          discuss(phase+(next?1:-1));
          return;
        }
        if (next || (phase && (back || e.key==='Escape'))) {
          e.preventDefault();e.stopPropagation();
          if(!e.repeat) {
            if (e.key==='Escape') discuss(0);
            else if (next && phase===6) discuss(0);
            else discuss(phase+(next?1:-1));
          }
          return;
        }
      }
      if (e.key === 'Escape') {
        if (modal || hint) { e.preventDefault(); toggleModal(false); showHint(false); }
        else if (join) { e.preventDefault(); showCode(false); }
      }
      if (modal || hint) {
        if (['ArrowRight','ArrowLeft','PageUp','PageDown',' '].includes(e.key)) e.stopPropagation();
      }
    }
    window.addEventListener('keydown', keyboard, true);
    return () => window.removeEventListener('keydown',keyboard,true);
  });

  if(journey&&phase===-1)return <div className="lesson-stage bay-stage voy-scene voy-dark voy-position">
    <LessonPicture path={task.art} resolve={resolve} className="voy-backdrop"/>
    <article><div className="voy-caption">认识粤港澳大湾区</div>
      <h2>什么是战略支点？</h2>
      <p>新发展格局的<strong>战略支点</strong><br/>高质量发展的示范地<br/>中国式现代化的引领地</p>
      <div>一个人有一项技术，把它带进湾区会发生什么？</div>
    </article>
    <nav className="bay-foot">
      <button onClick={journey.prev}>上一页</button><Tools/><span className="bay-spacer"/>
      <button className="bay-action" onClick={()=>discuss(0)}>进入湾区<ArrowRight/></button>
    </nav>
  </div>;
  return <div className={'lesson-stage bay-stage flow-stage geo-dark flow-world'+(journey?' voy-with-nav':'')}>
    <FlowWorld task={task} resolve={resolve} enter={enter} projected={projected} phase={phase} move={discuss} blocked={!!journey?.panel||modal||hint||!!phase||!!(join&&room)}/>
    {phase===0&&!join&&host&&<CloudSteps host={host} task={task}/>}
    {join&&room&&<section className="join-class" aria-label="学生加入">
      <LessonPicture path={task.art} resolve={resolve}/>
      <div>
        <div className="bay-kicker">{task.chapter}</div>
        <h2>你的湾区路线</h2>
        <p>选一种要素，找到它在湾区的入口，<br/>再选择你希望到达的市场。</p>
        <strong>{accepting?'已收到':'已暂停'}&emsp;{count} 条路线</strong>
      </div>
      <Join links={host.studentLinks}/>
    </section>}
    {phase===0 &&
    <nav className="bay-foot flow-foot" aria-label="互动操作">
      {journey&&<><button onClick={()=>discuss(-1)}>{firstPhase===0?'上一页':'定位'}</button><Tools mini/></>}
      {room ? <>
        <button onClick={() => toggleModal(true)}><ScanLine/>教师选稿{shown ? ' · ' + count : ''}</button>
        {shown && <button onClick={() => void host.control('project', {picks: []})}>撤下作品</button>}
        <button disabled={host.busy} onClick={() => void host.control('pause', { accepting: !accepting })}>
          {accepting ? '暂停提交' : '恢复提交'}
        </button>
      </> :
        <button className="bay-action flow-invite" disabled={host?.busy}
          onClick={() => {
            if(journey&&host?.canChoose&&!host.session){journey.show('poll');return;}
            if (preview || offline || !host) { showHint(true); return; }
            showCode(true); void host.start(task);
          }}><QrCode/>{host?.busy ? '准备中…' : '邀请学生'}</button>}
      {room&&<button className="flow-invite" onClick={()=>showCode(!join)}><QrCode/>{join?'收起学生码':'学生码'}</button>}
      {task.discussion&&!join&&<button onClick={()=>discuss(1)}><CircleHelp/>追问堵点</button>}
      <span className="bay-spacer"/>
      {journey?<button className="bay-next voy-enter-basin" onClick={()=>join?showCode(false):enter.current?.()}>
        {join?'回到路线':'看湾区协作'}<ArrowRight/></button>:
        <button className="bay-next" onClick={onContinue}>{task.next}<ArrowRight/></button>}
    </nav>}
    {host?.error&&!modal&&<p role="alert" className="flow-error">{host.error}</p>}
    {modal && room && <HostDialog host={host} close={() => toggleModal(false)} />}
    {hint && <div className="bay-shade">
      <div className="bay-dialog" role="dialog" aria-label="邀请学生">
        <h2>手机互动</h2>
        <p>{preview ? '请进入课堂模式邀请学生。' : '请从解压目录双击“启动互动课堂.bat”。直接打开网页文件时，可在大屏上点选和演示。'}</p>
        <button className="bay-action" onClick={() => showHint(false)}>知道了</button>
      </div>
    </div>}
  </div>;
}
