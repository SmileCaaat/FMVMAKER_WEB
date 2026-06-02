/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** CloudBase 环境 ID，如 fmvmaker-live-d5gy1uf6s5648b636 */
  readonly VITE_CLOUDBASE_ENV_ID?: string
  /** 地域，上海填 ap-shanghai（默认） */
  readonly VITE_CLOUDBASE_REGION?: string
  /** 控制台「API Key」中的 Publishable Key（可暴露在前端） */
  readonly VITE_CLOUDBASE_ACCESS_KEY?: string
  /** 已部署的观众页公网根地址（CloudBase 静态托管） */
  readonly VITE_AUDIENCE_PUBLIC_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
