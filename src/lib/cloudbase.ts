import cloudbaseSDK from '@cloudbase/js-sdk'

const envId = import.meta.env.VITE_CLOUDBASE_ENV_ID?.trim()
const region = import.meta.env.VITE_CLOUDBASE_REGION?.trim() || 'ap-shanghai'
const accessKey = import.meta.env.VITE_CLOUDBASE_ACCESS_KEY?.trim()

let appInstance: ReturnType<typeof cloudbaseSDK.init> | null = null

/** 是否已在 .env.local 中配置 CloudBase */
export function isCloudbaseConfigured(): boolean {
  return Boolean(envId)
}

export function getCloudbaseApp(): ReturnType<typeof cloudbaseSDK.init> {
  if (!envId) {
    throw new Error(
      'CloudBase 未配置：复制 .env.example 为 .env.local，填写 VITE_CLOUDBASE_ENV_ID 与 VITE_CLOUDBASE_ACCESS_KEY',
    )
  }
  if (!appInstance) {
    appInstance = cloudbaseSDK.init({
      env: envId,
      region,
      ...(accessKey ? { accessKey } : {}),
    })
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
