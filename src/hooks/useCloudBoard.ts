import {useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction} from 'react'
import type {BoardState, BoardTask, RoomKeys} from '../types/flowBoard'
import type {LiveVoteDoc} from '../lib/liveSessionTypes'
import {collectCloudAnswers, columnQuestion, makeCloudRound, type CloudLink} from '../lib/cloudBoard'
import {clearLiveQuestion,publishLiveQuestion} from '../lib/liveSessionCloudbase'
import {inkRequest} from '../lib/flowApi'

/** The public audience sees only live_rooms / live_votes. The projector owns
 * the private copy used by the teacher's selection desk and slide remote. */
export function useCloudBoard(
  room:(RoomKeys&{cloud?:CloudLink})|undefined, task:BoardTask|undefined, active:boolean,
  screen:BoardState, votes:LiveVoteDoc[]|undefined, setScreen:Dispatch<SetStateAction<BoardState>>,
) {
  const link=room?.cloud
  const board=useMemo(()=>link&&task?.round?makeCloudRound(task,link.started):undefined,[task,link])
  const [selection,select]=useState({key:'',index:0})
  const index=board&&selection.key===board.key?selection.index:0
  const [publishing,mark]=useState(false)
  const [error,report]=useState('')
  const [syncError,warn]=useState('')
  const [retry,repeat]=useState(0)
  const published=useRef('')
  const pending=useRef(Promise.resolve())
  const key=link&&board&&active?[link.id,board.key,index,screen.accepting].join('/'):''
  const [ack,setAck]=useState('')

  // Serialise writes, including teacher jumps and a pause made from the phone.
  useEffect(()=>{
    if(!link||board&&!active)return
    let cancelled=false
    const timer=window.setTimeout(()=>{
      if(cancelled)return
      mark(true)
      pending.current=pending.current.then(async()=>{
        if(cancelled)return
        try {
          // Check after, not before, the preceding request. A rapid A → B → A
          // can arrive while B is still being published.
          if(published.current!==key){
            if(board){
              await publishLiveQuestion(link.id,{...columnQuestion(board,index),paused:!screen.accepting})
            }else await clearLiveQuestion(link.id)
          }
          published.current=key
          if(!cancelled){setAck(key);report('')}
        }catch{
          published.current='unknown'
          if(!cancelled)report('题目同步中断，正在重试，请保留学生页面。')
        }finally{if(!cancelled)mark(false)}
      })
    },board?0:120)
    return ()=>{cancelled=true;window.clearTimeout(timer);mark(false)}
  },[key,board,link,active,index,screen.accepting,retry])
  useEffect(()=>{
    if(!link||!error)return
    const timer=window.setTimeout(()=>repeat(n=>n+1),2800)
    return ()=>window.clearTimeout(timer)
  },[link,error,retry])

  const answers=useMemo(()=>board&&votes?collectCloudAnswers(board,votes):undefined,[board,votes])
  const copied=useRef(new Map<string,string>())
  useEffect(()=>{copied.current.clear();report('');warn('');published.current='';setAck('')},[link])
  const serial=useRef(Promise.resolve())
  useEffect(()=>{
    if(!room?.cloud||!board||!active||!screen.accepting||!answers)return
    let cancelled=false
    serial.current=serial.current.then(async()=>{
      if(cancelled)return
      const id=(author:string)=>board.key+'/'+author
      const changes=answers.entries.filter(entry=>copied.current.get(id(entry.author))!==JSON.stringify(entry))
      try{
        for(let i=0;i<changes.length&&!cancelled;i+=64){
          const entries=changes.slice(i,i+64)
          const next=await inkRequest<BoardState>('/'+room.id+'/collect',room.owner,{round:board.round,entries})
          if(cancelled)return
          for(const entry of entries)copied.current.set(id(entry.author),JSON.stringify(entry))
          setScreen(before=>before.round===next.round&&before.revision<next.revision?next:before)
        }
        if(!cancelled)warn('')
      }catch{if(!cancelled)warn('正在重新同步学生回答。')}
    })
    return ()=>{cancelled=true}
  },[room,board,active,screen.accepting,answers,setScreen])
  return {
    pending, error:link?(error||syncError):'', publishing:!!link&&publishing,
    step:index, counts:answers?.totals??[], ready:!!key&&ack===key&&!publishing&&!error,
    choose:(n:number)=>{if(board?.columns[n])select({key:board.key,index:n})},
  }
}
