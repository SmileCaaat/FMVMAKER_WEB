import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { CheckCircle2, Radio, Send, Smartphone, MapPin, UsersRound, CircleDollarSign, Cpu, Boxes, Database, Check } from 'lucide-react';
import { boardMessage, inkRequest } from '../lib/flowApi';
import { blankChoice, completeChoice, type BoardTask, type Choice } from '../types/flowBoard';
import { usePolling } from '../components/lesson/board/usePolling';
import SelectionDesk from '../components/lesson/board/SelectionDesk';
import { ActionCard, Inquiry } from './StudyTools';
import './board.css';

const room = new URLSearchParams(window.location.search).get('board');
const base = '/' + room + '/';
const session = 'ink.' + room;
const teacherKey = session + '.desk';
const fragment = window.location.hash.slice(1);
if (fragment) history.replaceState(null, '', window.location.pathname + window.location.search);

type Receipt = { number: number; revision: number };
type Draft = { choice: Choice; sent?: Choice; receipt?: Receipt };

function readDraft(key:string, size:number): Draft {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (data?.choice?.route?.length === size) return data;
  } catch { /* private browsing */ }
  return { choice: blankChoice(size) };
}

function authorId() {
  try {
    const cached = localStorage.getItem(session + '.author');
    if (cached) return cached;
  } catch { /* local storage may be unavailable */ }
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(session + '.author', id); } catch { /* in-memory id */ }
  return id;
}

function PairPhone({ enter, back }: { enter: (key: string) => void; back: () => void }) {
  const [invite, setInvite] = useState<{code: string; key: string}>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let closed = false;
    setInvite(undefined);
    setError('');
    void inkRequest<{code:string;key:string}>(base + 'request', undefined, {})
      .then(value => { if (!closed) setInvite(value); })
      .catch(issue => { if (!closed) setError(boardMessage(issue)); });
    return () => { closed = true; };
  }, [attempt]);
  const lost = usePolling(!!invite, () => inkRequest<{ready:boolean}>(base + 'access', invite?.key),
    value => { if (value.ready && invite) enter(invite.key); }, 1000);
  return <section className="ink-pair">
    <Smartphone size={42}/>
    <h1>配对教师手机</h1>
    <p>在大屏上点“教师选稿”，输入本机显示的六位码。</p>
    <strong>{invite?.code ?? '······'}</strong>
    <p role="status">{error || lost || '配对码两分钟内有效，仅输入自己手机上的号码。'}</p>
    <div className="ink-actions">
      <button onClick={back}>返回点选</button>
      <button className="ink-primary" onClick={() => setAttempt(n => n + 1)}>换一个码</button>
    </div>
  </section>;
}

function Comments({phrases,active,lost}:{phrases:string[];active:boolean;lost:string}){
  const [author]=useState(authorId);
  const [draft,write]=useState('');
  const [sending,setSending]=useState(false);
  const [feedback,report]=useState('');
  async function send(text:string,fromInput=false){
    if(sending||!text.trim()||lost)return;
    setSending(true);report('');
    try{
      await inkRequest(base+'danmaku',undefined,{author,text});
      if(fromInput)write(previous=>previous===text?'':previous);
      report('弹幕已发送');
    }catch(err){report(boardMessage(err));}
    finally{setSending(false);}
  }
  return <section className={'ink-chat'+(active?' is-docked':'')} aria-label="课堂弹幕">
    <div className="ink-chat-label">
      <strong>弹幕直接上屏</strong><span role="status">{lost||feedback||'请勿填写个人信息'}</span>
    </div>
    <form onSubmit={event=>{event.preventDefault();void send(draft,true);}}>
      <input type="text" aria-label="弹幕内容" placeholder="说说你的想法" maxLength={64} value={draft} autoComplete="off"
        onChange={e=>{write(e.target.value);report('');}} enterKeyHint="send"/>
      <button type="submit" className="ink-primary" aria-label="发送弹幕" disabled={sending||!!lost||!draft.trim()}><Send size={17}/>发送</button>
    </form>
    {!active&&!!phrases.length&&<div className="ink-phrases">
      {phrases.map((text,i)=><button type="button" key={i} onClick={()=>void send(text)} disabled={sending||!!lost}>{text}</button>)}
    </div>}
  </section>;
}

function Student({ pair }: { pair: () => void }) {
  const [info, setInfo] = useState<{ board: BoardTask|null; accepting: boolean; danmaku?:string[];paused?:boolean;pairOnly?:boolean }>();
  const lost = usePolling(true, () => inkRequest<NonNullable<typeof info>>(base+'task'),setInfo,1800);
  if(!info)return <div role="status" className="ink-pair">{lost || '正在连接课堂…'}</div>;
  const {board,accepting,danmaku,paused}=info;
  if(info.pairOnly)return <section className="ink-pair">
    <Smartphone size={42}/><h1>教师手机</h1>
    <p>学生请继续使用开课时的互动页面。</p>
    <button className="ink-primary" type="button" onClick={pair}>教师配对</button>
  </section>;
  return <>
    {board?<Response key={board.round||'route'} board={board} accepting={accepting} lost={lost} pair={pair}/>:
      <section className="ink-lobby">
        <div className="ink-header"><span><MapPin size={17}/>粤港澳大湾区</span><span><Radio size={17}/>{lost?'重连中':'已加入课堂'}</span></div>
        <h1>课堂弹幕</h1>
        <p className="ink-sub">{paused&&<span>暂停提交</span>}{paused?'，弹幕仍可发送。':''}请保留此页，课堂题目会自动出现。</p>
      </section>}
    {danmaku&&<Comments phrases={danmaku} active={!!board} lost={lost}/>}
    {!board&&<footer>久久为功 · 推动粤港澳大湾区建设<button type="button" onClick={pair}>教师配对</button></footer>}
  </>;
}

