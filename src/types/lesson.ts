import type { FmvProjectNode, ImageNodeData } from './project';

interface LessonBase {
  chapter: string;
  title: string;
  next: string;
}

export interface QuestionLesson extends LessonBase {
  kind: 'question';
  mode: string;
  hint: string;
  responses?: boolean;
}

export interface SequenceLesson extends LessonBase {
  kind: 'sequence';
  items: { title: string; detail: string }[];
}

export interface MapRoute {
  title: string;
  caption: string;
  detail: string;
  color: string;
  /** Stage coordinates in the background image's 1920 × 1080 frame. */
  path: [number, number][];
}

export interface MapPin {
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  routes: number[];
  /** Keep selected labels when all the paths are compared. */
  overview?: boolean;
}

export interface MapLesson extends LessonBase {
  kind: 'routes';
  routes: MapRoute[];
  pins: MapPin[];
  overview: string;
  summary: string;
  credit: string;
}

export interface DiscussionLesson extends LessonBase {
  kind: 'discussion';
  seconds: number;
  prompt: string;
  reviewTitle: string;
  reviewPrompt: string;
  contextNodeId: string;
  groups: { blockId: string; title: string; statement: string; review: string }[];
}

export interface CampaignLesson extends LessonBase {
  kind: 'campaign';
  contextNodeId: string;
  terrain: string;
  rivers: Record<string, [number,number][][]>;
  story: import('./mapstage').MapStory;
  stages: {
    title: string;
    headline: string;
    image: string;
    when: string;
    prompt: string;
    fact: string;
    evidence: string;
    blockId?: string;
    focus: [number, number];
    caption: string;
    prediction?: {
      title:string;
      prompt:string;
      origin:[number,number];
      actual:number;
      options:{label:string;target:[number,number]}[];
    };
  }[];
}

export type Lesson = QuestionLesson | SequenceLesson | MapLesson | DiscussionLesson | CampaignLesson;
export type LessonAsset = (path: string) => Promise<string | null> | string;

export interface ClassroomRecap extends LessonBase {
  prompt: string;
  questions: string[];
}

export function showClassroomStatus(text: string) {
  // Leave errors and instructions visible, keep internal page labels off the projector.
  return !!text && !/^(图片上下文|图片|播放|现场统计|从节点预览): /.test(text);
}

export function teacherPageLabel(node: FmvProjectNode, index: number, isLessonProject: boolean) {
  const title = (node.data as {title?: string}).title?.trim() || node.type;
  return isLessonProject && index >= 0 ? `${String(index+1).padStart(2,'0')}\u3000${title}` : `${title} (${node.id})`;
}

export function getLesson(node: FmvProjectNode | null | undefined) {
  if (node?.type !== 'Image') return;
  const lesson = (node.data as ImageNodeData).lesson;
  if (!lesson?.title) return;
  switch (lesson.kind) {
    case 'campaign': return lesson.story && lesson.stages?.length ? lesson : undefined;
    case 'sequence': return lesson.items?.length ? lesson : undefined;
    case 'routes': return lesson.routes?.length && lesson.pins ? lesson : undefined;
    case 'discussion': return lesson.groups?.length ? lesson : undefined;
    case 'question': return lesson;
  }
}
