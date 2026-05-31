/** Inspector 与播放器 overlay 共用的 16:9 参考坐标系 */
export const OVERLAY_REFERENCE_HEIGHT = 720;
export const OVERLAY_ASPECT = 16 / 9;

export function scaleOverlayFontSize(fontSize: number, frameHeight: number): number {
  return Math.max(8, (fontSize / OVERLAY_REFERENCE_HEIGHT) * frameHeight);
}
