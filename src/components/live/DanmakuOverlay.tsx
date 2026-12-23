import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  danmakuAnimationSeconds,
  danmakuFontSizeCss,
  danmakuFontWeightCss,
  danmakuMaxVisible,
  type RequiredLiveSessionSettings,
} from '../../lib/liveSessionConfig';
import { danmakuDocKey, type LiveDanmakuDoc } from '../../lib/liveSessionTypes';
import type { RoomKeys } from '../../types/flowBoard';
import { inkRequest } from '../../lib/flowApi';
import { usePolling } from '../lesson/board/usePolling';

interface DanmakuOverlayProps {
  /** The host supplies a deduplicated, append-only stream for the current session. */
  feed: LiveDanmakuDoc[];
  /** Sequence number before the first message in a bounded local window. */
  offset?: number;
  settings: RequiredLiveSessionSettings;
  classroom?: boolean;
}

const COLORS = ['#fef08a', '#86efac', '#93c5fd', '#f9a8d4', '#fdba74', '#c4b5fd'];
const DEFAULT_LANES = [6,17,28,39,50,61,72,83];
const CLASSROOM_LANES = [.7,7.25,13.8,67.4,73.95,80.5];
const MAX_PENDING = 48;

function colorFor(userId: string) {
  let h = 0;
  for (const ch of userId) h = (h + ch.charCodeAt(0)) % COLORS.length;
  return COLORS[h];
}

interface FlyingMessage { doc: LiveDanmakuDoc; lane: number; key: string }

/** Kept outside the keyed slide tree, so a page change never resets the LAN cursor or lanes. */
export function BoardDanmaku({room,settings}:{room:RoomKeys;settings:RequiredLiveSessionSettings}) {
  const cursor=useRef(0);
  const [stream,update]=useState<{offset:number;feed:LiveDanmakuDoc[]}>({offset:0,feed:[]});
  usePolling(true,()=>inkRequest<{cursor:number;messages:LiveDanmakuDoc[]}>(
    '/'+room.id+'/danmaku?after='+cursor.current,room.owner),batch=>{
    if(batch.cursor<=cursor.current)return;
    cursor.current=batch.cursor;
    if(batch.messages.length) update(old=>{
      const feed=[...old.feed,...batch.messages].slice(-MAX_PENDING);
      return {feed,offset:batch.cursor-feed.length};
    });
  },500);
  return <DanmakuOverlay {...stream} settings={settings} classroom/>;
}

function Message({item,seconds,colored,remove}:{
  item:FlyingMessage; seconds:number; colored:boolean; remove:(key:string)=>void;
}) {
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current;
    const width=el?.parentElement?.clientWidth;
    if (!el || !width) return;
    // Use the same horizontal speed for all lengths. A long reply must not
    // catch up with a short one already travelling in the same lane.
    el.style.animationDuration=seconds*(1+el.offsetWidth/width)/1.2+'s';
  },[seconds]);
  return <div className="danmaku-item" data-lane={item.lane} ref={ref}
    onAnimationEnd={()=>remove(item.key)}
    style={{top:item.lane+'%',color:colored ? colorFor(item.doc.userId || ''):'#fff'}}>
    {item.doc.text}
  </div>;
}

/** Mount once per live session. Navigating to another page must never discard
 * a queued comment, restart its animation or replay the room history. */
export default function DanmakuOverlay({feed,offset=0,settings,classroom}:DanmakuOverlayProps) {
  const lanes=classroom ? CLASSROOM_LANES : DEFAULT_LANES;
  const [active,setActive]=useState<FlyingMessage[]>([]);
  const overlay=useRef<HTMLDivElement>(null);
  const cursor=useRef(0);
  const nextLane=useRef(0);
  const nextLaunch=useRef(0);
  const maximum=danmakuMaxVisible(settings.danmakuDensity);
  const seconds=danmakuAnimationSeconds(settings.danmakuSpeed);
  const remove=(key:string)=>setActive(prev=>prev.filter(a=>a.key!==key));

  useEffect(()=>{
    const end=offset+feed.length;
    if (!settings.showDanmaku || !feed.length) {
      cursor.current=end;
      setActive(prev=>prev.length ? [] : prev);
      return;
    }
    // The response wall and statistics retain the full history. Following a
    // burst, the moving layer prioritizes messages that are still timely.
    cursor.current=Math.max(cursor.current,offset,end-MAX_PENDING);
    let timer:number|undefined;
    function launch() {
      const host=overlay.current;
      if (!host || cursor.current>=end) return;
      const wait=nextLaunch.current-performance.now();
      if (wait>0) {timer=window.setTimeout(launch,Math.ceil(wait));return;}
      const bounds=host.getBoundingClientRect();
      const occupied=new Set<number>();
      for (const child of Array.from(host.children)) {
        if (child instanceof HTMLElement && child.getBoundingClientRect().right>bounds.right-32) {
          occupied.add(Number(child.dataset.lane));
        }
      }
      let lane:number|undefined;
      if (host.childElementCount<maximum && bounds.width>0) {
        for(let j=0;j<lanes.length;j++){
          const i=(nextLane.current+j)%lanes.length;
          if (!occupied.has(lanes[i])) {
            lane=lanes[i];
            nextLane.current=(i+1)%lanes.length;
            break;
          }
        }
      }
      if (lane===undefined) {timer=window.setTimeout(launch,120);return;}
      const doc=feed[cursor.current++-offset];
      const item={doc,lane,key:danmakuDocKey(doc)};
      setActive(prev=>[...prev,item]);
      nextLaunch.current=performance.now()+230;
      if(cursor.current<end) timer=window.setTimeout(launch,230);
    }
    // Defer the first dequeue so development StrictMode can re-run safely.
    if (cursor.current<end) timer=window.setTimeout(launch,0);
    return ()=>window.clearTimeout(timer);
  },[feed,offset,settings.showDanmaku,maximum,lanes]);

  if (!settings.showDanmaku) return null;
  return <div className="danmaku-overlay" ref={overlay} aria-hidden
    style={{
      '--danmaku-duration': seconds+'s',
      '--danmaku-font-size': danmakuFontSizeCss(settings.danmakuFontSize),
      '--danmaku-font-weight': danmakuFontWeightCss(settings.danmakuFontWeight),
    } as CSSProperties}>
    {active.map(item=><Message key={item.key} item={item} seconds={seconds}
      colored={settings.danmakuColored} remove={remove}/>)}
  </div>;
}
