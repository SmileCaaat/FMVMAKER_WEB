import { useId, useLayoutEffect } from 'react';
import type { CueAction,CueControls } from '../../../hooks/teacherLink';
import type { TeacherCue } from '../../../types/flowBoard';
import { useJourney } from './context';

/** Send only the visible scene's named teaching actions to the moderator. */
export function useTeacherCue(controls?:CueControls){
  const key=useId();
  const journey=useJourney();
  const link=journey?.host?.speaker;
  useLayoutEffect(()=>()=>link?.remove(key),[link,key]);
  useLayoutEffect(()=>{
    if(!link)return;
    const page=journey?.page,meta=page?.voyage;
    if(!controls||!page||!meta){link.remove(key);return;}
    const actions:TeacherCue['actions']=[],callbacks:(()=>void)[]=[];
    const add=(a:CueAction,role:'back'|'next'|'tool')=>{
      const [label,fn,active]=a;
      actions.push({label:label.slice(0,80),role,active});
      callbacks.push(fn);
    };
    if(controls.back)add(['上一步',controls.back],'back');
    if(controls.next)add(controls.next,'next');
    for(const a of (controls.tools??[]).slice(0,14))add(a,'tool');
    link.put(key,{layer:controls.layer??0,callbacks,cue:{
      pages:(controls.pages??meta.pages).slice(0,32),
      title:(controls.title??page.title).replaceAll('\n','').slice(0,160),
      label:(controls.label??meta.label).slice(0,80),
      guide:(controls.guide??meta.guide).slice(0,1600),
      round:page.kind==='flowBoard'?page.round:meta.activity?.round,actions
    }});
  });
}
