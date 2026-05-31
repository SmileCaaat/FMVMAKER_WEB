export type FmvNodeType =
  | 'Start'
  | 'End'
  | 'Failed'
  | 'Video'
  | 'VideoContext'
  | 'Image'
  | 'ImageContext'
  | 'VideoBlock'
  | 'ImageBlock'
  | 'TextBlock'
  | 'HotspotBlock'
  | 'Comment';

export type ImageFit = 'cover' | 'contain' | 'fill';
export type ImageAdvanceMode = 'click' | 'auto' | 'clickOrAuto';

/** 镜头转场模式：硬切 / 淡入淡出到黑 / 叠化 */
export type TransitionMode = 'none' | 'fadeBlack' | 'crossfade';

/** 节点级转场覆盖（inherit = 使用项目默认） */
export type TransitionModeOverride = TransitionMode | 'inherit';

export interface NodeTransitionOverride {
  enterTransitionMode?: TransitionModeOverride;
  enterTransitionMs?: number;
  exitTransitionMode?: TransitionModeOverride;
  exitTransitionMs?: number;
}

export interface KenBurnsSettings {
  enabled?: boolean;
  /** 单次往返动画时长（秒） */
  durationSeconds?: number;
  scaleFrom?: number;
  scaleTo?: number;
  /** 平移百分比，相对画面宽/高 */
  translateX?: number;
  translateY?: number;
}

export interface RectPercent {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  multiUse?: boolean;
}

/** 项目级数值变量（好感、章节分等），用于分支条件与 End 结算展示 */
export interface GameVariableDefinition {
  id: string;
  name: string;
  defaultValue?: number;
}

export type VariableCompareOp = 'gte' | 'lte' | 'gt' | 'lt' | 'eq';

export interface VariableCondition {
  variableId: string;
  op: VariableCompareOp;
  value: number;
}

export interface VariableEffect {
  variableId: string;
  op: 'set' | 'add';
  value: number;
}

export type ButtonMotion = 'none' | 'lift' | 'glow' | 'pulse';

export interface ButtonStyle {
  backgroundColor?: string;
  color?: string;
  borderRadius?: number;
  fontSize?: number;
  borderColor?: string;
  borderWidth?: number;
  /** 悬停/出现时的动效，默认 lift */
  motion?: ButtonMotion;
}

export interface ButtonStylePreset {
  id: string;
  name: string;
  style: ButtonStyle;
  builtIn?: boolean;
}

export interface BaseNodeData {
  title?: string;
  label?: string;
  /** Embedded audio blocks playable when this node is active */
  audioBlocks?: AudioEmbeddedBlock[];
}

export interface StartNodeData extends BaseNodeData {
  entryNodeId?: string;
}

export interface EndNodeData extends BaseNodeData, NodeTransitionOverride {
  title?: string;
  message?: string;
  subtitle?: string;
  /** 结局标识，如 GOOD_01 / NORMAL，用于多结局图鉴 */
  endingCode?: string;
  video?: string;
  videoLoop?: boolean;
  image?: string;
  fit?: ImageFit;
  backgroundColor?: string;
  kenBurns?: KenBurnsSettings;
  showReturnToStart?: boolean;
  returnToStartLabel?: string;
  showReplay?: boolean;
  replayNodeId?: string;
  replayLabel?: string;
  resetVariablesOnReturn?: boolean;
  resetVariablesOnReplay?: boolean;
  /** 在结局页展示当前变量值 */
  showScoreSummary?: boolean;
  /** 留空则展示所有已定义变量 */
  scoreSummaryVariableIds?: string[];
}

/** 主线失败终态：展示失败画面并提供重试 / 返回开始等操作 */
export interface FailedNodeData extends BaseNodeData, NodeTransitionOverride {
  title?: string;
  /** 主失败文案 */
  message?: string;
  subtitle?: string;
  /** 可选，用于统计或失败图鉴索引 */
  failureCode?: string;
  /** 失败视频（优先于 image） */
  video?: string;
  videoLoop?: boolean;
  image?: string;
  fit?: ImageFit;
  backgroundColor?: string;
  kenBurns?: KenBurnsSettings;
  showRetry?: boolean;
  retryNodeId?: string;
  retryLabel?: string;
  showReturnToStart?: boolean;
  returnToStartLabel?: string;
  /** 重试或返回开始时是否清空背包 */
  resetInventoryOnRetry?: boolean;
  resetInventoryOnReturn?: boolean;
}

export interface VideoNodeData extends BaseNodeData, NodeTransitionOverride {
  video?: string;
  idleLoopVideo?: string;
  isLooping?: boolean;
  nextNodeId?: string;
  givingItem?: string;
  neededItem?: string;
  variableEffects?: VariableEffect[];
}

/** Full-screen static image page on the main flow (not an overlay block). */
export interface ImageNodeData extends BaseNodeData, NodeTransitionOverride {
  image?: string;
  fit?: ImageFit;
  backgroundColor?: string;
  advanceMode?: ImageAdvanceMode;
  autoAdvanceSeconds?: number;
  nextNodeId?: string;
  kenBurns?: KenBurnsSettings;
  givingItem?: string;
  neededItem?: string;
  variableEffects?: VariableEffect[];
}

export interface ImageContextNodeData extends BaseNodeData, NodeTransitionOverride {
  image?: string;
  fit?: ImageFit;
  backgroundColor?: string;
  kenBurns?: KenBurnsSettings;
  /** 无选项/热区时，背景点击或自动跳转 */
  advanceMode?: ImageAdvanceMode;
  autoAdvanceSeconds?: number;
  neededItem?: string;
  blocks?: ContextEmbeddedBlock[];
}

