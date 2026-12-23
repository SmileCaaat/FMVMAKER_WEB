import { useEffect, useReducer, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveSessionHost } from '../hooks/useLiveSessionHost';
import { usePageVote } from '../hooks/usePageVote';
import { resolveAdjacentPlayableInFlow, resolveNextAfterVideo } from '../lib/runtimeEngine';
import { usePlayerPreviewKeyboard } from '../hooks/usePlayerPreviewKeyboard';
import { getLesson } from '../types/lesson';
import LessonStage, { ResponseDock } from '../components/lesson/LessonStage';
import { useBoardHost } from '../hooks/useBoardHost';
import { isPackLiveConfigured, loadPackRuntimeConfig } from '../lib/packRuntimeConfig';
import { mergeLiveSessionSettings } from '../lib/liveSessionConfig';
import DanmakuOverlay, { BoardDanmaku } from '../components/live/DanmakuOverlay';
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

  useEffect(() => api.subscribe(() => bump()), [api]);

  const project = api.getProject();
  const isLessonProject = project.nodes.some(n => getLesson(n));
  const liveSettings = mergeLiveSessionSettings(project.liveSession);
  const live = useLiveSessionHost(project.projectName || '未命名项目', {
    cloudBoard:liveSettings.cloudBoard,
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
  // The player briefly hides its active node while swapping image assets.
  // Keep the continuous atlas mounted through that gap so its WebGL camera
  // and the target selected on the overview are both preserved.
  const displayNode = currentNode ?? project.nodes.find(n => n.id === currentNodeId);
  const candidate = getLesson(displayNode);
  const lesson = currentNode || (candidate?.kind === 'bayAtlas' && candidate.mode === 'transit') ? candidate : undefined;
  const boardHost = useBoardHost(currentNodeId ?? undefined,lesson,
    (liveSettings.localBoardOnly||liveSettings.cloudBoard)&&liveSettings.showDanmaku?liveSettings.danmakuQuickPhrases:undefined,
    liveSettings.cloudBoard?live:undefined);
  const pageWall = currentNode && 'responseWall' in currentNode.data && currentNode.data.responseWall;
  const move = (direction: 'prev' | 'next') => {
    const id = resolveAdjacentPlayableInFlow(project, currentNodeId, direction);
    if (id) void api.playNode(id);
  };
  usePlayerPreviewKeyboard(isLessonProject && !!currentNode, {
    canNext: true, canPrev: true,
    onPrev: () => move('prev'), onNext: () => move('next'), onTogglePause: api.togglePause,
  });
  const stageEl = api.getStageElement();
  const branchUiVisible = api.isBranchUiVisible();
  const visibleBlocks = api.getVisibleVoteBlocks();

  usePageVote(live,currentNode,branchUiVisible,visibleBlocks,isLessonProject);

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
      if(boardHost.canChoose)await boardHost.start();
      else await live.startSession();
    } finally {
      setStarting(false);
    }
  };

  const analyticsClickAdvance =
    currentNode?.type === 'LiveAnalytics' &&
    ((currentNode.data as LiveAnalyticsNodeData).advanceMode ?? 'click') === 'click';

  const isFileOrigin = typeof window !== 'undefined' && window.location.protocol === 'file:';

  const liveSection = mountEl ? (
    liveSettings.localBoardOnly||boardHost.session&&!boardHost.online ? <p>{isFileOrigin ?
      '当前可本机演示。邀请学生用手机参与时，请从“启动互动课堂.bat”打开。' :
      boardHost.chatEnabled?'按 Q 显示学生码。手机和电脑接入同一网络，扫码即可全程发弹幕，答题会自动切换。':
        '在湾区路线图点“邀请学生”。老师扫码配对后，可在手机选稿。授课电脑和手机需接入同一可互访网络。'}</p> :
    <TeacherPanelLiveSection
      manual={isLessonProject&&!boardHost.canChoose ? live.manual : undefined}
      liveReady={live.ready}
      liveActive={live.active}
      liveError={live.error}
      starting={starting}
      onStartSession={handleStartSession}
      onEndSession={() => boardHost.online?void boardHost.control('end'):void live.endSession()}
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
          ? liveSettings.cloudBoard
            ? '请双击「启动互动课堂.bat」打开课件。按 Q 选择 CloudBase 课堂或局域网。'
            : '现场互动需要联网播放。请先关闭本页，回到解压后的文件夹，双击「启动播放器.bat」再打开。'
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
      {pageWall && stageEl && createPortal(
        <ResponseDock key={currentNode.id} feed={live.danmakuFeed} online={!!live.roomId} />, stageEl,
      )}
      {lesson && displayNode && stageEl && createPortal(
        <LessonStage key={lesson.kind === 'bayAtlas' && lesson.mode === 'transit' ? 'transit' : api.imageVisit}
          lesson={lesson} feed={live.danmakuFeed} rounds={live.voteRounds}
          course={project} jump={id => void api.playNode(id)} boardHost={boardHost}
          online={!!live.roomId}
          onContinue={() => {
            const next = resolveNextAfterVideo(project, displayNode);
            if (next) void api.playNode(next);
          }} />, stageEl,
      )}
      {boardHost.chatRoom&&!boardHost.online&&stageEl&&createPortal(
        <BoardDanmaku key={boardHost.chatRoom.id} room={boardHost.chatRoom} settings={liveSettings}/>,stageEl,
      )}
      {live.active &&
        stageEl &&
        createPortal(
          <DanmakuOverlay key={live.roomId || 'local'} classroom={isLessonProject}
            feed={live.danmakuFeed} settings={liveSettings} />,
          stageEl,
        )}
      {currentNode?.type === 'LiveAnalytics' &&
        stageEl &&
        createPortal(
          <LiveAnalyticsStage
            manual={live.manual.enabled}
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
