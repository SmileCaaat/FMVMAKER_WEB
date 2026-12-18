import type { Edge, Node } from '@xyflow/react';
import { create } from 'zustand';
import {
  collectAllAssetFiles,
  createNewProjectOnDisk,
  downloadProjectJson,
  openProjectDirectory,
  pickProjectDirectory,
  saveProjectToDirectory,
  scanProjectAssets,
} from '../lib/fileSystem';
import { deleteAssetEntry } from '../lib/assetBrowser';
import { analyzePackAssets, formatPackBytes, type PackAssetAnalysis } from '../lib/assetReferences';
import { downloadPackBlob, packProjectToZip, type PackProjectOptions } from '../lib/projectPackager';
import { resolvePreviewStartNodeId } from '../lib/runtimeEngine';
import { flowToProject, projectToFlow } from '../lib/projectSync';
import { parseProjectJson, pickProjectJsonFile } from '../lib/projectImport';
import type { ClipboardPayload, GraphSnapshot } from '../lib/graphCommands';
import {
  copyNodesToClipboard,
  deleteNodes,
  deleteNodesWithReconnect,
  disconnectNodes,
  duplicateNodesInPlace,
  getTargetNodes,
  nodeHasConnections,
  pasteClipboard,
  selectAllNodes,
} from '../lib/graphCommands';
import { alignNodesTop, getLayoutTargetIds, wrapSelectionWithComment } from '../lib/graphLayout';
import {
  createButtonStylePresetId,
  DEFAULT_BUTTON_STYLE_PRESETS,
  mergeButtonStylePresets,
} from '../lib/buttonStylePresets';
import { createContextBlockId, cloneEmbeddedBlock, defaultEmbeddedBlockData } from '../lib/contextBlocks';
import { nudgeEmbeddedBlockRect } from '../lib/overlayBlockLayout';
import {
  createAudioBlockId,
  defaultAudioBlockData,
} from '../lib/audioBlocks';
import { canRenameNode } from '../lib/nodeRename';
import { isFlowContextType } from '../lib/contextNodeTypes';
import {
  canConvertContextNode,
  convertContextNodeData,
  getContextConversionLabel,
  getContextConversionTarget,
} from '../lib/contextNodeConversion';
import type { AppMode, AssetIndex, AudioEmbeddedBlock, ButtonStyle, ButtonStylePreset, ContextBlockType, ContextEmbeddedBlock, FmvProject, FmvNodeType, GameVariableDefinition, TransitionMode, VideoContextNodeData, ImageContextNodeData } from '../types/project';
import { DEFAULT_HOTSPOT_RECT, DEFAULT_HOTSPOT_STYLE } from '../types/project';
import { createEmptyProject, createNodeId, PROJECT_FILE } from '../types/project';

const MAX_HISTORY = 80;
const MAX_LAYOUT_HISTORY = 80;

// Flow conversion normalizes defaults and edge order. Compare each representation
// with its own baseline, so an idle editor cannot overwrite an MCP edit on disk.
const savedCopies = new WeakMap<import('../lib/fileSystem').ProjectDirHandle, {editor:string; disk:string}>();
function rememberSave(handle: import('../lib/fileSystem').ProjectDirHandle, project:FmvProject, editor=project) {
  savedCopies.set(handle, {disk:JSON.stringify(project), editor:JSON.stringify(editor)});
}

export type PreviewShell = 'dev' | 'classroom';

function cloneLayoutDrafts(drafts: ContextEmbeddedBlock[]): ContextEmbeddedBlock[] {
  return structuredClone(drafts);
}

function pushLayoutSessionHistory(session: LayoutEditSession): LayoutEditSession {
  const past = [...session.past, cloneLayoutDrafts(session.drafts)];
  if (past.length > MAX_LAYOUT_HISTORY) past.shift();
  return { ...session, past, future: [] };
}

function resolveSelectedContextBlock(
  state: Pick<ProjectState, 'layoutEditSession' | 'selectedNodeId' | 'selectedContextBlockId' | 'nodes'>,
): { contextId: string; block: ContextEmbeddedBlock } | null {
  const contextId = state.layoutEditSession?.contextId ?? state.selectedNodeId;
  const blockId = state.selectedContextBlockId;
  if (!contextId || !blockId) return null;

  if (state.layoutEditSession?.contextId === contextId) {
    const block = state.layoutEditSession.drafts.find((b) => b.id === blockId);
    return block ? { contextId, block } : null;
  }

  const node = state.nodes.find((n) => n.id === contextId);
  if (!node || !isFlowContextType(node.type)) return null;
  const blocks = (node.data as VideoContextNodeData | ImageContextNodeData).blocks ?? [];
  const block = blocks.find((b) => b.id === blockId);
  return block ? { contextId, block } : null;
}

function cloneSnapshot(nodes: Node[], edges: Edge[]): GraphSnapshot {
  return {
    nodes: structuredClone(nodes),
    edges: structuredClone(edges),
  };
}

function clearHistoryState() {
  return { past: [] as GraphSnapshot[], future: [] as GraphSnapshot[], clipboard: null as ClipboardPayload | null };
}

export interface LayoutEditSession {
  contextId: string;
  drafts: ContextEmbeddedBlock[];
  dirty: boolean;
  past: ContextEmbeddedBlock[][];
  future: ContextEmbeddedBlock[][];
}

interface ProjectState {
  mode: AppMode;
  projectName: string;
  entryNodeId: string;
  inventory: FmvProject['inventory'];
  variables: GameVariableDefinition[];
  buttonStylePresets: ButtonStylePreset[];
  buttonClickSound: string;
  buttonClickSoundVolume: number;
  transitionMode: TransitionMode;
  transitionDurationMs: number;
  internalTransitionMode: TransitionMode;
  internalTransitionDurationMs: number;
  liveSession: import('../lib/liveSessionConfig').LiveSessionSettings;
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  selectedContextBlockId: string | null;
  selectedAudioBlockId: string | null;
  renamingNodeId: string | null;
  dirHandle: import('../lib/fileSystem').ProjectDirHandle | null;
  projectPath: string;
  assets: AssetIndex;
  statusMessage: string;
  /** 每次整盘载入项目（打开项目 / 本地课程 / 服务器课程）自增，画布据此重新适应视图 */
  viewportEpoch: number;
  past: GraphSnapshot[];
  future: GraphSnapshot[];
  clipboard: ClipboardPayload | null;
  contextBlockClipboard: ContextEmbeddedBlock | null;
  pasteAnchor: { x: number; y: number } | null;
  layoutEditSession: LayoutEditSession | null;
  /** 非空时预览从该节点播放，而非从 Start 入口 */
  previewStartNodeId: string | null;
  /** 预览外壳：开发工具栏 / 课堂教师面板 */
  previewShell: PreviewShell;

