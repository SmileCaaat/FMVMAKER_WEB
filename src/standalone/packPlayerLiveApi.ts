import type { useLiveSessionHost } from '../hooks/useLiveSessionHost';
import type { FmvProject, FmvProjectNode } from '../types/project';

export type PackLiveSession = ReturnType<typeof useLiveSessionHost>;

export class PackPlayerLiveApi {
  imageVisit = 0;
  private listeners = new Set<() => void>();
  private liveSession: PackLiveSession | null = null;

  constructor(
    private readonly handlers: {
      getProject: () => FmvProject;
      getCurrentNodeId: () => string | null;
      getCurrentNode: () => FmvProjectNode | null;
      getVisibleVoteBlocks: () => FmvProjectNode[];
      isBranchUiVisible: () => boolean;
      getStageElement: () => HTMLElement | null;
      playNode: (nodeId: string) => Promise<void>;
      togglePause: () => void;
      advanceFromAnalytics: () => Promise<void>;
      refreshOverlays: () => void;
      refreshLiveVoteBadges: () => void;
    },
  ) {}

  refreshOverlays = () => this.handlers.refreshOverlays();

  refreshLiveVoteBadges = () => this.handlers.refreshLiveVoteBadges();

  emit() {
    this.listeners.forEach((l) => l());
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setLiveSession(live: PackLiveSession | null) {
    // This is a ref for the DOM listeners. Notifying its React owner here
    // would schedule another render each time the hook returns a new object.
    this.liveSession = live;
  }

  getLiveSession() {
    return this.liveSession;
  }

  getProject = () => this.handlers.getProject();
  getCurrentNodeId = () => this.handlers.getCurrentNodeId();
  getCurrentNode = () => this.handlers.getCurrentNode();
  getVisibleVoteBlocks = () => this.handlers.getVisibleVoteBlocks();
  isBranchUiVisible = () => this.handlers.isBranchUiVisible();
  getStageElement = () => this.handlers.getStageElement();
  playNode = (nodeId: string) => this.handlers.playNode(nodeId);
  togglePause = () => this.handlers.togglePause();
  advanceFromAnalytics = () => this.handlers.advanceFromAnalytics();
}
