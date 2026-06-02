import { isLocalhostHostname } from './networkUtils';

/** 已部署到公网的观众页根地址（CloudBase 静态托管等），勿以 / 结尾 */
export function getAudiencePublicBaseUrl(): string | null {
  const raw = import.meta.env.VITE_AUDIENCE_PUBLIC_URL?.trim();
  if (!raw) return null;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProto.replace(/\/$/, '');
}

export function hasAudiencePublicUrl(): boolean {
  return Boolean(getAudiencePublicBaseUrl());
}

/**
 * 生成观众加入链接。
 * 优先使用 VITE_AUDIENCE_PUBLIC_URL（公网，学生无需同一 WiFi）；
 * 未配置时退回当前页面 origin（仅本机/局域网调试）。
 */
export function buildAudienceJoinUrl(
  roomId: string,
  options?: { hostname?: string; port?: string },
): string {
  const publicBase = getAudiencePublicBaseUrl();
  if (publicBase && !options?.hostname) {
    const url = new URL(publicBase);
    url.search = '';
    url.searchParams.set('audience', '1');
    url.searchParams.set('room', roomId);
    return url.toString();
  }

  const url = new URL(window.location.href);
  if (options?.hostname) {
    url.hostname = options.hostname;
  }
  if (options?.port !== undefined) {
    url.port = options.port;
  }
  url.search = '';
  url.searchParams.set('audience', '1');
  url.searchParams.set('room', roomId);
  return url.toString();
}

/** 本机浏览器调试用的 localhost 链接 */
export function buildAudienceJoinUrlLocal(roomId: string): string {
  const url = new URL(window.location.href);
  if (!isLocalhostHostname(url.hostname)) {
    url.hostname = 'localhost';
  }
  url.search = '';
  url.searchParams.set('audience', '1');
  url.searchParams.set('room', roomId);
  return url.toString();
}
