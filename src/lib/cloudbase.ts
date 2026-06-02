import cloudbaseSDK from '@cloudbase/js-sdk'
import { resolveCloudbaseConfig } from './cloudbaseRuntime'
import { loadPackRuntimeConfig } from './packRuntimeConfig'

let appInstance: ReturnType<typeof cloudbaseSDK.init> | null = null
let appConfigKey: string | null = null

/** 是否已配置 CloudBase（编辑器 .env.local 或 ZIP 内 fmv-pack-config） */
export function isCloudbaseConfigured(): boolean {
  const cfg = resolveCloudbaseConfig()
  if (!cfg?.envId) return false
  const pack = loadPackRuntimeConfig()
  if (pack !== null) {
    return Boolean(cfg.accessKey?.trim())
  }
  return true
}

export function getCloudbaseApp(): ReturnType<typeof cloudbaseSDK.init> {
  const cfg = resolveCloudbaseConfig()
  if (!cfg?.envId) {
    throw new Error(
      'CloudBase 未配置：编辑器请填写 .env.local；独立包请在编辑器中打包（会写入 fmv-pack-config）',
    )
  }
  const key = `${cfg.envId}:${cfg.region}:${cfg.accessKey ?? ''}`
  if (!appInstance || appConfigKey !== key) {
    appInstance = cloudbaseSDK.init({
      env: cfg.envId,
      region: cfg.region,
      ...(cfg.accessKey ? { accessKey: cfg.accessKey } : {}),
    })
    appConfigKey = key
  }
  return appInstance
}

/** 匿名登录（集合 READONLY 权限下读写前必须调用） */
export async function ensureCloudbaseAuth() {
  const auth = getCloudbaseApp().auth()
  const loginState = await auth.getLoginState()
  if (!loginState) {
    await auth.signInAnonymously()
  }
  return auth
}

export function getCloudbaseDb() {
  return getCloudbaseApp().database()
}