  setMode: (mode: AppMode) => void;
  startPreview: () => void;
  startClassroomMode: () => void;
  startPreviewFromNode: (nodeId: string) => void;
  convertContextNode: (nodeId: string) => void;
  setStatus: (msg: string) => void;
  loadProjectState: (
    handle: import('../lib/fileSystem').ProjectDirHandle,
    project: FmvProject,
    assets: AssetIndex,
    message: string,
  ) => void;
  resetToUntitled: (projectName?: string) => void;
  createProject: (projectName: string) => Promise<void>;
  openProjectFromDisk: () => Promise<void>;
  openServerCourse: (courseName: string) => Promise<void>;
  openLocalCourse: (courseName: string) => Promise<void>;
  refreshAssets: () => Promise<void>;
  deleteUnreferencedAssets: () => Promise<void>;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  selectNode: (id: string | null) => void;
  beginNodeRename: (nodeId?: string | null) => void;
  endNodeRename: () => void;
  selectContextBlock: (blockId: string | null) => void;
  selectAudioBlock: (blockId: string | null) => void;
  addContextBlock: (contextId: string, blockType: ContextBlockType) => void;
  removeContextBlock: (contextId: string, blockId: string) => void;
  updateContextBlock: (contextId: string, blockId: string, data: Record<string, unknown>, recordHistory?: boolean) => void;
  beginLayoutEditSession: (contextId: string) => boolean;
  cancelLayoutEditSession: () => void;
  commitLayoutEditSession: () => boolean;
  patchLayoutEditBlock: (blockId: string, patch: Record<string, unknown>, recordHistory?: boolean) => void;
  nudgeLayoutEditBlock: (blockId: string, dx: number, dy: number) => void;
  undoLayoutEdit: () => void;
  redoLayoutEdit: () => void;
  canUndoLayoutEdit: () => boolean;
  canRedoLayoutEdit: () => boolean;
  copySelectedContextBlock: () => void;
  cutSelectedContextBlock: () => void;
  pasteContextBlock: () => void;
  duplicateSelectedContextBlock: () => void;
  deleteSelectedContextBlock: () => void;
  addAudioBlock: (nodeId: string) => void;
  removeAudioBlock: (nodeId: string, blockId: string) => void;
  updateAudioBlock: (nodeId: string, blockId: string, data: Record<string, unknown>) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  addNode: (type: FmvNodeType, position: { x: number; y: number }) => string;
  duplicateNode: (id: string) => void;
  deleteNode: (id: string) => void;
  commitHistory: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  disconnectSelected: (primaryId?: string | null) => void;
  cutSelected: (primaryId?: string | null) => void;
  copySelected: (primaryId?: string | null) => void;
  pasteFromClipboard: (flowAnchor?: { x: number; y: number }) => void;
  duplicateSelected: (primaryId?: string | null) => void;
  deleteSelected: (primaryId?: string | null) => void;
  deleteSelectedWithReconnect: (primaryId?: string | null) => void;
  selectAllNodesAction: () => void;
  addCommentAroundSelection: (primaryId?: string | null) => void;
  alignSelectedTop: (primaryId?: string | null) => void;
  addButtonStylePreset: (name: string, style: ButtonStyle) => string;
  removeButtonStylePreset: (id: string) => void;
  updateProjectClickSound: (patch: { buttonClickSound?: string; buttonClickSoundVolume?: number }) => void;
  updateProjectTransition: (patch: {
    transitionMode?: TransitionMode;
    transitionDurationMs?: number;
    internalTransitionMode?: TransitionMode;
    internalTransitionDurationMs?: number;
  }) => void;
  updateLiveSessionSettings: (
    patch: import('../lib/liveSessionConfig').LiveSessionSettings,
  ) => void;
  setProjectVariables: (variables: GameVariableDefinition[]) => void;
  setPasteAnchor: (anchor: { x: number; y: number } | null) => void;
  getProjectJson: () => FmvProject;
  saveProject: () => Promise<void>;
  /** 静默自动保存：需已关联目录，不弹出文件夹选择 */
  autoSaveProject: () => Promise<boolean>;
  previewPackAssets: () => Promise<PackAssetAnalysis | null>;
  packProject: (options?: PackProjectOptions) => Promise<void>;
  exportProject: () => void;
  importProjectFromJson: () => Promise<void>;
}

