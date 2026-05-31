export type FmvNodeType =
  | 'Start'
  | 'End'
  | 'Video'
  | 'VideoContext'
  | 'VideoBlock'
  | 'ImageBlock'
  | 'TextBlock'
  | 'Comment';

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

export interface VideoContextNodeData extends BaseNodeData {
  video?: string;
  idleLoopVideo?: string;
  isLooping?: boolean;
  neededItem?: string;
  /** Editor-only: blocks embedded in VideoContext (expanded to flat nodes on save) */
  blocks?: ContextEmbeddedBlock[];
}

export type ContextBlockType = 'VideoBlock' | 'ImageBlock' | 'TextBlock';

export interface ContextEmbeddedBlock {
  id: string;
  type: ContextBlockType;
  data: VideoBlockNodeData | ImageBlockNodeData | TextBlockNodeData;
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
  | VideoBlockNodeData
  | ImageBlockNodeData
  | TextBlockNodeData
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
