import type { FmvProjectNode, ImageNodeData } from './project';
import type { BoardTask } from './flowBoard';

/** Default section labels for courses without their own authored table of contents. */
export const voyageSections=['走进湾区','差异与合作','平台与交通','从路到人','我的下一步'];

interface LessonBase {
  chapter: string;
  title: string;
  next: string;
  voyage?: {
    pages: string;
    section?: string;
    /** Source slides available for comparison within an interactive segment. */
    originals?: {page:string;image:string;moment?:'quote'|'obstacles';builds?:Record<number,string>}[];
    /** Optional diagrams appear alongside the original click builds. */
    atlas?: {name:string;image:string;still:string;step:number;width:number}[];
    thumbnail?:string;
    label: string;
    guide: string;
    activity?: BoardTask;
    film?: { title: string; path: string; seconds: number; cues: string[] };
  };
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

export interface FlowLesson extends LessonBase, BoardTask {
  kind: 'flowBoard';
  /** Fixed camera relief for the route, collaboration and bottleneck views. */
  stills?: [string,string,string];
  /** Open / obstructed lotus from the original relief rendering. */
  lotus?: [string,string];
  /** 16 transparent frames of the original five-petal hub opening. */
  bloom?: string;
  /** Teaching examples by element, then entry point. The market is selected live. */
  scenarios?: {
    action: string; product: string; audience: string;
    /** Two supporting inputs for a teaching example, in tributary order. */
    inputs?: [string,string]; questions?: string[];
  }[][];
  discussion?: {
    hub: string;
    question: string;
    obstacles: string[];
    /** Prompts by entry point, then obstacle. */
    questions?: string[][];
    challenge: string;
    quote: [string,string,string,string,string,string,string];
    speaker: string;
  };
  art: string;
  example: number[];
  exampleNote: string;
  mascot?: string;
}

export interface VoyageItem {
  plan?: string[];
  label: string;
  heading: string;
  detail: string;
  aside?: string;
  image?: string;
  target?: string;
  answer?: number;
  pair?: string;
  values?: number[];
  coords?: [number, number];
}

export interface VoyageLesson extends LessonBase {
  kind: 'bayVoyage';
  mode: 'original'|'cover'|'agenda'|'archive'|'chart'|'decision'|'gold'|'horizon'|'links'|'cities'|'review'|'platforms'|'workshop'|'future'|'interview'|'closing';
  art: string;
  prompt: string;
  items: VoyageItem[];
  voyage: NonNullable<LessonBase['voyage']>;
}

export interface BayCase {
  label: string;
  heading: string;
  detail: string;
  figure?: string;
  unit?: string;
  context?: string;
  /** Named trace in the estuary diagram, or a matching rule. */
  route?: string;
  match?: string;
}

export interface BayLesson extends LessonBase {
  kind: 'bayAtlas';
  sourcePage?: number;
  mode: 'transit' | 'rules' | 'dragon' | 'games';
  page: number;
  short: string;
  prompt: string;
  cases: BayCase[];
  art: string;
  photo?: string;
  caption?: string;
  credit: string;
  mascots?: string[];
}

export type Lesson = QuestionLesson | SequenceLesson | MapLesson | DiscussionLesson | CampaignLesson | FlowLesson | BayLesson | VoyageLesson;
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
  const lesson = getLesson(node);
  if ((lesson?.kind === 'flowBoard' || lesson?.kind === 'bayAtlas' || lesson?.kind==='bayVoyage') && /^\d+/.test(title)) return title;
  return isLessonProject && index >= 0 ? `${String(index+1).padStart(2,'0')}\u3000${title}` : `${title} (${node.id})`;
}

export function getLesson(node: FmvProjectNode | null | undefined) {
  if (node?.type !== 'Image') return;
  const lesson = (node.data as ImageNodeData).lesson;
  if (!lesson?.title) return;
  switch (lesson.kind) {
    case 'flowBoard': return lesson.columns?.length === 3 && lesson.columns.every(c => c.items?.length) ? lesson : undefined;
    case 'bayAtlas': return lesson.cases?.length ? lesson : undefined;
    case 'bayVoyage': return lesson.voyage && lesson.items?.length ? lesson : undefined;
    case 'campaign': return lesson.story && lesson.stages?.length ? lesson : undefined;
    case 'sequence': return lesson.items?.length ? lesson : undefined;
    case 'routes': return lesson.routes?.length && lesson.pins ? lesson : undefined;
    case 'discussion': return lesson.groups?.length ? lesson : undefined;
    case 'question': return lesson;
  }
}