export interface VideoContextNodeData extends BaseNodeData, NodeTransitionOverride {
  video?: string;
  idleLoopVideo?: string;
  isLooping?: boolean;
  neededItem?: string;
  /** Editor-only: blocks embedded in VideoContext (expanded to flat nodes on save) */
  blocks?: ContextEmbeddedBlock[];
}

export type ContextBlockType = 'VideoBlock' | 'ImageBlock' | 'TextBlock' | 'HotspotBlock';

export interface ContextEmbeddedBlock {
  id: string;
  type: ContextBlockType;
  data: VideoBlockNodeData | ImageBlockNodeData | TextBlockNodeData | HotspotBlockNodeData;
}

export interface VideoBlockNodeData extends BaseNodeData {
  decisionText?: string;
  destinationNodeId?: string;
  neededItem?: string;
  givingItem?: string;
  buttonRect?: RectPercent;
  buttonStyle?: ButtonStyle;
  buttonStylePresetId?: string;
  /** 点击音效，留空则使用项目默认 buttonClickSound */
  clickSound?: string;
  /** 0–1，仅在本按钮配置了 clickSound 时生效；否则用项目默认音量 */
  clickSoundVolume?: number;
  variableEffects?: VariableEffect[];
  variableConditions?: VariableCondition[];
}

export interface HotspotBlockNodeData extends BaseNodeData {
  label?: string;
  hotspotRect?: RectPercent;
  destinationNodeId?: string;
  neededItem?: string;
  givingItem?: string;
  variableEffects?: VariableEffect[];
  variableConditions?: VariableCondition[];
}

export interface ImageBlockNodeData extends BaseNodeData {
  image?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  opacity?: number;
  showTiming?: 'onStart' | 'onIdle' | 'always';
}

export interface TextBlockNodeData extends BaseNodeData {
  text?: string;
  x?: number;
  y?: number;
  fontSize?: number;
  color?: string;
  showTiming?: 'onStart' | 'onIdle' | 'always';
}

export interface AudioBlockNodeData {
  audio?: string;
  /** 0–1 */
  volume?: number;
  /** 0.25–4，1 为正常速度 */
  playbackRate?: number;
  showTiming?: 'onStart' | 'onIdle' | 'always';
  loop?: boolean;
}

export interface AudioEmbeddedBlock {
  id: string;
  type: 'AudioBlock';
  data: AudioBlockNodeData;
}

export interface CommentNodeData extends BaseNodeData {
  text?: string;
}

export type FmvNodeData =
  | StartNodeData
  | EndNodeData
  | FailedNodeData
  | VideoNodeData
  | VideoContextNodeData
  | ImageNodeData
  | ImageContextNodeData
  | VideoBlockNodeData
  | ImageBlockNodeData
  | TextBlockNodeData
  | HotspotBlockNodeData
  | AudioBlockNodeData
  | CommentNodeData;

export interface FmvProjectNode {
  id: string;
  type: FmvNodeType;
  position: { x: number; y: number };
  data: FmvNodeData;
}

export interface FmvProjectEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface FmvProject {
  version: string;
  projectName: string;
  entryNodeId: string;
  nodes: FmvProjectNode[];
  edges: FmvProjectEdge[];
  inventory: InventoryItem[];
  /** 数值变量定义（评分 / 好感等） */
  variables?: GameVariableDefinition[];
  buttonStylePresets?: ButtonStylePreset[];
  /** 项目默认按钮点击音效（VideoBlock 未单独配置时使用） */
  buttonClickSound?: string;
  /** 0–1，项目默认点击音效音量 */
  buttonClickSoundVolume?: number;
  /** 节点间切换默认转场 */
  transitionMode?: TransitionMode;
  transitionDurationMs?: number;
  /** VideoContext 主视频 → idle 循环（同节点内） */
  internalTransitionMode?: TransitionMode;
  internalTransitionDurationMs?: number;
}

export interface AssetIndex {
  videos: string[];
  images: string[];
  texts: string[];
  audio: string[];
}

export type AppMode = 'editor' | 'player';

export const PROJECT_FILE = 'project.fmvmaker.json';

export const ASSETS_ROOT = 'Assets';
export const ASSET_FOLDERS = {
  video: `${ASSETS_ROOT}/video`,
  image: `${ASSETS_ROOT}/image`,
  text: `${ASSETS_ROOT}/text`,
  audio: `${ASSETS_ROOT}/audio`,
} as const;

export const DEFAULT_BUTTON_RECT: RectPercent = {
  x: 0.1,
  y: 0.8,
  width: 0.25,
  height: 0.08,
};

export const DEFAULT_HOTSPOT_RECT: RectPercent = {
  x: 0.35,
  y: 0.35,
  width: 0.3,
  height: 0.3,
};

export function createEmptyProject(name = 'FmvMaker Web Project'): FmvProject {
  const startId = 'node_start';
  return {
    version: '0.1.0',
    projectName: name,
    entryNodeId: '',
    nodes: [
      {
        id: startId,
        type: 'Start',
        position: { x: 80, y: 200 },
        data: { title: '开始', entryNodeId: '' },
      },
    ],
    edges: [],
    inventory: [],
    variables: [],
    transitionMode: 'fadeBlack',
    transitionDurationMs: 400,
    internalTransitionMode: 'crossfade',
    internalTransitionDurationMs: 300,
  };
}

export function createNodeId(type: FmvNodeType): string {
  return `node_${type.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
}
