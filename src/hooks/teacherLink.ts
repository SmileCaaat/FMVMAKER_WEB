import { BoardError, inkRequest } from '../lib/flowApi';
import type { RoomKeys, TeacherCue } from '../types/flowBoard';

export type CueAction = [label:string, click:()=>void, active?:boolean];
export type CueControls = {
  /** Higher layers, such as the video player, take over until closed. */
  layer?:number;
  title?:string;
  label?:string;
  pages?:string;
  guide?:string;
  back?:()=>void;
  next?:CueAction;
  tools?:CueAction[];
};
type Surface = {
  layer:number;
  cue:Omit<TeacherCue,'id'>;
  callbacks:(()=>void)[];
};

/** One long-poll per classroom on the laptop, none on student devices. */
export class TeacherLink {
  private room: RoomKeys;
  private surfaces = new Map<string,Surface>();
  private serial=0;
  private content='';
  private pending=false;
  private callbacks:(()=>void)[]=[];
  private timer=0;
  constructor(room:RoomKeys){this.room=room;}
  put(key:string,view:Surface){
    this.surfaces.set(key,view);
    this.schedule();
  }
  remove(key:string){
    this.surfaces.delete(key);
    this.schedule();
  }
  // Mount/unmount and overlay updates in the same commit form a single message.
  private schedule(){
    if(this.pending)return;
    this.pending=true;
    queueMicrotask(()=>{
      this.pending=false;
      let view:Surface|undefined;
      const extras:Surface[]=[];
      for(const candidate of this.surfaces.values()){
        if(candidate.layer<0){extras.push(candidate);continue;}
        if(!view||candidate.layer>=view.layer)view=candidate;
      }
      if(view?.layer===0 && extras.length){
        const actions=view.cue.actions.concat(...extras.map(e=>e.cue.actions)).slice(0,16);
        view={...view,cue:{...view.cue,actions},callbacks:view.callbacks.concat(...extras.map(e=>e.callbacks)).slice(0,16)};
      }
      this.callbacks=view?.callbacks??[];
      const content=JSON.stringify(view?.cue)??'';
      if(content===this.content)return;
      clearTimeout(this.timer);
      this.content=content;
      const id=++this.serial;
      if(view)void this.listen({...view.cue,id});
    });
  }
  private async listen(cue:TeacherCue){
    const {id}=cue;
    if(id!==this.serial)return;
    try{
      const {index,closed}=await inkRequest<{index?:number;closed?:boolean}>('/'+this.room.id+'/cue',this.room.owner,cue);
      if(closed||id!==this.serial)return;
      if(index!==undefined){
        const action=this.callbacks[index];
        // Re-issue the same instruction with a new number even if this is a replay.
        this.content='';
        this.timer=window.setTimeout(()=>this.schedule(),70);
        if(action)action();
      }else this.timer=window.setTimeout(()=>void this.listen(cue),0);
    }catch(err){
      if(this.serial!==id||err instanceof BoardError&&err.status>=400&&err.status<500)return;
      this.timer=window.setTimeout(()=>void this.listen(cue),1500);
    }
  }
}