function defaultDataForType(type: FmvNodeType): Record<string, unknown> {
  switch (type) {
    case 'Start':
      return { title: '开始', entryNodeId: '' };
    case 'End':
      return {
        title: '结局',
        message: '感谢游玩',
        subtitle: '',
        endingCode: '',
        video: '',
        image: '',
        fit: 'cover',
        backgroundColor: '#000000',
        videoLoop: true,
        showReturnToStart: true,
        returnToStartLabel: '返回开始',
        showReplay: false,
        replayNodeId: '',
        replayLabel: '再看一遍',
        resetVariablesOnReturn: true,
        resetVariablesOnReplay: false,
        showScoreSummary: true,
        scoreSummaryVariableIds: [],
      };
    case 'Failed':
      return {
        title: '任务失败',
        message: '主线剧情已失败',
        subtitle: '',
        failureCode: '',
        video: '',
        image: '',
        fit: 'cover',
        backgroundColor: '#000000',
        videoLoop: true,
        showRetry: true,
        retryNodeId: '',
        retryLabel: '再试一次',
        showReturnToStart: true,
        returnToStartLabel: '返回开始',
        resetInventoryOnRetry: false,
        resetInventoryOnReturn: true,
      };
    case 'Video':
      return { title: '视频节点', video: '', idleLoopVideo: '', isLooping: false, nextNodeId: '' };
    case 'Image':
      return {
        title: '图片节点',
        image: '',
        fit: 'cover',
        backgroundColor: '#000000',
        advanceMode: 'click',
        autoAdvanceSeconds: 3,
        nextNodeId: '',
      };
    case 'VideoContext':
      return { title: '视频上下文', video: '', idleLoopVideo: '', isLooping: false, blocks: [] };
    case 'ImageContext':
      return {
        title: '图片上下文',
        image: '',
        fit: 'cover',
        backgroundColor: '#000000',
        advanceMode: 'click',
        autoAdvanceSeconds: 3,
        blocks: [],
      };
    case 'HotspotBlock':
      return {
        label: '热区',
        destinationNodeId: '',
        hotspotRect: { ...DEFAULT_HOTSPOT_RECT },
        hotspotStyle: { ...DEFAULT_HOTSPOT_STYLE },
        hotspotStylePresetId: 'hotspot_preset_soft_glow',
      };
    case 'VideoBlock':
      return {
        decisionText: '选项',
        destinationNodeId: '',
        buttonRect: { x: 0.1, y: 0.8, width: 0.25, height: 0.08 },
        buttonStyle: { backgroundColor: '#2563eb', color: '#fff', borderRadius: 8, fontSize: 16, motion: 'lift' },
        buttonStylePresetId: 'preset_primary',
        participateInVote: true,
      };
    case 'MediaToggleBlock':
      return defaultEmbeddedBlockData('MediaToggleBlock') as Record<string, unknown>;
    case 'ImageBlock':
      return {
        image: '',
        x: 0.1,
        y: 0.1,
        width: 0.3,
        height: 0.3,
        opacity: 1,
        cornerRadius: 0,
        edgeSoftness: 0,
        kenBurns: { enabled: false },
        showTiming: 'onStart',
      };
    case 'TextBlock':
      return { text: '文字', x: 0.1, y: 0.5, fontSize: 24, color: '#ffffff', showTiming: 'onStart' };
    case 'Comment':
      return { text: '注释', label: '注释' };
    case 'LiveAnalytics':
      return {
        title: '现场统计',
        themePreset: 'chinaRed',
        wordCloudLayout: 'horizontalRows',
        voteStatBlocks: [],
        advanceMode: 'click',
        autoAdvanceSeconds: 12,
        nextNodeId: '',
      };
    default:
      return {};
  }
}

const initialProject = createEmptyProject('未命名项目');
const initialFlow = projectToFlow(initialProject);

