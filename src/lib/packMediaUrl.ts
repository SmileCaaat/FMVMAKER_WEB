/** 打包独立播放器用的相对媒体 URL（index.html 同目录下的 Assets/…） */

export function normalizePackAssetPath(path: string): string | null {
  const trimmed = path.replace(/\\/g, '/').trim();
  if (!trimmed || trimmed === '.' || trimmed === './') return null;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return null;
  return trimmed.replace(/^\.?\//, '');
}

/** 转为相对 index.html 的 URL，适用于 file:// 与 http:// */
export function packMediaUrl(relativePath: string): string {
  const normalized = normalizePackAssetPath(relativePath);
  if (!normalized) return '';
  return `./${normalized.split('/').filter(Boolean).map(encodeURIComponent).join('/')}`;
}
