import { loadPackRuntimeConfig } from './packRuntimeConfig';

export interface CloudbaseRuntimeConfig {
  envId: string;
  region: string;
  accessKey?: string;
}

/** 编辑器 .env.local 或 ZIP 内 fmv-pack-config */
export function resolveCloudbaseConfig(): CloudbaseRuntimeConfig | null {
  const pack = loadPackRuntimeConfig();
  if (pack?.cloudbase?.envId?.trim()) {
    return {
      envId: pack.cloudbase.envId.trim(),
      region: pack.cloudbase.region?.trim() || 'ap-shanghai',
      accessKey: pack.cloudbase.accessKey?.trim() || undefined,
    };
  }
  const envId =
    typeof import.meta !== 'undefined' ? import.meta.env.VITE_CLOUDBASE_ENV_ID?.trim() : '';
  if (!envId) return null;
  return {
    envId,
    region:
      (typeof import.meta !== 'undefined' ? import.meta.env.VITE_CLOUDBASE_REGION?.trim() : '') ||
      'ap-shanghai',
    accessKey:
      typeof import.meta !== 'undefined'
        ? import.meta.env.VITE_CLOUDBASE_ACCESS_KEY?.trim() || undefined
        : undefined,
  };
}

export function resolveAudiencePublicBaseUrl(): string | null {
  const pack = loadPackRuntimeConfig();
  const raw = pack?.audiencePublicUrl?.trim();
  if (raw) {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return withProto.replace(/\/$/, '');
  }
  const envRaw =
    typeof import.meta !== 'undefined' ? import.meta.env.VITE_AUDIENCE_PUBLIC_URL?.trim() : '';
  if (!envRaw) return null;
  const withProto = /^https?:\/\//i.test(envRaw) ? envRaw : `https://${envRaw}`;
  return withProto.replace(/\/$/, '');
}