export const useProjectStore = create<ProjectState>((set, get) => ({
  mode: 'editor',
  projectName: initialProject.projectName,
  entryNodeId: initialProject.entryNodeId,
  inventory: initialProject.inventory,
  variables: initialProject.variables ?? [],
  buttonStylePresets: DEFAULT_BUTTON_STYLE_PRESETS,
  buttonClickSound: '',
  buttonClickSoundVolume: 1,
  transitionMode: 'fadeBlack',
  transitionDurationMs: 400,
  internalTransitionMode: 'crossfade',
  internalTransitionDurationMs: 300,
  liveSession: {},
  nodes: initialFlow.nodes,
  edges: initialFlow.edges,
  selectedNodeId: null,
  selectedContextBlockId: null,
  selectedAudioBlockId: null,
  renamingNodeId: null,
  dirHandle: null,
  projectPath: '',
  assets: { videos: [], images: [], texts: [], audio: [] },
  statusMessage: '未保存的项目 · 可通过「新建项目」选择本地目录并创建 Assets 文件夹',
  viewportEpoch: 0,
  past: [],
  future: [],
  clipboard: null,
  contextBlockClipboard: null,
  pasteAnchor: null,
  layoutEditSession: null,
  previewStartNodeId: null,
  previewShell: 'dev',

  setMode: (mode) =>
    set({
      mode,
      ...(mode === 'editor' ? { previewStartNodeId: null, previewShell: 'dev' } : {}),
    }),

  startPreview: () => {
    get().cancelLayoutEditSession();
    set({ previewStartNodeId: null, mode: 'player', previewShell: 'dev' });
  },

  startClassroomMode: () => {
    get().cancelLayoutEditSession();
    set({ previewStartNodeId: null, mode: 'player', previewShell: 'classroom' });
  },

  startPreviewFromNode: (nodeId: string) => {
    get().cancelLayoutEditSession();
    const project = get().getProjectJson();
    const resolved = resolvePreviewStartNodeId(project, nodeId);
    if (!resolved) {
      set({
        statusMessage: '无法从该节点预览（注释节点、未连接的子块，或 Start 未连到播放节点）',
      });
      return;
    }
    set({ previewStartNodeId: resolved, mode: 'player', previewShell: 'dev' });
  },

  convertContextNode: (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || !canConvertContextNode(node.type)) {
      set({ statusMessage: '仅 VideoContext / ImageContext 可互相转换' });
      return;
    }
    const targetType = getContextConversionTarget(node.type);
    if (!targetType) return;

    get().commitHistory();
    const converted = convertContextNodeData(
      node.type,
      node.data as Record<string, unknown> & (VideoContextNodeData | ImageContextNodeData),
    );
    const label = converted.title?.trim() || getContextConversionLabel(targetType);
    const session = get().layoutEditSession;
    const clearLayoutSession = session?.contextId === nodeId;

    set({
      nodes: get().nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              type: targetType,
              data: { ...converted, nodeType: targetType, label },
            }
          : n,
      ),
      selectedNodeId: nodeId,
      selectedContextBlockId: clearLayoutSession ? null : get().selectedContextBlockId,
      layoutEditSession: clearLayoutSession ? null : session,
      statusMessage: `已转换为${getContextConversionLabel(targetType)}`,
    });
  },

  setStatus: (statusMessage) => set({ statusMessage }),

  commitHistory: () => {
    const { nodes, edges, past } = get();
    const nextPast = [...past, cloneSnapshot(nodes, edges)];
    if (nextPast.length > MAX_HISTORY) nextPast.shift();
    set({ past: nextPast, future: [] });
  },

  undo: () => {
    const { past, future, nodes, edges } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      future: [cloneSnapshot(nodes, edges), ...future].slice(0, MAX_HISTORY),
      nodes: previous.nodes,
      edges: previous.edges,
      selectedNodeId: previous.nodes.find((n) => n.selected)?.id ?? null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: '已撤销',
    });
  },

  redo: () => {
    const { past, future, nodes, edges } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      past: [...past, cloneSnapshot(nodes, edges)].slice(-MAX_HISTORY),
      future: future.slice(1),
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: next.nodes.find((n) => n.selected)?.id ?? null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: '已重做',
    });
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  setPasteAnchor: (pasteAnchor) => set({ pasteAnchor }),

  disconnectSelected: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    if (targets.length === 0) return;
    const ids = new Set(targets.map((n) => n.id));
    if (![...ids].some((id) => nodeHasConnections(id, edges))) {
      set({ statusMessage: '当前节点没有连线' });
      return;
    }
    get().commitHistory();
    set({
      edges: disconnectNodes(ids, edges),
      statusMessage: '已断开节点连线',
    });
  },

  copySelected: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    const payload = copyNodesToClipboard(targets, edges);
    if (!payload) {
      set({ statusMessage: '请先选择节点' });
      return;
    }
    set({ clipboard: payload, statusMessage: `已复制 ${targets.length} 个节点` });
  },

  cutSelected: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    if (targets.length === 0) {
      set({ statusMessage: '请先选择节点' });
      return;
    }
    const payload = copyNodesToClipboard(targets, edges);
    if (!payload) return;
    get().commitHistory();
    const ids = new Set(targets.map((n) => n.id));
    const next = deleteNodes(ids, nodes, edges);
    set({
      clipboard: payload,
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: `已剪切 ${targets.length} 个节点`,
    });
  },

  pasteFromClipboard: (flowAnchor) => {
    const { clipboard, nodes, edges, pasteAnchor } = get();
    if (!clipboard) {
      set({ statusMessage: '剪贴板为空' });
      return;
    }
    get().commitHistory();
    const anchor = flowAnchor ?? pasteAnchor ?? undefined;
    const next = pasteClipboard(clipboard, nodes, edges, anchor);
    set({
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: next.nodes.find((n) => n.selected)?.id ?? null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      pasteAnchor: null,
      statusMessage: `已粘贴 ${clipboard.nodes.length} 个节点`,
    });
  },

  duplicateSelected: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    if (targets.length === 0) {
      set({ statusMessage: '请先选择节点' });
      return;
    }
    get().commitHistory();
    const next = duplicateNodesInPlace(targets, nodes, edges);
    set({
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: next.nodes.find((n) => n.selected)?.id ?? null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: `已复制 ${targets.length} 个节点`,
    });
  },

  deleteSelected: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    if (targets.length === 0) return;
    get().commitHistory();
    const ids = new Set(targets.map((n) => n.id));
    const next = deleteNodes(ids, nodes, edges);
    set({
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: `已删除 ${targets.length} 个节点`,
    });
  },

  deleteSelectedWithReconnect: (primaryId) => {
    const { nodes, edges } = get();
    const targets = getTargetNodes(nodes, primaryId ?? get().selectedNodeId);
    if (targets.length === 0) return;
    get().commitHistory();
    const ids = new Set(targets.map((n) => n.id));
    const next = deleteNodesWithReconnect(ids, nodes, edges);
    set({
      nodes: next.nodes,
      edges: next.edges,
      selectedNodeId: null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      statusMessage: `已删除并重连 ${targets.length} 个节点`,
    });
  },

  selectAllNodesAction: () => {
    const { nodes } = get();
    set({
      nodes: selectAllNodes(nodes),
      selectedNodeId: nodes[0]?.id ?? null,
      statusMessage: `已全选 ${nodes.length} 个节点`,
    });
  },

  addCommentAroundSelection: (primaryId) => {
    const { nodes } = get();
    const ids = getLayoutTargetIds(nodes, primaryId ?? get().selectedNodeId);
    if (ids.size === 0) {
      set({ statusMessage: '请先框选或选择节点' });
      return;
    }
    get().commitHistory();
    set({
      nodes: wrapSelectionWithComment(nodes, ids),
      statusMessage: `已为 ${ids.size} 个节点添加注释`,
    });
  },

  alignSelectedTop: (primaryId) => {
    const { nodes } = get();
    const ids = getLayoutTargetIds(nodes, primaryId ?? get().selectedNodeId);
    if (ids.size < 2) {
      set({ statusMessage: '请选择至少两个节点进行顶部对齐' });
      return;
    }
    get().commitHistory();
    set({
      nodes: alignNodesTop(nodes, ids),
      statusMessage: `已顶部对齐 ${ids.size} 个节点`,
    });
  },

  addButtonStylePreset: (name, style) => {
    const id = createButtonStylePresetId();
    const preset: ButtonStylePreset = { id, name, style: { ...style } };
    set({
      buttonStylePresets: [...get().buttonStylePresets, preset],
      statusMessage: `已保存按钮样式「${name}」`,
    });
    return id;
  },

  removeButtonStylePreset: (id) => {
    const preset = get().buttonStylePresets.find((p) => p.id === id);
    if (!preset || preset.builtIn) return;
    set({
      buttonStylePresets: get().buttonStylePresets.filter((p) => p.id !== id),
      statusMessage: `已删除按钮样式「${preset.name}」`,
    });
  },

  updateProjectClickSound: (patch) => {
    set({
      buttonClickSound: patch.buttonClickSound ?? get().buttonClickSound,
      buttonClickSoundVolume:
        patch.buttonClickSoundVolume !== undefined
          ? Math.min(1, Math.max(0, patch.buttonClickSoundVolume))
          : get().buttonClickSoundVolume,
    });
  },

  updateProjectTransition: (patch) => {
    set({
      transitionMode: patch.transitionMode ?? get().transitionMode,
      transitionDurationMs:
        patch.transitionDurationMs !== undefined
          ? Math.max(0, Math.min(5000, patch.transitionDurationMs))
          : get().transitionDurationMs,
      internalTransitionMode: patch.internalTransitionMode ?? get().internalTransitionMode,
      internalTransitionDurationMs:
        patch.internalTransitionDurationMs !== undefined
          ? Math.max(0, Math.min(5000, patch.internalTransitionDurationMs))
          : get().internalTransitionDurationMs,
    });
  },

  updateLiveSessionSettings: (patch) => {
    set({
      liveSession: { ...get().liveSession, ...patch },
      statusMessage: '已更新现场互动配置',
    });
  },

  setProjectVariables: (variables) => {
    set({ variables });
  },

  loadProjectState: (handle, project, assets, message) => {
    const flow = projectToFlow(project);
    set({
      mode: 'editor',
      dirHandle: handle,
      projectPath: handle.name,
      projectName: project.projectName,
      entryNodeId: project.entryNodeId,
      inventory: project.inventory ?? [],
      variables: project.variables ?? [],
      buttonStylePresets: mergeButtonStylePresets(project.buttonStylePresets),
      buttonClickSound: project.buttonClickSound ?? '',
      buttonClickSoundVolume: project.buttonClickSoundVolume ?? 1,
      transitionMode: project.transitionMode ?? 'fadeBlack',
      transitionDurationMs: project.transitionDurationMs ?? 400,
      internalTransitionMode: project.internalTransitionMode ?? 'crossfade',
      internalTransitionDurationMs: project.internalTransitionDurationMs ?? 300,
      liveSession: project.liveSession ?? {},
      nodes: flow.nodes,
      edges: flow.edges,
      selectedNodeId: null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      assets,
      statusMessage: message,
      viewportEpoch: get().viewportEpoch + 1,
      ...clearHistoryState(),
    });
    rememberSave(handle, project, get().getProjectJson());
  },

  resetToUntitled: (projectName = '未命名项目') => {
    const project = createEmptyProject(projectName);
    const flow = projectToFlow(project);
    set({
      mode: 'editor',
      dirHandle: null,
      projectPath: '',
      projectName: project.projectName,
      entryNodeId: project.entryNodeId,
      inventory: project.inventory,
      variables: project.variables ?? [],
      buttonStylePresets: DEFAULT_BUTTON_STYLE_PRESETS,
      buttonClickSound: '',
      buttonClickSoundVolume: 1,
      transitionMode: project.transitionMode ?? 'fadeBlack',
      transitionDurationMs: project.transitionDurationMs ?? 400,
      internalTransitionMode: project.internalTransitionMode ?? 'crossfade',
      internalTransitionDurationMs: project.internalTransitionDurationMs ?? 300,
      liveSession: project.liveSession ?? {},
      nodes: flow.nodes,
      edges: flow.edges,
      selectedNodeId: null,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      assets: { videos: [], images: [], texts: [], audio: [] },
      statusMessage: '未保存的项目 · 请通过「新建项目」或「保存项目」关联本地目录',
      ...clearHistoryState(),
    });
  },

  createProject: async (projectName) => {
    const { handle, project, assets } = await createNewProjectOnDisk(projectName);
    get().loadProjectState(
      handle,
      project,
      assets,
      `已创建项目：${project.projectName}（${handle.name}/Assets/video|image|text|audio）`,
    );
  },

  openProjectFromDisk: async () => {
    const { handle, project, assets } = await openProjectDirectory();
    get().loadProjectState(handle, project, assets, `已打开项目：${project.projectName}`);
  },

  openServerCourse: async (courseName: string) => {
    const { openServerCourse } = await import('../lib/remoteProject');
    const { handle, project, assets } = await openServerCourse(courseName);
    get().loadProjectState(handle, project, assets, `已打开服务器课程：${project.projectName}`);
  },

  openLocalCourse: async (courseName: string) => {
    const { openLocalCourse } = await import('../lib/localProject');
    const { handle, project, assets } = await openLocalCourse(courseName);
    get().loadProjectState(handle, project, assets, `已打开本地课程：${project.projectName}`);
  },

  deleteUnreferencedAssets: async () => {
    const { dirHandle, getProjectJson } = get();
    if (!dirHandle) {
      set({ statusMessage: '请先关联本地项目目录' });
      return;
    }
    try {
      const project = getProjectJson();
      const diskFiles = await collectAllAssetFiles(dirHandle);
      const analysis = analyzePackAssets(project, diskFiles);
      if (analysis.unreferenced.length === 0) {
        set({ statusMessage: '没有未引用的资源可删除' });
        return;
      }
      const preview = analysis.unreferenced.slice(0, 8).join('\n');
      const more =
        analysis.unreferenced.length > 8
          ? `\n…等共 ${analysis.unreferenced.length} 个`
          : '';
      const ok = window.confirm(
        `确定删除 ${analysis.unreferenced.length} 个未引用资源（约 ${formatPackBytes(analysis.unreferencedBytes)}）？\n\n${preview}${more}\n\n此操作会直接从磁盘删除文件，请确认已备份。`,
      );
      if (!ok) return;

      for (const path of analysis.unreferenced) {
        await deleteAssetEntry(dirHandle, path);
      }
      const assets = await scanProjectAssets(dirHandle);
      set({
        assets,
        statusMessage: `已删除 ${analysis.unreferenced.length} 个未引用资源（约 ${formatPackBytes(analysis.unreferencedBytes)}）`,
      });
    } catch (error) {
      set({ statusMessage: `删除未引用资源失败: ${(error as Error).message}` });
    }
  },

  refreshAssets: async () => {
    const { dirHandle } = get();
    if (!dirHandle) return;
    const assets = await scanProjectAssets(dirHandle);
    set({ assets, statusMessage: '已刷新资源列表' });
  },

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  selectNode: (selectedNodeId) =>
    set({
      selectedNodeId,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      renamingNodeId: null,
      nodes: get().nodes.map((n) => ({ ...n, selected: selectedNodeId ? n.id === selectedNodeId : false })),
    }),

  beginNodeRename: (nodeId) => {
    const id = nodeId ?? get().selectedNodeId;
    if (!id) {
      set({ statusMessage: '请先选择节点' });
      return;
    }
    const node = get().nodes.find((n) => n.id === id);
    if (!node) return;
    if (!canRenameNode(node.type as FmvNodeType, node.data as Record<string, unknown>)) {
      set({ statusMessage: '该节点类型不支持重命名' });
      return;
    }
    set({
      renamingNodeId: id,
      selectedNodeId: id,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
      nodes: get().nodes.map((n) => ({ ...n, selected: n.id === id })),
      statusMessage: '重命名中 · Enter 确认 · Esc 取消',
    });
  },

  endNodeRename: () => set({ renamingNodeId: null }),

  selectContextBlock: (selectedContextBlockId) =>
    set({ selectedContextBlockId, selectedAudioBlockId: null }),
  selectAudioBlock: (selectedAudioBlockId) =>
    set({ selectedAudioBlockId, selectedContextBlockId: null }),

  addAudioBlock: (nodeId) => {
    const block: AudioEmbeddedBlock = {
      id: createAudioBlockId(),
      type: 'AudioBlock',
      data: defaultAudioBlockData(),
    };
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== nodeId || n.type === 'Comment') return n;
        const data = n.data as { audioBlocks?: AudioEmbeddedBlock[] };
        const audioBlocks = [...(data.audioBlocks ?? []), block];
        return { ...n, data: { ...data, audioBlocks } };
      }),
      selectedNodeId: nodeId,
      selectedAudioBlockId: block.id,
      selectedContextBlockId: null,
    });
  },

  removeAudioBlock: (nodeId, blockId) => {
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const data = n.data as { audioBlocks?: AudioEmbeddedBlock[] };
        return {
          ...n,
          data: { ...data, audioBlocks: (data.audioBlocks ?? []).filter((b) => b.id !== blockId) },
        };
      }),
      selectedAudioBlockId: get().selectedAudioBlockId === blockId ? null : get().selectedAudioBlockId,
    });
  },

  updateAudioBlock: (nodeId, blockId, patch) => {
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const data = n.data as { audioBlocks?: AudioEmbeddedBlock[] };
        const audioBlocks = (data.audioBlocks ?? []).map((b) =>
          b.id === blockId ? { ...b, data: { ...b.data, ...patch } } : b,
        );
        return { ...n, data: { ...data, audioBlocks } };
      }),
    });
  },

  addContextBlock: (contextId, blockType) => {
    const session = get().layoutEditSession;
    if (session?.contextId === contextId) {
      const nextSession = pushLayoutSessionHistory(session);
      const block: ContextEmbeddedBlock = {
        id: createContextBlockId(blockType),
        type: blockType,
        data: defaultEmbeddedBlockData(blockType),
      };
      set({
        layoutEditSession: {
          ...nextSession,
          dirty: true,
          drafts: [...nextSession.drafts, block],
        },
        selectedNodeId: contextId,
        selectedContextBlockId: block.id,
        selectedAudioBlockId: null,
      });
      return;
    }

    get().commitHistory();
    const block: ContextEmbeddedBlock = {
      id: createContextBlockId(blockType),
      type: blockType,
      data: defaultEmbeddedBlockData(blockType),
    };
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== contextId || !isFlowContextType(n.type)) return n;
        const data = n.data as VideoContextNodeData | ImageContextNodeData;
        const blocks = [...(data.blocks ?? []), block];
        return { ...n, data: { ...data, blocks } };
      }),
      selectedNodeId: contextId,
      selectedContextBlockId: block.id,
      selectedAudioBlockId: null,
    });
  },

  removeContextBlock: (contextId, blockId) => {
    const session = get().layoutEditSession;
    if (session?.contextId === contextId) {
      const nextSession = pushLayoutSessionHistory(session);
      set({
        layoutEditSession: {
          ...nextSession,
          dirty: true,
          drafts: nextSession.drafts.filter((b) => b.id !== blockId),
        },
        selectedContextBlockId: get().selectedContextBlockId === blockId ? null : get().selectedContextBlockId,
      });
      return;
    }

    get().commitHistory();
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== contextId || !isFlowContextType(n.type)) return n;
        const data = n.data as VideoContextNodeData | ImageContextNodeData;
        return {
          ...n,
          data: { ...data, blocks: (data.blocks ?? []).filter((b) => b.id !== blockId) },
        };
      }),
      selectedContextBlockId: get().selectedContextBlockId === blockId ? null : get().selectedContextBlockId,
    });
  },

  updateContextBlock: (contextId, blockId, patch, recordHistory = false) => {
    const session = get().layoutEditSession;
    if (session?.contextId === contextId) {
      get().patchLayoutEditBlock(blockId, patch, recordHistory);
      return;
    }

    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== contextId || !isFlowContextType(n.type)) return n;
        const data = n.data as VideoContextNodeData | ImageContextNodeData;
        const blocks = (data.blocks ?? []).map((b) => {
          if (b.id !== blockId) return b;
          const nextData = { ...b.data, ...patch };
          return { ...b, data: nextData };
        });
        return { ...n, data: { ...data, blocks } };
      }),
    });
  },

  beginLayoutEditSession: (contextId) => {
    const node = get().nodes.find((n) => n.id === contextId);
    if (!node || !isFlowContextType(node.type)) return false;
    const data = node.data as VideoContextNodeData | ImageContextNodeData;
    set({
      layoutEditSession: {
        contextId,
        drafts: structuredClone(data.blocks ?? []),
        dirty: false,
        past: [],
        future: [],
      },
      selectedNodeId: contextId,
      selectedContextBlockId: null,
      selectedAudioBlockId: null,
    });
    return true;
  },

  cancelLayoutEditSession: () => {
    set({ layoutEditSession: null, selectedContextBlockId: null });
  },

  commitLayoutEditSession: () => {
    const session = get().layoutEditSession;
    if (!session) return false;
    get().commitHistory();
    set({
      nodes: get().nodes.map((n) => {
        if (n.id !== session.contextId || !isFlowContextType(n.type)) return n;
        const data = n.data as VideoContextNodeData | ImageContextNodeData;
        return { ...n, data: { ...data, blocks: structuredClone(session.drafts) } };
      }),
      layoutEditSession: null,
      selectedContextBlockId: null,
    });
    return true;
  },

  patchLayoutEditBlock: (blockId, patch, recordHistory = false) => {
    const session = get().layoutEditSession;
    if (!session) return;
    const nextSession = recordHistory ? pushLayoutSessionHistory(session) : session;
    set({
      layoutEditSession: {
        ...nextSession,
        dirty: true,
        drafts: nextSession.drafts.map((b) =>
          b.id === blockId ? { ...b, data: { ...b.data, ...patch } as ContextEmbeddedBlock['data'] } : b,
        ),
      },
    });
  },

  nudgeLayoutEditBlock: (blockId, dx, dy) => {
    const session = get().layoutEditSession;
    if (!session) return;
    const block = session.drafts.find((b) => b.id === blockId);
    if (!block) return;
    const nextSession = pushLayoutSessionHistory(session);
    const patch = nudgeEmbeddedBlockRect(block, dx, dy);
    set({
      layoutEditSession: {
        ...nextSession,
        dirty: true,
        drafts: nextSession.drafts.map((b) =>
          b.id === blockId ? { ...b, data: { ...b.data, ...patch } as ContextEmbeddedBlock['data'] } : b,
        ),
      },
    });
  },

  undoLayoutEdit: () => {
    const session = get().layoutEditSession;
    if (!session || session.past.length === 0) return;
    const previous = session.past[session.past.length - 1];
    set({
      layoutEditSession: {
        ...session,
        drafts: cloneLayoutDrafts(previous),
        past: session.past.slice(0, -1),
        future: [cloneLayoutDrafts(session.drafts), ...session.future].slice(0, MAX_LAYOUT_HISTORY),
        dirty: true,
      },
      selectedContextBlockId: null,
      statusMessage: '已撤销布局编辑',
    });
  },

  redoLayoutEdit: () => {
    const session = get().layoutEditSession;
    if (!session || session.future.length === 0) return;
    const next = session.future[0];
    set({
      layoutEditSession: {
        ...session,
        drafts: cloneLayoutDrafts(next),
        past: [...session.past, cloneLayoutDrafts(session.drafts)].slice(-MAX_LAYOUT_HISTORY),
        future: session.future.slice(1),
        dirty: true,
      },
      selectedContextBlockId: null,
      statusMessage: '已重做布局编辑',
    });
  },

  canUndoLayoutEdit: () => {
    const session = get().layoutEditSession;
    return !!session && session.past.length > 0;
  },

  canRedoLayoutEdit: () => {
    const session = get().layoutEditSession;
    return !!session && session.future.length > 0;
  },

  copySelectedContextBlock: () => {
    const selected = resolveSelectedContextBlock(get());
    if (!selected) {
      set({ statusMessage: '请先选中 Context 子块' });
      return;
    }
    set({
      contextBlockClipboard: structuredClone(selected.block),
      statusMessage: '已复制子块',
    });
  },

  cutSelectedContextBlock: () => {
    const selected = resolveSelectedContextBlock(get());
    if (!selected) {
      set({ statusMessage: '请先选中 Context 子块' });
      return;
    }
    set({ contextBlockClipboard: structuredClone(selected.block) });
    get().removeContextBlock(selected.contextId, selected.block.id);
    set({ statusMessage: '已剪切子块' });
  },

  pasteContextBlock: () => {
    const state = get();
    const clip = state.contextBlockClipboard;
    if (!clip) {
      set({ statusMessage: '子块剪贴板为空' });
      return;
    }

    const contextId = state.layoutEditSession?.contextId ?? state.selectedNodeId;
    if (!contextId) {
      set({ statusMessage: '请先选中 Context 节点' });
      return;
    }

    const node = state.nodes.find((n) => n.id === contextId);
    if (!node || !isFlowContextType(node.type)) {
      set({ statusMessage: '请在 Context 节点下粘贴子块' });
      return;
    }

    let pasted = cloneEmbeddedBlock(clip);
    pasted = {
      ...pasted,
      data: { ...pasted.data, ...nudgeEmbeddedBlockRect(pasted, 0.02, 0.02) } as ContextEmbeddedBlock['data'],
    };

    if (state.layoutEditSession?.contextId === contextId) {
      const nextSession = pushLayoutSessionHistory(state.layoutEditSession);
      set({
        layoutEditSession: {
          ...nextSession,
          dirty: true,
          drafts: [...nextSession.drafts, pasted],
        },
        selectedNodeId: contextId,
        selectedContextBlockId: pasted.id,
        selectedAudioBlockId: null,
        statusMessage: '已粘贴子块',
      });
      return;
    }

    get().commitHistory();
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== contextId || !isFlowContextType(n.type)) return n;
        const data = n.data as VideoContextNodeData | ImageContextNodeData;
        return { ...n, data: { ...data, blocks: [...(data.blocks ?? []), pasted] } };
      }),
      selectedNodeId: contextId,
      selectedContextBlockId: pasted.id,
      selectedAudioBlockId: null,
      statusMessage: '已粘贴子块',
    });
  },

  duplicateSelectedContextBlock: () => {
    const selected = resolveSelectedContextBlock(get());
    if (!selected) {
      set({ statusMessage: '请先选中 Context 子块' });
      return;
    }
    set({ contextBlockClipboard: structuredClone(selected.block) });
    get().pasteContextBlock();
  },

  deleteSelectedContextBlock: () => {
    const selected = resolveSelectedContextBlock(get());
    if (!selected) return;
    get().removeContextBlock(selected.contextId, selected.block.id);
  },

  updateNodeData: (id, data) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data, label: data.title ?? data.label ?? data.decisionText ?? data.text ?? n.data.label } } : n,
      ),
    });
  },

  addNode: (type, position) => {
    const id = createNodeId(type);
    const data = { ...defaultDataForType(type), nodeType: type, label: type };
    set({
      nodes: [...get().nodes, { id, type, position, data }],
      selectedNodeId: id,
    });
    return id;
  },

  duplicateNode: (id) => {
    get().duplicateSelected(id);
  },

  deleteNode: (id) => {
    get().deleteSelected(id);
  },

  getProjectJson: () => {
    const {
      projectName,
      inventory,
      variables,
      nodes,
      edges,
      buttonStylePresets,
      buttonClickSound,
      buttonClickSoundVolume,
      transitionMode,
      transitionDurationMs,
      internalTransitionMode,
      internalTransitionDurationMs,
      liveSession,
    } = get();
    return flowToProject(
      projectName,
      inventory,
      variables,
      nodes,
      edges,
      buttonStylePresets,
      buttonClickSound,
      buttonClickSoundVolume,
      transitionMode,
      transitionDurationMs,
      internalTransitionMode,
      internalTransitionDurationMs,
      liveSession,
    );
  },

  saveProject: async () => {
    const { dirHandle, getProjectJson } = get();
    const project = getProjectJson();

    if (dirHandle) {
      const { ok, assets } = await saveProjectToDirectory(dirHandle, project);
      if (ok) rememberSave(dirHandle, project);
      set({
        assets,
        projectName: project.projectName,
        statusMessage: ok ? `项目已保存到 ${dirHandle.name}/` : '保存失败，请检查文件夹权限',
      });
      if (!ok) downloadProjectJson(project);
      return;
    }

    const handle = await pickProjectDirectory();
    const { ok, assets } = await saveProjectToDirectory(handle, project);
    if (ok) rememberSave(handle, project);
    set({
      dirHandle: handle,
      projectPath: handle.name,
      assets,
      projectName: project.projectName,
      statusMessage: ok
        ? `项目已保存到 ${handle.name}/（已创建 Assets/video、Assets/image、Assets/text、Assets/audio）`
        : '保存失败，已改为下载 JSON',
    });
    if (!ok) downloadProjectJson(project);
  },

  autoSaveProject: async () => {
    const { dirHandle, getProjectJson, layoutEditSession, mode } = get();
    if (mode !== 'editor' || !dirHandle) return false;
    if (layoutEditSession?.dirty) return false;

    const project = getProjectJson();
    const baseline = savedCopies.get(dirHandle);
    if (!baseline || baseline.editor === JSON.stringify(project)) return false;
    try {
      const file = await (await dirHandle.getFileHandle(PROJECT_FILE)).getFile();
      if (JSON.stringify(JSON.parse(await file.text())) !== baseline.disk) {
        set({statusMessage:'课程已在别处修改，暂停自动保存。请先导出当前 JSON，核对改动后再手动保存。'});
        return false;
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        set({statusMessage:'无法核对课程版本，本次未自动保存。'});
        return false;
      }
    }
    if (get().dirHandle !== dirHandle || savedCopies.get(dirHandle) !== baseline) return false;
    const { ok, assets } = await saveProjectToDirectory(dirHandle, project);
    if (ok) {
      rememberSave(dirHandle, project);
      const time = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      set({
        assets,
        projectName: project.projectName,
        statusMessage: `已自动保存（${time}）`,
      });
    }
    return ok;
  },

  previewPackAssets: async () => {
    const { dirHandle, getProjectJson } = get();
    if (!dirHandle) {
      set({ statusMessage: '请先新建/打开/保存项目以关联本地目录，打包需要读取 Assets 中的媒体文件' });
      return null;
    }
    try {
      const project = getProjectJson();
      const diskFiles = await collectAllAssetFiles(dirHandle);
      return analyzePackAssets(project, diskFiles);
    } catch (error) {
      set({ statusMessage: `资源检查失败: ${(error as Error).message}` });
      return null;
    }
  },

  packProject: async (options?: PackProjectOptions) => {
    const { dirHandle, getProjectJson } = get();
    if (!dirHandle) {
      set({ statusMessage: '请先新建/打开/保存项目以关联本地目录，打包需要读取 Assets 中的媒体文件' });
      return;
    }

    try {
      const project = getProjectJson();
      const result = await packProjectToZip(project, dirHandle, options);
      downloadPackBlob(result.blob, result.filename);
      let statusMessage = `已打包下载 ${result.filename}`;
      if (result.skippedAssetCount > 0) {
        statusMessage += `（打入 ${result.assetCount} 个资源，跳过 ${result.skippedAssetCount} 个未引用，约节省 ${formatPackBytes(result.savedBytes)}）`;
      } else {
        statusMessage += `（${result.assetCount} 个资源）`;
      }
      set({ statusMessage });
    } catch (error) {
      set({ statusMessage: `打包失败: ${(error as Error).message}` });
    }
  },

  exportProject: () => {
    downloadProjectJson(get().getProjectJson());
    set({ statusMessage: '已导出 JSON 文件' });
  },

  importProjectFromJson: async () => {
    try {
      const file = await pickProjectJsonFile();
      const text = await file.text();
      const project = parseProjectJson(text, file.name);
      const { dirHandle } = get();

      let assets: AssetIndex = { videos: [], images: [], texts: [], audio: [] };
      if (dirHandle) {
        assets = await scanProjectAssets(dirHandle);
      }

      const flow = projectToFlow(project);
      set({
        mode: 'editor',
        projectName: project.projectName,
        entryNodeId: project.entryNodeId,
        inventory: project.inventory ?? [],
        variables: project.variables ?? [],
        buttonStylePresets: mergeButtonStylePresets(project.buttonStylePresets),
        buttonClickSound: project.buttonClickSound ?? '',
        buttonClickSoundVolume: project.buttonClickSoundVolume ?? 1,
        transitionMode: project.transitionMode ?? 'fadeBlack',
        transitionDurationMs: project.transitionDurationMs ?? 400,
        internalTransitionMode: project.internalTransitionMode ?? 'crossfade',
        internalTransitionDurationMs: project.internalTransitionDurationMs ?? 300,
        liveSession: project.liveSession ?? {},
        nodes: flow.nodes,
        edges: flow.edges,
        selectedNodeId: null,
        selectedContextBlockId: null,
        selectedAudioBlockId: null,
        renamingNodeId: null,
        assets,
        statusMessage: dirHandle
          ? `已导入 JSON：${project.projectName}（${flow.nodes.length} 个节点，已保留目录 ${dirHandle.name}）`
          : `已导入 JSON：${project.projectName}（${flow.nodes.length} 个节点）。请保存/新建项目以关联 Assets 目录`,
        ...clearHistoryState(),
      });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      set({ statusMessage: `导入 JSON 失败：${(error as Error).message}` });
    }
  },
}));
