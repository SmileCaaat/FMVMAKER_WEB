import { useEffect, useRef } from 'react';
import type { FmvProjectNode } from '../types/project';
import type { useLiveSessionHost } from './useLiveSessionHost';

/** Keep audience voting tied to the presented question, independently of the
 * continuous comment stream. Teacher jumps and keyboard navigation also
 * leave a question. Serialize room writes so a late publish cannot reopen it. */
export function usePageVote(
  live:ReturnType<typeof useLiveSessionHost>,
  node:FmvProjectNode|null,
  visible:boolean,
  blocks:FmvProjectNode[],
  classroom:boolean,
) {
  const session = live.active ? live.roomId || 'manual' : '';
  const key = session && node && visible && blocks.length
    ? JSON.stringify([session,node.id,blocks.map(b=>b.id)]) : '';
  const current=useRef({key,session,live,node,blocks});
  const last=useRef('');
  const serial=useRef(Promise.resolve());
  useEffect(()=>{
    current.current={key,session,live,node,blocks};
    if (key===last.current) return;
    const leaving=!!last.current;
    last.current=key;
    serial.current=serial.current.then(async ()=>{
      const view=current.current;
      if (!session || session!==view.session || key!==view.key) return;
      if (!key) {
        if (leaving && classroom) await view.live.finishAudienceVote();
        return;
      }
      const page=view.node;
      if (!page) return;
      const title=(page.data as {title?:string}).title?.trim() || page.id;
      await view.live.beginAudienceVote(page.id,title,view.blocks);
    }).catch(error=>console.error('课堂投票同步失败',error));
  },[session,key,live,node,blocks,classroom]);
}
