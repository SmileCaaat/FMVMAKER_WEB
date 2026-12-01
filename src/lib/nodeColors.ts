import type { FmvNodeType } from '../types/project';

/**
 * 节点类型配色 · 「展馆米金」体系
 * ------------------------------------------------------------
 * 原则：全部降饱和，融进米黄纸面，不要彩虹。
 *   红 = 叙事主干（视频 / 结局 / 失败）
 *   金 = 图页与现场统计（静态画面、数据看板）
 *   墨 = 文字与批注（辅助信息）
 *   黛青 = 唯一的冷色，只留给「媒体切换」，一眼可辨
 * 改色前请同步更新 styles/theme-redwhite.css 里的 --rw-* 变量。
 */
export const NODE_COLORS: Record<FmvNodeType, string> = {
  Start: '#2f6b4f', // 墨绿：启程，保留「通行」语义
  End: '#9e1b2a', // 正红：结局
  Failed: '#5e0c16', // 暗红：失败比结局更沉
  Video: '#9e1b2a', // 绛红：主干影像
  VideoContext: '#7a1220', // 深绛：附加上下文
  Image: '#c0983f', // 描金：静态图页
  ImageContext: '#9a7638', // 深金：图页上下文
  VideoBlock: '#b4562f', // 赭朱：叠加视频块
  ImageBlock: '#8a6a43', // 褐金：叠加图块
  TextBlock: '#6b564a', // 暖墨：文字块
  HotspotBlock: '#c0842f', // 橙金：热区，可点的东西最亮
  MediaToggleBlock: '#3b6b6b', // 黛青：唯一冷色，专用于「切换」
  Comment: '#9c8878', // 灰褐：批注
  LiveAnalytics: '#a67c22', // 深金：现场统计
};

export function getNodeColor(type: string | undefined): string {
  if (!type) return '#9c8878';
  return NODE_COLORS[type as FmvNodeType] ?? '#9c8878';
}

/** Offset so a newly created node is centered near the drop point. */
export const NEW_NODE_DROP_OFFSET = { x: 100, y: 48 };
