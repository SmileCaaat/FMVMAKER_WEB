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
  | 'MediaToggleBlock'
  | 'Comment'
  | 'LiveAnalytics';

import type { LiveSessionSettings } from '../lib/liveSessionConfig';

export type ImageFit = 'cover' | 'contain' | 'fill';
export type ImageAdvanceMode = 'click' | 'auto' | 'clickOrAuto';

/** VideoContext 微动循环视频：循环播放，或播一次后停在最后一帧 */
export type IdleLoopMode = 'loop' | 'lastFrame';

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
  responseWall?: boolean;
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
  /** 播放结束后如何进入下一节点，默认 auto（与旧项目一致） */
  advanceMode?: ImageAdvanceMode;
  /** clickOrAuto 时，停在最后一帧后的自动跳转等待秒数 */
  autoAdvanceSeconds?: number;
  nextNodeId?: string;
  givingItem?: string;
  neededItem?: string;
  variableEffects?: VariableEffect[];
}

/** Full-screen static image page on the main flow (not an overlay block). */
export interface ImageNodeData extends BaseNodeData, NodeTransitionOverride {
  /** Interactive, presenter-paced overlay on a 16:9 image. */
  lesson?: import('./lesson').Lesson;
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
  /** 微动视频播放方式，默认 loop；lastFrame = 播一次后停在最后一帧 */
  idleLoopMode?: IdleLoopMode;
  isLooping?: boolean;
  neededItem?: string;
  /** Editor-only: blocks embedded in VideoContext (expanded to flat nodes on save) */
  blocks?: ContextEmbeddedBlock[];
}

export type ContextBlockType = 'VideoBlock' | 'ImageBlock' | 'TextBlock' | 'HotspotBlock' | 'MediaToggleBlock';

export interface ContextEmbeddedBlock {
  id: string;
  type: ContextBlockType;
  data:
    | VideoBlockNodeData
    | ImageBlockNodeData
    | TextBlockNodeData
    | HotspotBlockNodeData
    | MediaToggleBlockNodeData;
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
  /** 现场投票是否计入该选项，默认 true */
  participateInVote?: boolean;
  variableEffects?: VariableEffect[];
  variableConditions?: VariableCondition[];
}

export type HotspotHoverEffect =
  | 'none'
  | 'softGlow'
  | 'edgeOnly'
  | 'brighten'
  | 'dim'
  | 'pulseSoft'
  | 'popOut'
  | 'popOutGlow';

export type HotspotHoverCursor = 'pointer' | 'default' | 'zoom-in' | 'grab' | 'crosshair';

export type HotspotShape = 'rect' | 'ellipse' | 'path' | 'mask';

export type HotspotPopOutPreset = 'subtle' | 'normal' | 'strong';

export type HotspotPopOutSource = 'background' | 'image' | 'video';

export interface HotspotPoint {
  x: number;
  y: number;
}

export interface HotspotStyle {
  /** 0–1，相对较短边的圆角比例（0.5 ≈ 胶囊形） */
  cornerRadius?: number;
  /** 0–1，边缘羽化宽度 */
  edgeSoftness?: number;
  hoverEffect?: HotspotHoverEffect;
  /** 0–1，悬停反馈强度 */
  hoverIntensity?: number;
  /** 悬停 tint 颜色（hex） */
  hoverTint?: string;
  /** 悬停显示延迟（毫秒） */
  hoverDelayMs?: number;
  /** 悬停时在热区内显示 label 文字 */
  showLabelOnHover?: boolean;
  hoverCursor?: HotspotHoverCursor;
  /** 悬停音效路径（Assets 内音频） */
  hoverSound?: string;
  /** 0–1，悬停音效音量 */
  hoverSoundVolume?: number;
  /** 点击时显示涟漪反馈 */
  clickRipple?: boolean;
  /** 区域突出来源（ImageContext 推荐 popOut） */
  popOutSource?: HotspotPopOutSource;
  /** popOutSource=image 时在热区内播放的图片（Assets 路径） */
  popOutImage?: string;
  /** popOutSource=video 时在热区内播放的视频（Assets 路径） */
  popOutVideo?: string;
  /** 突出强度三档预设，默认 normal */
  popOutPreset?: HotspotPopOutPreset;
}

export interface HotspotStylePreset {
  id: string;
  name: string;
  builtIn: boolean;
  style: HotspotStyle;
}

