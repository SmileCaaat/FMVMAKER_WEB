import type {
  FmvNodeType,
  ImageContextNodeData,
  NodeTransitionOverride,
  VideoContextNodeData,
} from '../types/project';

type ContextNodeType = 'VideoContext' | 'ImageContext';
type ContextNodeData = (VideoContextNodeData | ImageContextNodeData) & Record<string, unknown>;

const TRANSITION_KEYS: (keyof NodeTransitionOverride)[] = [
  'enterTransitionMode',
  'enterTransitionMs',
  'exitTransitionMode',
  'exitTransitionMs',
];

export function canConvertContextNode(type: FmvNodeType | string | undefined): type is ContextNodeType {
  return type === 'VideoContext' || type === 'ImageContext';
}

export function getContextConversionTarget(
  type: FmvNodeType | string | undefined,
): ContextNodeType | null {
  if (type === 'VideoContext') return 'ImageContext';
  if (type === 'ImageContext') return 'VideoContext';
  return null;
}

export function getContextConversionLabel(target: ContextNodeType): string {
  return target === 'ImageContext' ? '图片上下文' : '视频上下文';
}

function pickTransitionFields(data: ContextNodeData): NodeTransitionOverride {
  const result: NodeTransitionOverride = {};
  for (const key of TRANSITION_KEYS) {
    const value = data[key];
    if (value !== undefined) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

function maybeSwapDefaultTitle(fromType: ContextNodeType, title: string | undefined): string | undefined {
  if (fromType === 'VideoContext' && title === '视频上下文') {
    return '图片上下文';
  }
  if (fromType === 'ImageContext' && title === '图片上下文') {
    return '视频上下文';
  }
  return title;
}

/** VideoContext ↔ ImageContext：保留子块、音频、转场与门控，主媒体字段按类型映射 */
export function convertContextNodeData(
  fromType: ContextNodeType,
  raw: ContextNodeData,
): VideoContextNodeData | ImageContextNodeData {
  const title = maybeSwapDefaultTitle(fromType, raw.title);
  const shared = {
    title,
    neededItem: raw.neededItem,
    blocks: raw.blocks ? structuredClone(raw.blocks) : [],
    audioBlocks: raw.audioBlocks ? structuredClone(raw.audioBlocks) : undefined,
    ...pickTransitionFields(raw),
  };

  if (fromType === 'VideoContext') {
    const video = raw as VideoContextNodeData;
    return {
      ...shared,
      image: video.video ?? '',
      fit: 'cover',
      backgroundColor: '#000000',
      advanceMode: 'click',
      autoAdvanceSeconds: 3,
    };
  }

  const image = raw as ImageContextNodeData;
  return {
    ...shared,
    video: image.image ?? '',
    idleLoopVideo: '',
    idleLoopMode: 'loop',
    isLooping: false,
  };
}
