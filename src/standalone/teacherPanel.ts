import {
  buildPlayableFlowChain,
  isMediaPageNode,
  resolveAdjacentPlayableInFlow,
} from '../lib/runtimeEngine';
import type { FmvProject } from '../types/project';
import { getLesson, teacherPageLabel } from '../types/lesson';

export interface TeacherPanelHost {
  getCurrentNodeId(): string | null;
  playNode(nodeId: string): Promise<void>;
  replayCurrent(): Promise<void>;
}

export class TeacherControlPanel {
  private readonly fab: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly replayBtn: HTMLButtonElement;
  private readonly jumpSelect: HTMLSelectElement;
  private readonly jumpBtn: HTMLButtonElement;

  constructor(
    private readonly project: FmvProject,
    private readonly host: TeacherPanelHost,
  ) {
    this.fab = document.getElementById('teacher-panel-fab') as HTMLButtonElement;
    this.panel = document.getElementById('teacher-panel') as HTMLElement;
    this.prevBtn = this.panel.querySelector('[data-action="prev"]') as HTMLButtonElement;
    this.nextBtn = this.panel.querySelector('[data-action="next"]') as HTMLButtonElement;
    this.replayBtn = this.panel.querySelector('[data-action="replay"]') as HTMLButtonElement;
    this.jumpSelect = this.panel.querySelector('[data-field="jump"]') as HTMLSelectElement;
    this.jumpBtn = this.panel.querySelector('[data-action="jump"]') as HTMLButtonElement;

    const isLessonProject = project.nodes.some(n => getLesson(n));
    this.populateJumpSelect(isLessonProject);
    this.bindActions();
    this.syncNavState();
    this.panel.hidden = isLessonProject;
    this.fab.hidden = !isLessonProject;
  }

  private populateJumpSelect(isLessonProject: boolean) {
    const chain = buildPlayableFlowChain(this.project);
    const playable = this.project.nodes.filter((n) => isMediaPageNode(n));
    this.jumpSelect.innerHTML = '<option value="">跳转到节点…</option>';
    for (const n of playable) {
      const opt = document.createElement('option');
      opt.value = n.id;
      opt.textContent = teacherPageLabel(n, chain.indexOf(n.id), isLessonProject);
      this.jumpSelect.appendChild(opt);
    }
  }

  private bindActions() {
    this.panel.querySelector('[data-action="hide"]')?.addEventListener('click', () => {
      this.panel.hidden = true;
      this.fab.hidden = false;
    });
    this.fab.addEventListener('click', () => {
      this.panel.hidden = false;
      this.fab.hidden = true;
    });

    this.prevBtn.addEventListener('click', () => {
      const id = resolveAdjacentPlayableInFlow(this.project, this.host.getCurrentNodeId(), 'prev');
      if (id) void this.host.playNode(id);
    });
    this.nextBtn.addEventListener('click', () => {
      const id = resolveAdjacentPlayableInFlow(this.project, this.host.getCurrentNodeId(), 'next');
      if (id) void this.host.playNode(id);
    });
    this.replayBtn.addEventListener('click', () => {
      void this.host.replayCurrent();
    });
    this.jumpBtn.addEventListener('click', () => {
      const id = this.jumpSelect.value;
      if (id) void this.host.playNode(id);
    });
  }

  syncNavState() {
    const currentId = this.host.getCurrentNodeId();
    const prevId = resolveAdjacentPlayableInFlow(this.project, currentId, 'prev');
    const nextId = resolveAdjacentPlayableInFlow(this.project, currentId, 'next');
    this.prevBtn.disabled = !prevId;
    this.nextBtn.disabled = !nextId;
    this.prevBtn.title = prevId ? '主流程上一节点' : '已是主流程起点';
    this.nextBtn.title = nextId ? '主流程下一节点' : '已是主流程终点';
    if (currentId) {
      this.jumpSelect.value = currentId;
    }
    const chain = buildPlayableFlowChain(this.project);
    const idx = currentId ? chain.indexOf(currentId) : -1;
    const pos = idx >= 0 ? `${idx + 1} / ${chain.length}` : '—';
    const posEl = this.panel.querySelector('[data-field="flow-pos"]');
    if (posEl) posEl.textContent = `主流程：${pos}`;
  }
}