export interface HotspotBlockNodeData extends BaseNodeData {
  label?: string;
  hotspotRect?: RectPercent;
  hotspotStyle?: HotspotStyle;
  hotspotStylePresetId?: string;
  shape?: HotspotShape;
  /** 钢笔路径顶点，坐标相对 hotspotRect（0–1） */
  hotspotPath?: HotspotPoint[];
  /** alpha 蒙版图，Assets 相对路径 */
  hitMask?: string;
  destinationNodeId?: string;
  neededItem?: string;
  givingItem?: string;
  /** 现场投票是否计入该热区，默认 true */
  participateInVote?: boolean;
  variableEffects?: VariableEffect[];
  variableConditions?: VariableCondition[];
}

/** 非跳转按钮：点击在当前页切换播放图片/视频，再次点击关闭 */
export interface MediaToggleBlockNodeData extends BaseNodeData {
  /** Opening a member closes other layers in this group on the same page. */
  exclusiveGroup?: string;
  label?: string;
  buttonRect?: RectPercent;
  buttonStyle?: ButtonStyle;
  buttonStylePresetId?: string;
  clickSound?: string;
  clickSoundVolume?: number;
  mediaType?: 'image' | 'video';
  mediaPath?: string;
  mediaRect?: RectPercent;
  /** 0–1 */
  mediaOpacity?: number;
  mediaLoop?: boolean;
  mediaFit?: ImageFit;
  showTiming?: 'onStart' | 'onIdle' | 'always';
  participateInVote?: boolean;
  variableConditions?: VariableCondition[];
  /** 点击打开媒体时应用的变量增减 */
  variableEffects?: VariableEffect[];
}

export interface ImageBlockNodeData extends BaseNodeData {
  image?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  opacity?: number;
  /** 0–0.5，相对短边的圆角比例 */
  cornerRadius?: number;
  /** 0–1，边缘羽化宽度 */
  edgeSoftness?: number;
  /** 缓慢缩放/平移微动 */
  kenBurns?: KenBurnsSettings;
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

/** 投票统计图预设 */
export type LiveChartPreset = 'barHorizontal' | 'donut' | 'barVertical';

/** 弹幕词云排版预设（不含中心聚落） */
export type WordCloudLayoutPreset = 'horizontalRows' | 'scatter' | 'denseGrid';

/** 现场统计页视觉主题 */
export type LiveAnalyticsThemePreset = 'chinaRed' | 'darkInk' | 'lightPaper' | 'twilight';

/** 现场统计节点内的一条投票图表配置 */
export interface LiveVoteStatBlockConfig {
  contextNodeId: string;
  chartPreset: LiveChartPreset;
}

export interface LiveAnalyticsNodeData extends BaseNodeData, NodeTransitionOverride {
  classroomRecap?: import('./lesson').ClassroomRecap;
  title?: string;
  /** 页面主题（默认中国红·浅底） */
  themePreset?: LiveAnalyticsThemePreset;
  /** 词云排版 */
  wordCloudLayout?: WordCloudLayoutPreset;
  /** 要展示的 Context 节点投票统计（标题取对应节点 title） */
  voteStatBlocks?: LiveVoteStatBlockConfig[];
  advanceMode?: ImageAdvanceMode;
  autoAdvanceSeconds?: number;
  nextNodeId?: string;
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
  | MediaToggleBlockNodeData
  | AudioBlockNodeData
  | CommentNodeData
  | LiveAnalyticsNodeData;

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
  /** 现场互动（CloudBase）展示与弹幕 */
  liveSession?: LiveSessionSettings;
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

export const DEFAULT_HOTSPOT_STYLE: Required<
  Omit<HotspotStyle, 'hoverSound'> & { hoverSound: string }
> = {
  cornerRadius: 0.12,
  edgeSoftness: 0.35,
  hoverEffect: 'softGlow',
  hoverIntensity: 0.65,
  hoverTint: '#ffffff',
  hoverDelayMs: 0,
  showLabelOnHover: false,
  hoverCursor: 'pointer',
  hoverSound: '',
  hoverSoundVolume: 0.35,
  clickRipple: true,
  popOutSource: 'background',
  popOutImage: '',
  popOutVideo: '',
  popOutPreset: 'normal',
};

export const DEFAULT_HOTSPOT_PATH: HotspotPoint[] = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

export function createEmptyProject(name = '赤心画布项目'): FmvProject {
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
