import { useMemo, useState } from 'react';
import {
  buildPlayableFlowChain,
  isMediaPageNode,
  resolveAdjacentPlayableInFlow,
} from '../../lib/runtimeEngine';
import type { FmvProject } from '../../types/project';
import { getLesson, teacherPageLabel } from '../../types/lesson';

export interface TeacherControlPanelProps {
  project: FmvProject;
  currentNodeId: string | null;
  playbackPaused?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onReplay: () => void;
  onTogglePause?: () => void;
  onJump: (nodeId: string) => void;
  onHide: () => void;
  onExit?: () => void;
}

export default function TeacherControlPanel({
  project,
  currentNodeId,
  playbackPaused = false,
  onPrev,
  onNext,
  onReplay,
  onTogglePause,
  onJump,
  onHide,
  onExit,
}: TeacherControlPanelProps) {
  const playableNodes = useMemo(() => project.nodes.filter((n) => isMediaPageNode(n)), [project.nodes]);
  const prevId = resolveAdjacentPlayableInFlow(project, currentNodeId, 'prev');
  const nextId = resolveAdjacentPlayableInFlow(project, currentNodeId, 'next');
  const chain = useMemo(() => buildPlayableFlowChain(project), [project]);
  const isLessonProject = playableNodes.some(n => getLesson(n));
  const idx = currentNodeId ? chain.indexOf(currentNodeId) : -1;
  const pos = idx >= 0 ? `${idx + 1} / ${chain.length}` : '—';
  const [jumpTarget, setJumpTarget] = useState('');

  const effectiveJump = jumpTarget || currentNodeId || '';

  return (
    <>
      <div className="teacher-panel-header">
        <strong>教师控制</strong>
        <div className="teacher-panel-header-actions">
          {onExit && (
            <button type="button" className="teacher-panel-btn teacher-panel-btn--ghost" onClick={onExit}>
              退出
            </button>
          )}
          <button type="button" className="teacher-panel-btn teacher-panel-btn--ghost" onClick={onHide}>
            隐藏
          </button>
        </div>
      </div>
      <p className="teacher-panel-pos">主流程：{pos}</p>
      <div className="teacher-panel-actions">
        <button
          type="button"
          className="teacher-panel-btn"
          disabled={!prevId}
          title={prevId ? '主流程上一节点' : '已是主流程起点'}
          onClick={onPrev}
        >
          后退
        </button>
        <button
          type="button"
          className="teacher-panel-btn"
          disabled={!nextId}
          title={nextId ? '主流程下一节点' : '已是主流程终点'}
          onClick={onNext}
        >
          前进
        </button>
        <button type="button" className="teacher-panel-btn" onClick={onReplay}>
          重播
        </button>
        {onTogglePause && (
          <button
            type="button"
            className={`teacher-panel-btn${playbackPaused ? ' teacher-panel-btn--accent' : ''}`}
            title="空格键"
            onClick={onTogglePause}
          >
            {playbackPaused ? '继续' : '暂停'}
          </button>
        )}
      </div>
      <p className="teacher-panel-shortcut-hint">← → 前进后退 · 空格 暂停/继续</p>
      <div className="teacher-panel-jump">
        <select
          value={effectiveJump}
          onChange={(e) => setJumpTarget(e.target.value)}
          aria-label="跳转到节点"
        >
          <option value="">跳转到节点…</option>
          {playableNodes.map((n) => (
            <option key={n.id} value={n.id}>
              {teacherPageLabel(n, chain.indexOf(n.id), isLessonProject)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="teacher-panel-btn"
          disabled={!effectiveJump}
          onClick={() => { if (effectiveJump) onJump(effectiveJump); setJumpTarget(''); }}
        >
          跳转
        </button>
      </div>
    </>
  );
}
