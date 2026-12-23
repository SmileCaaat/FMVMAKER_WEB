import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, MonitorUp, Pause, Play, X } from 'lucide-react';
import { boardMessage, inkRequest } from '../../../lib/flowApi';
import type { BoardState, BoardTask, Submission, TeacherCue } from '../../../types/flowBoard';
import { usePolling } from './usePolling';

interface DeskUpdate extends BoardState {
  board: BoardTask;
  entries: Submission[];
  cue?: TeacherCue;
}

function Prompt({cue,base,secret}:{cue:TeacherCue;base:string;secret:string}){
  const [pending,wait]=useState(false);
  const [warning,warn]=useState('');
  useEffect(()=>{
    if(!pending)return;
    const timer=window.setTimeout(()=>{
      wait(false);warn('尚未收到新画面，请检查大屏。');
    },4800);
    return ()=>clearTimeout(timer);
  },[pending]);
  async function send(index:number){
    if(pending)return;
    wait(true);warn('');
    try{ await inkRequest(base+'tap',secret,{index,id:cue.id}); }
    catch(error){wait(false);warn(boardMessage(error));}
  }
  const control=(a:TeacherCue['actions'][number],i:number)=><button
    key={i} disabled={pending} onClick={()=>void send(i)} aria-pressed={a.role==='tool'?a.active:undefined}
    className={'ink-cue-'+a.role}>
    {a.role==='back'&&<ArrowLeft size={17}/>}{a.label}{a.role==='next'&&<ArrowRight size={18}/>}
  </button>;
  return <article className="ink-cue">
    <div>原稿 {cue.pages}&emsp;/&emsp;{cue.label}</div>
    <h1>{cue.title}</h1>
    <p>{cue.guide}</p>
    <section>{cue.actions.map((a,i)=>a.role==='tool'&&control(a,i))}</section>
    <small role="status" className={warning?'ink-off':''}>{warning||(pending?'正在切换…':'讲课提示只显示在教师端')}</small>
    <nav>{cue.actions.map((a,i)=>a.role!=='tool'&&control(a,i))}</nav>
  </article>;
}

