import { useEffect, useMemo, useRef, useState } from 'react';
import { boardMessage, inkRequest } from '../lib/flowApi';
import { inquiryFor, type BoardState, type BoardTask, type RoomKeys } from '../types/flowBoard';
import type { Lesson } from '../types/lesson';
import { usePolling } from '../components/lesson/board/usePolling';
import { TeacherLink } from './teacherLink';
import type { useLiveSessionHost } from './useLiveSessionHost';
import { useCloudBoard } from './useCloudBoard';
import type { CloudLink } from '../lib/cloudBoard';

const empty: BoardState = { revision: -1, count: 0, accepting: true, projected: [] };
type Tally = {title:string;count:number;columns:BoardTask['columns'];counts:number[][]};

export interface ClassMemory {
  route?: number[]; obstacle?: number; selected?: number; phase?: number; decision?: number;
  projection?: string; pick?: number; teacher?: number[]; custom?: number[]; sample?: boolean;
  approved?:Record<string,string>; visits: Record<string, number>; nextPoll?:string;
  results?: Record<string,Tally>;
}

export function useBoardHost(nodeId?: string,lesson?:Lesson,phrases?:string[],live?:ReturnType<typeof useLiveSessionHost>) {
  const task=useMemo<BoardTask|undefined>(()=>{
    if(lesson?.kind==='flowBoard')return lesson;
    const activity=lesson?.voyage?.activity;
    return lesson?.kind==='bayVoyage'&&lesson.mode==='workshop'&&activity
      ? {...activity,inquiries:lesson.items.map(inquiryFor)}:activity;
  },[lesson]);
  const activeId = task ? nodeId : undefined;
  const [memory]=useState<ClassMemory>(()=>({visits:{}}));
  const [room, setRoom] = useState<(RoomKeys & { nodeId: string; round?:string; cloud?:CloudLink })>();
  const [screen, setScreen] = useState<BoardState>(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const ended = useRef<string | undefined>(undefined);
  const multi=!!room?.round;
  const speaker=useMemo(()=>room?.round ? new TeacherLink(room) : undefined,[room]);
  const onBoard = !!room && (multi ? !!task?.round && task.round === screen.round : activeId === room.nodeId);
  const cloud=useCloudBoard(room,task,onBoard,screen,live?.allVotes,setScreen);
  const target=useRef(task);
  target.current=task;
  const queue=useRef(Promise.resolve());
  const previous=useRef('');
  const actual=useRef<BoardTask|undefined>(undefined);
  const inFlight=useRef(false);
  const [version,retry]=useState(0);
  const [syncing,setSyncing]=useState(false);
  const path = '/' + room?.id + '/';

  const lost = usePolling(onBoard && !busy, () =>
    inkRequest<BoardState | {unchanged: true}>(path + 'screen?since=' + screen.revision, room?.owner),
    value => {
      if (!('unchanged' in value)) setScreen(old => old.revision < value.revision ? value : old);
    }, 750);

  useEffect(() => {
    alive.current = true;
    const end = () => {
      if (room && ended.current!==room.id) {
        ended.current=room.id;
        void inkRequest('/' + room.id + '/end', room.owner, {}).catch(() => {});
      }
    };
    window.addEventListener('pagehide', end);
    return () => {
      alive.current = false;
      window.removeEventListener('pagehide', end);
      end();
    };
  }, [room]);

  // Keep the moderation queue and the last approved projection on a return visit.
  useEffect(() => {
    if (room && !multi && !onBoard) {
      void inkRequest<BoardState>('/' + room.id + '/pause', room.owner, { accepting: false })
        .then(value => setScreen(old => old.revision < value.revision ? value : old))
        .catch(issue => setError(boardMessage(issue)));
    }
  }, [onBoard, room, multi]);

  // Keep one LAN classroom open. Switching questions is serialized, so a late
  // network response cannot put the previous question on a student's phone.
  const desired=task?.round;
  useEffect(()=>{
    if(!room?.round) return;
    const key=room.id+'-'+(desired||'idle');
    if(key===previous.current&&!inFlight.current)return;
    let live=true;
    const timer=window.setTimeout(()=>{
      setSyncing(true);
      const next=target.current;
      queue.current=queue.current.then(async()=>{
        if(!live)return;
        inFlight.current=true;
        try {
          const last=actual.current;
          const data=next?.round ? {round:next.round,title:next.title,prompt:next.prompt,columns:next.columns,inquiries:next.inquiries} :
            {accepting:false,round:last?.round??room.round,waiting:true};
          const {previous:summary,...state}=await inkRequest<BoardState & {previous?:Tally & {round:string}}>(
            path+(next?.round?'switch':'pause'),room.owner,data);
          if(next?.round)actual.current=next;
          previous.current=key;
          if(summary) (memory.results??={})[summary.round]=summary;
          else if(last?.round&&state.counts)(memory.results??={})[last.round]={
            title:last.title,count:state.count,columns:last.columns,counts:state.counts};
          if(live){setScreen(state);setError('');}
        }catch(e){ if(live)setError(boardMessage(e)); }
        finally{inFlight.current=false;if(live)setSyncing(false);}
      });
    },desired?25:180);
    return ()=>{live=false;clearTimeout(timer);setSyncing(false);};
  },[desired,room,path,version,memory]);

  const start = async (selected: BoardTask|undefined=task,local=false) => {
    if (busy || !nodeId || (!selected && !phrases)) return;
    setBusy(true);
    setError('');
    try {
      if(room?.round){previous.current='';retry(n=>n+1);return;}
      const round=selected ? selected.round : '__lobby';
      const online=!!(round&&live&&!local);
      const keys = await inkRequest<RoomKeys>('', undefined, {
        ...(selected ? {title:selected.title,prompt:selected.prompt,columns:selected.columns,round,inquiries:target.current?.inquiries}
          : {lobby:true}),danmaku:round&&!online?phrases:undefined,cloud:online,
      });
      const link=online&&live?(live.roomId&&live.joinUrl?{
        id:live.roomId,started:live.sessionStart,joinUrl:live.joinUrl,
      }:await live.startSession()):undefined;
      if (!alive.current || (online&&!link)) {
        await inkRequest('/' + keys.id + '/end', keys.owner, {});
        return;
      }
      previous.current=keys.id+'-'+(selected?.round||'idle');
      actual.current=selected;
      setScreen({...empty,round,accepting:!!selected});
      setRoom({ ...keys, nodeId,round,cloud:link });
    } catch (issue) { setError(boardMessage(issue)); }
    finally { setBusy(false); }
  };

  const control = async (action: 'end' | 'pause' | 'project' | 'pair', data: object = {}) => {
    if (!room || busy) return false;
    setBusy(true);
    setError('');
    try {
      const result = await inkRequest<BoardState>(path + action, room.owner, {...data,round:screen.round});
      if (action === 'end') {
        if(room.cloud){await cloud.pending.current;await live?.endSession();}
        ended.current=room.id;
        setRoom(undefined); setScreen(empty);
        Object.assign(memory,{results:{},approved:{},route:undefined,selected:undefined,projection:undefined,pick:0,
          teacher:undefined,custom:undefined,sample:false,obstacle:undefined,decision:undefined,phase:undefined,visits:{}});
      }
      else if (action !== 'pair') setScreen(old=>old.revision<result.revision?result:old);
      return true;
    } catch (issue) {
      setError(boardMessage(issue));
      if (action === 'end') {
        if(room.cloud)await live?.endSession();
        setRoom(undefined); setScreen(empty);
      }
      return false;
    } finally { setBusy(false); }
  };
  useEffect(()=>{
    if(!onBoard||!task?.round||!screen.counts)return;
    memory.results??={};
    memory.results[task.round]={title:task.title,count:screen.count,columns:task.columns,counts:screen.counts};
  },[task,screen,onBoard,memory]);
  const summary=async()=>{
    if(room?.round) {
      try{
        const result=await inkRequest<Record<string,Tally>>(path+'summary',room.owner);
        memory.results={...memory.results,...result};
      }catch(issue){setError(boardMessage(issue));return false;}
    }
    return true;
  };
  const studentLinks=room?.cloud?[room.cloud.joinUrl]:room?.links??[];
  return { room: onBoard ? room : undefined,session:!!room,chatEnabled:!!phrases,
    cloud,online:!!room?.cloud,canChoose:!!live,canConnect:!!live?.ready,studentLinks,
    chatRoom:phrases&&multi?room:undefined,speaker,start,summary,busy:busy||syncing,memory,
    screen: onBoard ? screen : empty, control, error: error || lost || cloud.error || (!room?live?.error:'')||'' };
}

export type BoardHost = ReturnType<typeof useBoardHost>;
