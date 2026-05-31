export type FmvNodeType =
  | 'Start'
  | 'End'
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

export interface ButtonStyle {
  backgroundColor?: string;
  color?: string;
  borderRadius?: number;
  fontSize?: number;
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

export interface EndNodeData extends BaseNodeData {
  title?: string;
}

export interface VideoNodeData extends BaseNodeData {
  video?: string;
  idleLoopVideo?: string;
  isLooping?: boolean;
  nextNodeId?: string;
  givingItem?: string;
  neededItem?: string;
}

/** Full-screen static image page on the main flow (not an overlay block). */
export interface ImageNodeData extends BaseNodeData {
  image?: string;
  fit?: ImageFit;
  backgroundColor?: string;
  advanceMode?: ImageAdvanceMode;
  autoAdvanceSeconds?: number;
  nextNodeId?: string;
  kenBurns?: KenBurnsSettings;
  givingItem?: string;
  neededItem?: string;
}

export interface ImageContextNodeData extends BaseNodeData {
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

export interface VideoContextNodeData extends BaseNodeData {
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
}

export interface HotspotBlockNodeData extends BaseNodeData {
  label?: string;
  hotspotRect?: RectPercent;
  destinationNodeId?: string;
  neededItem?: string;
  givingItem?: string;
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
  buttonStylePresets?: ButtonStylePreset[];
  /** 项目默认按钮点击音效（VideoBlock 未单独配置时使用） */
  buttonClickSound?: string;
  /** 0–1，项目默认点击音效音量 */
  buttonClickSoundVolume?: number;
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
  };
}

export function createNodeId(type: FmvNodeType): string {
  return `node_${type.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
}
