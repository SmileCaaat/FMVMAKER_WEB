import { createContext, useContext } from 'react';
import type { Lesson, FlowLesson, VoyageLesson } from '../../../types/lesson';
import type { BoardHost, ClassMemory } from '../../../hooks/useBoardHost';

export type Overlay = 'menu'|'guide'|'cinema'|'poll'|'desk'|'source';
export interface Place {
  id:string; name:string; page:Lesson;
}
export interface VoyageState {
  places:Place[];
  at:number;
  route?:FlowLesson;
  page:Lesson;
  host?:BoardHost;
  memory:ClassMemory;
  preview?:boolean;
  panel?:Overlay;
  show:(panel?:Overlay)=>void;
  jump:(id?:string)=>void;
  prev:()=>void;
  next:()=>void;
}
export const VoyageContext=createContext<VoyageState|undefined>(undefined);
export const useJourney=()=>useContext(VoyageContext);
export const useVoyage=()=>useJourney()!;
export interface StoryProps {
  lesson:VoyageLesson;
  resolve:import('../../../types/lesson').LessonAsset;
  step:number;
  pick:(index:number)=>void;
}
export const chapters=['认识湾区','看见成果','我与湾区'];
export const pad=(n:number)=>String(n).padStart(2,'0');
