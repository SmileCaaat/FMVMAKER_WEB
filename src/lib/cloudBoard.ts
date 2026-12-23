import type { BoardTask, Choice } from '../types/flowBoard'
import type { LiveRoomDoc, LiveVoteDoc } from './liveSessionTypes'

export type CloudRound = NonNullable<LiveRoomDoc['board']>
export type CloudLink = {id:string;started:number;joinUrl:string}

/** A stable ID per lesson run and exercise. Returning to a page restores the
 * same answers, but starting a new class in a fixed room cannot reuse them. */
export function makeCloudRound(task:BoardTask,started:number):CloudRound {
  const {round,title,prompt,columns}=task
  // Only these public fields may enter the audience-facing document.
  return {key:'b'+started.toString(36)+'-'+round,round,title,prompt,columns,
    ...(task.inquiries?{inquiries:task.inquiries}:{})}
}

export function columnQuestion(board:CloudRound,index:number) {
  const column=board.columns[index]
  return {
    nodeId:board.round!,
    questionId:board.key+'-'+index,
    choices:column.items.map((item,i)=>({
      blockId:'opt-'+i,
      label:(board.columns.length>1?(index+1)+' · '+column.label+'　':'')+item.replaceAll('\n',' · '),
    })),
    board,
  }
}

export function validCloudRound(value:LiveRoomDoc['board']):value is CloudRound {
  return !!value&&typeof value.key==='string'&&/^b[a-z0-9]+-[a-z0-9-]{1,48}$/.test(value.key)
    &&typeof value.title==='string'&&typeof value.prompt==='string'
    &&(!value.inquiries||(Array.isArray(value.inquiries)&&value.inquiries.every(t=>typeof t==='string'&&t.length<=640)))
    &&Array.isArray(value.columns)&&value.columns.length>0&&value.columns.length<=3
    &&value.columns.every(c=>c&&typeof c.label==='string'&&Array.isArray(c.items)&&c.items.length>0
      &&c.items.length<=5&&c.items.every(t=>typeof t==='string'&&t.length<=22))
}

export function collectCloudAnswers(board:CloudRound, votes:LiveVoteDoc[]) {
  const rows=new Map<string,Choice&{time:number}>()
  const totals=board.columns.map(()=>0)
  const valid=(value:number,i:number)=>Number.isInteger(value)&&value>=0&&value<board.columns[i].items.length
  const ids=board.columns.map((_,i)=>board.key+'-'+i)
  // Older public audience pages write one vote per question. A newer phone writes
  // the whole route atomically. Both are matched by the existing anonymous user ID.
  for(const v of votes) {
    if(!v||typeof v.userId!=='string'||!v.userId||v.userId.length>96||typeof v.choiceBlockId!=='string'
      ||!Number.isFinite(v.createdAt))continue
    const index=ids.indexOf(v.questionId)
    if(index<0&&v.questionId!==board.key)continue
    const row=rows.get(v.userId)??{route:board.columns.map(()=>-1),note:'',time:0}
    if(index>=0){
      if(!/^opt-[0-4]$/.test(v.choiceBlockId))continue
      const option=Number(v.choiceBlockId.slice(4))
      if(!valid(option,index))continue
      row.route[index]=option
    }else{
      if(!/^path-[0-4](?:-[0-4]){0,2}$/.test(v.choiceBlockId))continue
      const route=v.choiceBlockId.slice(5).split('-').map(Number)
      if(route.length!==board.columns.length||!route.every(valid))continue
      row.route=route
      row.note=typeof v.choiceNote==='string'?v.choiceNote.trim().slice(0,64):''
    }
    row.time=Math.max(row.time,v.createdAt)
    rows.set(v.userId,row)
  }
  const entries=[...rows].map(([author,row])=>{
    row.route.forEach((value,index)=>{if(value>=0)totals[index]++})
    return {author,...row}
  }).filter(row=>row.route.every(valid)).sort((a,b)=>a.time-b.time)
  return {totals,entries}
}