function Response({pair,board,accepting,lost}:{pair:()=>void;board:BoardTask;accepting:boolean;lost:string}) {
  const key=board.round ? session+'.'+board.round : session;
  const size=board.columns.length;
  const custom=!!board.round && board.round!=='route';
  const [author] = useState(authorId);
  const [draft] = useState(()=>readDraft(key,size));
  useEffect(()=>{window.scrollTo(0,0)},[]);
  const [choice,update] = useState(draft.choice);
  const [receipt, setReceipt] = useState<Receipt | undefined>(draft.receipt);
  const [sent, setSent] = useState(draft.sent);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const changed = JSON.stringify(choice) !== JSON.stringify(sent);
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify({choice, sent, receipt})); } catch { /* no storage */ }
  }, [choice, sent, receipt,key]);
  async function submit() {
    if (sending || !changed || !accepting || !completeChoice(choice,size)) return;
    setSending(true);
    setError('');
    try {
      setReceipt(await inkRequest<Receipt>(base + 'submit', undefined, { ...choice, author, round:board.round }));
      setSent(choice);
    } catch (issue) { setError(boardMessage(issue)); }
    finally { setSending(false); }
  }
  const pick=(c:number,n:number)=>{
    update(prev=>({...prev,route:prev.route.map((v,i)=>c===i?n:v)})); setError('');
  };
  const selected=choice.route.filter(i=>i!==-1).length;
  const inquiry=board.inquiries?.[choice.route[0]];
  const icons=[UsersRound,CircleDollarSign,Cpu,Boxes,Database];
  return <>
    <div className="ink-header">
      <span><MapPin size={17}/>粤港澳大湾区</span>
      <span className={lost || !accepting ? 'ink-off' : ''}><Radio size={17}/>{lost ? '重连中' : accepting ? '可以提交' : '暂停提交'}</span>
    </div>
    <h1>{board.title.replaceAll('\n','')}</h1>
    <p className="ink-sub">{custom?'每组点选一项。下一题将自动出现，请保留此页。':'每组点选一项，生成自己的湾区路线。'}</p>
    {board.columns.map(({label,items},c)=><fieldset key={c} className={custom?'pick-col answer-col':'pick-col col-'+c} disabled={sending}>
      <legend><b>0{c+1}</b>{label}</legend>
      <div>{items.map((item,n)=>{
        const Icon=icons[n]||Boxes;
        const active=choice.route[c]===n;
        const [name,explain]=item.split('\n');
        return <button key={n} type="button" aria-label={item.replaceAll('\n','')} aria-pressed={active}
          onClick={()=>pick(c,n)}>
          {!custom&&!c&&<Icon size={21}/>}
          <span>{name}{explain&&(c===1?<small>{explain}</small>:explain)}</span>
          {active&&(custom||c!==0)&&<Check size={16} className="checked"/>}
        </button>;
      })}</div>
    </fieldset>)}
    {inquiry&&<Inquiry key={inquiry} question={inquiry}/>}
    <label className="ink-note">
      <span>{board.prompt}<small>选填</small></span>
      <textarea rows={2} maxLength={64} placeholder={inquiry?'一项发现和出处':board.round==='interview'?'哪一天，你准备做什么？':'写一句理由或疑问，别写姓名和学号'} value={choice.note}
        onChange={e => { update({...choice,note:e.target.value}); setError(''); }}/>
    </label>
    <div role="status" className="ink-message">
      {receipt&&<b>{String(receipt.number).padStart(2,'0')} 号</b>}
      {lost||error||(!changed?'老师已收到，可修改后重新提交。':!accepting?'老师已暂停提交。':selected===size?
        choice.route.map((i,j)=>board.columns[j].items[i].split('\n')[0]).join(' → '):'已选择 '+selected+' / '+size)}
    </div>
    <button type="button" className="ink-primary ink-submit" onClick={submit}
      disabled={sending || !accepting || !changed || !completeChoice(choice,size)}>
      {changed ? <Send size={18}/> : <CheckCircle2 size={19}/>}
      {sending ? '提交中…' : !changed ? '已提交给老师' : receipt ? '更新我的作品' : '提交给老师'}
    </button>
    {board.round==='interview'&&selected===size&&size===2&&<ActionCard note={choice.note}
      labels={choice.route.map((v,i)=>board.columns[i].items[v])}/>}
    <footer>{custom?'仅展示统计和老师选中的回答。':'老师选中后才会上屏。'}<button type="button" onClick={pair}>教师配对</button></footer>
  </>;
}

export function BoardApp() {
  const [key, setKey] = useState(() => {
    try { return fragment || sessionStorage.getItem(teacherKey) || ''; } catch { return fragment; }
  });
  const [pairing, setPairing] = useState(false);
  const changeKey = (value: string) => {
    try { sessionStorage.setItem(teacherKey, value); } catch { /* private browsing */ }
    setKey(value);
    setPairing(false);
  };
  return <main className={key ? 'ink-room ink-desk' : 'ink-room'}>
    {key ? <SelectionDesk base={base} secret={key} exit={() => changeKey('')} /> :
      pairing ? <PairPhone enter={changeKey} back={() => setPairing(false)}/> :
        <Student pair={() => setPairing(true)}/>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<BoardApp/>);
