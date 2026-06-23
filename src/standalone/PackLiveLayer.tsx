import { useEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveSessionHost } from '../hooks/useLiveSessionHost';
import { getNodeById } from '../lib/runtimeEngine';
import { isPackLiveConfigured, loadPackRuntimeConfig } from '../lib/packRuntimeConfig';
import { mergeLiveSessionSettings } from '../lib/liveSessionConfig';
import DanmakuOverlay from '../components/live/DanmakuOverlay';
import LiveAnalyticsStage from '../components/live/LiveAnalyticsStage';
import TeacherPanelLiveSection from '../components/player/TeacherPanelLiveSection';
import type { LiveAnalyticsNodeData } from '../types/project';
import type { PackPlayerLiveApi } from './packPlayerLiveApi';

interface PackLiveLayerProps {
  api: PackPlayerLiveApi;
}

function getTeacherLiveMount(): HTMLElement | null {
  return document.getElementById('teacher-panel-live-mount');
}

export default function PackLiveLayer({ api }: PackLiveLayerProps) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [starting, setStarting] = useState(false);
  const publishedVoteKeyRef = useRef<string | null>(null);

  useEffect(() => api.subscribe(() => bump()), [api]);

  const project = api.getProject();
  const liveSettings = mergeLiveSessionSettings(project.liveSession);
  const live = useLiveSessionHost(project.projectName || '未命名项目', {
    danmakuQuickPhrases: liveSettings.danmakuQuickPhrases,
    liveRoomMode: liveSettings.liveRoomMode,
    fixedLiveRoomId: liveSettings.fixedLiveRoomId,
  });

  useEffect(() => {
    api.setLiveSession(live);
    return () => api.setLiveSession(null);
  }, [api, live]);

  const currentNodeId = api.getCurrentNodeId();
  const currentNode = api.getCurrentNode();
  const stageEl = api.getStageElement();
  const branchUiVisible = api.isBranchUiVisible();
  const visibleBlocks = api.getVisibleVoteBlocks();

  useEffect(() => {
    if (!live.active || !branchUiVisible || !currentNodeId || visibleBlocks.length === 0) {
      if (!branchUiVisible) publishedVoteKeyRef.current = null;
      return;
    }
    const key = `${currentNodeId}:${visibleBlocks.map((b) => b.id).join(',')}`;
    if (publishedVoteKeyRef.current === key) return;
    publishedVoteKeyRef.current = key;
    const hostNode = getNodeById(project, currentNodeId);
    const hostTitle = (hostNode?.data as { title?: string }).title?.trim() || currentNodeId;
    void live.beginAudienceVote(currentNodeId, hostTitle, visibleBlocks).then((ok) => {
      if (!ok) publishedVoteKeyRef.current = null;
    });
  }, [live.active, live.beginAudienceVote, branchUiVisible, currentNodeId, visibleBlocks, project, live]);

  useEffect(() => {
    if (!live.active || !branchUiVisible) return;
    api.refreshLiveVoteBadges();
  }, [live.votes, live.voteCount, live.votingOpen, api, live.active, branchUiVisible]);

  const mountEl = getTeacherLiveMount();
  const packConfig = loadPackRuntimeConfig();
  const packConfigured = isPackLiveConfigured(packConfig);

  const handleStartSession = async () => {
    setStarting(true);
    try {
      await live.startSession();
    } finally {
      setStarting(false);
    }
  };

  const analyticsClickAdvance =
    currentNode?.type === 'LiveAnalytics' &&
    ((currentNode.data as LiveAnalyticsNodeData).advanceMode ?? 'click') === 'click';

  const isFileOrigin = typeof window !== 'undefined' && window.location.protocol === 'file:';

  const liveSection = mountEl ? (
    <TeacherPanelLiveSection
      liveReady={live.ready}
      liveActive={live.active}
      liveError={live.error}
      starting={starting}
      onStartSession={handleStartSession}
      onEndSession={() => void live.endSession()}
      joinUrl={live.joinUrl}
      localJoinUrl={live.localJoinUrl}
      roomId={live.roomId}
      voteCount={live.voteCount}
      currentChoices={live.currentChoices}
      voteCountsByChoice={live.voteCountsByChoice}
      votingOpen={live.votingOpen}
      settings={liveSettings}
      fileOriginHint={
        isFileOrigin
          ? '现场互动需要联网播放。请先关闭本页，回到解压后的文件夹，双击「启动播放器.bat」再打开（不要用双击 index.html 的方式）。'
          : null
      }
      notConfiguredHint={
        packConfig && !packConfigured
          ? '打包时未写入完整的 CloudBase 配置（需 envId 与 accessKey）。请在编辑器配置 .env.local 后重新「打包项目」。'
          : '未配置 CloudBase。请在 FMVMAKER 编辑器填写 .env.local（VITE_CLOUDBASE_ENV_ID、VITE_CLOUDBASE_ACCESS_KEY 等）后重新打包。'
      }
    />
  ) : null;

  return (
    <>
      {liveSection && mountEl && createPortal(liveSection, mountEl)}
      {live.active &&
        stageEl &&
        createPortal(
          <DanmakuOverlay feed={live.danmakuFeed} settings={liveSettings} />,
          stageEl,
        )}
      {currentNode?.type === 'LiveAnalytics' &&
        stageEl &&
        createPortal(
          <LiveAnalyticsStage
            project={project}
            nodeData={currentNode.data as LiveAnalyticsNodeData}
            danmaku={live.danmaku}
            voteRounds={live.voteRounds}
            sessionMetrics={live.sessionMetrics}
            liveActive={live.active}
            onContinue={analyticsClickAdvance ? () => void api.advanceFromAnalytics() : undefined}
          />,
          stageEl,
        )}
    </>
  );
}
