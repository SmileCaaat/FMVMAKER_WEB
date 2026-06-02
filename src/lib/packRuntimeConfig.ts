/** 编辑器打包 ZIP 时写入的运行时配置（可选） */
export interface PackRuntimeConfig {
  cloudbase?: {
    envId: string;
    region: string;
    accessKey: string;
  };
  audiencePublicUrl?: string;
  packedAt?: string;
}

export function loadPackRuntimeConfig(): PackRuntimeConfig | null {
  const el = document.getElementById('fmv-pack-config');
  if (!el?.textContent?.trim()) return null;
  try {
    return JSON.parse(el.textContent) as PackRuntimeConfig;
  } catch {
    return null;
  }
}

export function isPackLiveConfigured(config: PackRuntimeConfig | null): boolean {
  return Boolean(config?.cloudbase?.envId?.trim() && config?.cloudbase?.accessKey?.trim());
}
