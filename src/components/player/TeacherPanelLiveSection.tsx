import { useState } from 'react';
import type { RequiredLiveSessionSettings } from '../../lib/liveSessionConfig';
import type { LiveChoiceOption } from '../../lib/liveSessionTypes';
import LiveSessionHostPanel from '../live/LiveSessionHostPanel';

export interface TeacherPanelLiveSectionProps {
  liveReady: boolean;
  liveActive: boolean;
  liveError: string | null;
  starting: boolean;
  onStartSession: () => Promise<void>;
  onEndSession: () => void;
  joinUrl: string | null;
  localJoinUrl: string | null;
  roomId: string | null;
  voteCount: number;
  currentChoices: LiveChoiceOption[];
  voteCountsByChoice: Map<string, number>;
  votingOpen: boolean;
  settings: RequiredLiveSessionSettings;
  notConfiguredHint?: string;
  fileOriginHint?: string | null;
}

export default function TeacherPanelLiveSection({
  liveReady,
  liveActive,
  liveError,
  starting,
  onStartSession,
  onEndSession,
  joinUrl,
  localJoinUrl,
  roomId,
  voteCount,
  currentChoices,
  voteCountsByChoice,
  votingOpen,
  settings,
  notConfiguredHint,
  fileOriginHint,
}: TeacherPanelLiveSectionProps) {
  const [hostPanelVisible, setHostPanelVisible] = useState(true);

  return (
    <div className="teacher-panel-live-inner">
      {fileOriginHint && (
        <p className="teacher-panel-live-hint teacher-panel-live-hint--file">{fileOriginHint}</p>
      )}
      {!liveReady ? (
        <p className="teacher-panel-live-hint">
          {notConfiguredHint ??
            '未配置 CloudBase。请在 FMVMAKER 编辑器填写 .env.local（VITE_CLOUDBASE_ENV_ID、VITE_CLOUDBASE_ACCESS_KEY 等）。'}
        </p>
      ) : !liveActive ? (
        <>
          {liveError && <p className="live-host-error">{liveError}</p>}
          <button
            type="button"
            className="teacher-panel-btn teacher-panel-btn--live"
            disabled={starting}
            onClick={() => void onStartSession()}
          >
            {starting ? '连接中…' : '开启现场'}
          </button>
          <p className="teacher-panel-live-hint teacher-panel-live-hint--sub">
            开启后可显示二维码、弹幕与投票；观众需能访问配置的公网观众页地址。
          </p>
        </>
      ) : hostPanelVisible ? (
        <LiveSessionHostPanel
          embedded
          joinUrl={joinUrl}
          localJoinUrl={localJoinUrl}
          roomId={roomId}
          voteCount={voteCount}
          currentChoices={currentChoices}
          voteCountsByChoice={voteCountsByChoice}
          votingOpen={votingOpen}
          settings={settings}
          error={liveError}
          onHidePanel={() => setHostPanelVisible(false)}
          onEndSession={onEndSession}
        />
      ) : (
        <div className="teacher-panel-live-collapsed">
          <p className="teacher-panel-live-hint">现场已开启（房间 {roomId ?? '—'}）</p>
          <button
            type="button"
            className="teacher-panel-btn teacher-panel-btn--ghost"
            onClick={() => setHostPanelVisible(true)}
          >
            显示二维码
          </button>
          <button type="button" className="teacher-panel-btn" onClick={onEndSession}>
            结束现场
          </button>
        </div>
      )}
    </div>
  );
}
