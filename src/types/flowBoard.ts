export interface BoardTask {
  /** Multi-activity courses reuse the same anonymous classroom link. */
  round?: string;
  title: string;
  prompt: string;
  columns: {label: string; items: string[]}[];
  /** One optional inquiry per choice, sent to the phones along with the round. */
  inquiries?: string[];
}

export const inquiryFor=(item:{heading:string;detail:string})=>
  '我是广州南方学院学生。'+item.heading+item.detail+
  ' 请给出检索关键词、原始来源和需查证的条件，区分事实与推测。没有公开证据的部分请直说。';

export interface Choice {
  route: number[];
  note: string;
}

export interface Submission {
  number: number;
  revision: number;
  choice: Choice;
}

export interface BoardState {
  round?: string;
  counts?: number[][];
  revision: number;
  count: number;
  accepting: boolean;
  projected: Submission[];
}

export interface RoomKeys {
  id: string;
  owner: string;
  desk: string;
  links: string[];
}

/** Only the paired teacher receives these labels. Callbacks stay on the projector. */
export interface TeacherCue {
  id: number;
  pages: string;
  title: string;
  label: string;
  guide: string;
  round?: string;
  actions: { label: string; role: 'back'|'next'|'tool'; active?: boolean }[];
}

export function blankChoice(size=3): Choice {
  return { route: Array(size).fill(-1), note: '' };
}

export const completeChoice = (choice: Choice,size=3) => choice.route.length === size && choice.route.every(n => n >= 0);
