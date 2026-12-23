import { useEffect, useState } from 'react'
import { Check, CheckCircle2, Send } from 'lucide-react'
import { blankChoice,completeChoice,type Choice } from '../../types/flowBoard'
import { submitLiveVote } from '../../lib/liveSessionCloudbase'
import type { CloudRound } from '../../lib/cloudBoard'
import {ActionCard, Inquiry} from '../../standalone/StudyTools'
import './cloud-board.css'

interface Draft { choice:Choice; sent?:Choice }

function restore(key:string,size:number):Draft {
  try {
    const draft=JSON.parse(sessionStorage.getItem(key)||'null')
    if(Array.isArray(draft?.choice?.route)&&draft.choice.route.length===size&&typeof draft.choice.note==='string')return draft
  }catch{ /* The page continues in memory in private browsing. */ }
  return {choice:blankChoice(size)}
}

/** A single response per user and round. Changing the compatibility column
 * on the projector must never clear the student's selections or their note. */
export function CloudBoardForm({board,roomId,connected,accepting}:{
  board:CloudRound;roomId:string;connected:boolean;accepting:boolean
}){
  const key='chixin.'+roomId+'.'+board.key
  const size=board.columns.length
  const [draft]=useState(()=>restore(key,size))
  const [choice,change]=useState(draft.choice)
  const [sent,confirm]=useState(draft.sent)
  const [submitting,wait]=useState(false)
  const [error,report]=useState('')
  const modified=JSON.stringify(choice)!==JSON.stringify(sent)
  const ready=completeChoice(choice,size)
  const disabled=!connected||!accepting||!modified||!ready||submitting
  useEffect(()=>{
    try{sessionStorage.setItem(key,JSON.stringify({choice,sent}))}catch{/* private browsing */}
  },[key,choice,sent])
  useEffect(()=>{window.scrollTo(0,0)},[key])
  function select(c:number,n:number){
    report('')
    change(old=>({...old,route:old.route.map((a,i)=>i===c?n:a)}))
  }
  async function submit(){
    if(disabled)return
    report('');wait(true)
    try{
      await submitLiveVote(roomId,board.key,'path-'+choice.route.join('-'),choice.note)
      confirm(choice)
    }catch{report('暂未送达，已保留你的选择，请重试。')}
    finally{wait(false)}
  }
  const inquiry=board.inquiries?.[choice.route[0]]
  return <section className="live-audience-card cloud-response" aria-label={board.title}>
    <h2>{board.title}</h2>
    {board.columns.map((col,c)=><fieldset key={c} className={board.round==='route'?'route-options route-options-'+c:''} disabled={submitting}>
      <legend>{size>1&&<b>0{c+1}</b>}{col.label}</legend>
      <div>{col.items.map((label,n)=>{
        const selected=choice.route[c]===n
        const [first,...rest]=label.split('\n')
        return <button className="cloud-option" type="button" key={n} aria-pressed={selected} onClick={()=>select(c,n)}>
          <span>{first}{rest.length>0&&<small>{rest.join(' ')}</small>}</span>
          {selected&&<Check size={15}/>}
        </button>
      })}</div>
    </fieldset>)}
    {inquiry&&<Inquiry key={inquiry} question={inquiry}/>}
    <label className="cloud-note">
      <span>{board.prompt}<small>选填</small></span>
      <input value={choice.note} disabled={submitting} maxLength={64} placeholder={inquiry?'一项发现和出处':board.round==='interview'?'哪一天，你准备做什么？':'写一句理由，不填姓名和学号'}
        onChange={e=>{change({...choice,note:e.target.value});report('')}}/>
    </label>
    <p role="status">{error||(!accepting?'暂停收稿，仍可发弹幕。':!modified?'已交给老师，可改选后重新提交。':
      ready?choice.route.map((n,i)=>board.columns[i].items[n].split('\n')[0]).join(' → '):
      '每组选一项，已选 '+choice.route.filter(n=>n>=0).length+' / '+size)}</p>
    <button className="cloud-submit" type="button" disabled={disabled} onClick={()=>void submit()}>
      {modified?<Send size={16}/>:<CheckCircle2 size={17}/>}
      {submitting?'提交中…':!modified?'已提交给老师':sent?'更新我的作品':'提交给老师'}
    </button>
    {board.round==='interview'&&size===2&&ready&&<ActionCard note={choice.note}
      labels={choice.route.map((v,i)=>board.columns[i].items[v])}/>}
  </section>
}