export default function SelectionDesk({ base, secret, exit }: { base: string; secret: string; exit: () => void }) {
  const [view, setView] = useState<DeskUpdate>();
  const [picks, choose] = useState<Submission[]>([]);
  const [message, setMessage] = useState('');
  const [search, filter] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading,read] = useState(false);
  const cue=view?.cue;
  const active=!!cue?.round && cue.round===view?.round;
  const speaker=!!cue&&(reading||!active);
  const cursor = useRef(-1);
  const lost = usePolling(!busy,
    () => inkRequest<DeskUpdate | {unchanged: true}>(base + 'desk?since=' + cursor.current+'&round='+(view?.round||''), secret),
    data => {
      if ('unchanged' in data) return;
      cursor.current = data.revision;
      if(data.round!==view?.round){choose([]);filter('');setMessage('');}
      setView(old => {
        const byNumber = new Map((old?.round===data.round?old?.entries:[])?.map(item => [item.number,item]));
        for (const item of data.entries) byNumber.set(item.number,item);
        return { ...data, entries: [...byNumber.values()].sort((a,b) => b.revision - a.revision) };
      });
    },speaker?320:1050);
  async function act(action: 'pause' | 'project', data: object) {
    setBusy(true);
    try {
      const result = await inkRequest<BoardState>(base + action, secret, {...data,round:view?.round});
      setView(old => old && { ...old, ...result });
      setMessage(action === 'pause' ? (result.accepting ? '已恢复提交' : '已暂停提交') :
        result.projected.length ? '已送上大屏' : '已撤下作品');
      if (action === 'project') choose([]);
    } catch (error) { setMessage(boardMessage(error)); }
    finally { setBusy(false); }
  }

  const pick = (entry: Submission) => {
    setMessage('');
    if (picks.some(p => p.revision === entry.revision)) choose(picks.filter(p => p.number !== entry.number));
    else {
      const others = picks.filter(p => p.number !== entry.number);
      if (others.length === 2) { setMessage('已选两份回答，点一次可取消选择。'); return; }
      choose([...others,entry]);
    }
  };
  const outdated = picks.some(p => view?.entries.find(i => i.number === p.number)?.revision !== p.revision);
  const entries = view?.entries.filter(item => {
    if (!search.trim()) return true;
    const labels = item.choice.route.map((i,j) => view.board.columns[j].items[i]?.replace('\n','')).join(' ');
    return (item.number + ' ' + item.choice.note + ' ' + labels).includes(search.trim());
  });
  return <>
    <header className="ink-header">
      <span>{speaker?'教师讲台':'教师选稿　'+(view?.count??0)+' 条'}</span>
      {active&&<button className="ink-switch-view" onClick={()=>read(!reading)}>{speaker?<MonitorUp size={16}/>:<BookOpen size={16}/>}
        {speaker?'选稿 '+view!.count:'讲课'}</button>}
      <button onClick={exit}>退出选稿</button>
    </header>
    {!view||lost ? <p className="ink-message" role="status">{lost || '正在连接…'}</p> :
      speaker?<Prompt cue={cue} key={cue.id} base={base} secret={secret}/>:<>
      {view.round&&<h2 className="ink-desk-title">{view.board.title}</h2>}
      <section className="ink-decisions">
        <div className="ink-actions">
          <button disabled={busy} onClick={() => act('pause', { accepting: !view.accepting })}>
            {view.accepting ? <Pause size={15}/> : <Play size={15}/>}{view.accepting ? '暂停提交' : '恢复提交'}
          </button>
          <button disabled={busy || !view.projected.length} onClick={() => act('project', { picks: [] })}>撤下大屏</button>
          <button className="ink-primary" disabled={busy || !picks.length || outdated} onClick={() =>
            act('project', { picks: picks.map(({number,revision}) => ({number,revision})) })}>
            <MonitorUp size={17}/>{picks.length === 2 ? '对照上屏' : '确认上屏'}
          </button>
        </div>
        <div className="ink-picked">
          {picks.length ? picks.map(p => <button key={p.number} onClick={() => pick(p)}>{p.number} 号 <X size={14}/></button>) :
            <small>选一份展示，选两份对照。</small>}
          <span>大屏&emsp;{view.projected.map(i => i.number + ' 号').join('、') || '未展示'}</span>
        </div>
        {(outdated || lost || message) && <p role="status" className={lost || outdated ? 'ink-off' : ''}>
          {lost || (outdated ? '学生已改稿，请重新选择新版本。' : message)}
        </p>}
      </section>
      <input className="ink-search" type="search" placeholder="查找编号、留言或选项" value={search} onChange={e => filter(e.target.value)}/>
      {!entries?.length && <div className="ink-empty">{view.count ? '没有找到匹配的作品' : '等待学生提交…'}</div>}
      <section className="ink-grid">
        {entries?.map(item => {
          const shown = view.projected.find(p => p.number === item.number);
          const selected = picks.some(p => p.revision === item.revision);
          return <button type="button" key={item.number} aria-label={'选取 ' + item.number + ' 号'}
            className="ink-sheet" aria-pressed={selected} onClick={() => pick(item)}>
            <span><b>{item.number} 号</b>
              {shown && (shown.revision === item.revision ? '正展示' : '已改稿，屏上为旧版')}
              <strong>{selected ? '已选中' : '选取'}</strong>
            </span>
            <div className="route-summary">{item.choice.route.map((n,c)=>
              <span key={c}>{view.board.columns[c].items[n].replace('\n',' ')}</span>)}</div>
            {item.choice.note && <p>{item.choice.note}</p>}
          </button>;
        })}
      </section>
    </>}
  </>;
}
