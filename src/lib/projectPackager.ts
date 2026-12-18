import JSZip from 'jszip';
import type { FmvProject } from '../types/project';
import { PROJECT_FILE } from '../types/project';
import {
  analyzePackAssets,
  collectReferencedAssetPaths,
  filterAssetFilesByReference,
  type PackAssetAnalysis,
} from './assetReferences';
import { collectAllAssetFiles, type ProjectDirHandle } from './fileSystem';
import { loadPackRuntimeConfig } from './packRuntimeConfig';
import { getLesson } from '../types/lesson';

export type { PackAssetAnalysis };
export { analyzePackAssets };

export interface PackProjectOptions {
  /** 默认 true：只打入项目 JSON 中引用的 Assets 文件 */
  onlyReferenced?: boolean;
}

export interface PackProjectResult {
  blob: Blob;
  filename: string;
  assetCount: number;
  skippedAssetCount: number;
  savedBytes: number;
}

const TEMPLATE_FILES = ['player.js', 'player.css'] as const;

/** 打入 ZIP 的启动脚本（来自 public/pack-launcher/） */
const LAUNCHER_SCRIPT_FILES = ['player-server.ps1', '启动播放器.command', '启动播放器.sh'] as const;

const UNIX_EXECUTABLE_LAUNCHERS = new Set(['启动播放器.command', '启动播放器.sh']);

/** 纯 ASCII + CRLF，避免中文 Windows 下 cmd 乱码把 echo 当成命令执行 */
function buildStartPlayerBat(): string {
  return [
    '@echo off',
    'cd /d "%~dp0"',
    'title FmvMaker Player',
    'echo.',
    'echo Starting player, please wait...',
    'echo Browser will open automatically.',
    'echo Close this window to stop playback.',
    'echo.',
    '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0player-server.ps1"',
    'if errorlevel 1 goto failed',
    'exit /b 0',
    '',
    ':failed',
    'echo.',
    'echo Could not start. Right-click the launcher bat file, Run as administrator.',
    'echo.',
    'pause',
    'exit /b 1',
    '',
  ].join('\r\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeFilename(name: string): string {
  // The Windows filename rules exclude ASCII control characters.
  // eslint-disable-next-line no-control-regex
  const cleaned = name.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  return cleaned || 'FmvProject';
}

function buildPackRuntimeConfigJson(): string | null {
  // 容器化部署时构建期不烘焙 .env（避免密钥变成 dist 里的 JS 字面量），
  // 配置只在容器启动时注入成 #fmv-pack-config。
  // 所以这里必须回落到运行时配置，否则容器里导出的离线包会丢掉 CloudBase 配置：
  // 大屏能放映，但扫码投票、弹幕、统计全部失效，而且现场极难排查。
  const rt = loadPackRuntimeConfig();
  const envId = import.meta.env.VITE_CLOUDBASE_ENV_ID?.trim() || rt?.cloudbase?.envId?.trim();
  const accessKey = import.meta.env.VITE_CLOUDBASE_ACCESS_KEY?.trim() || rt?.cloudbase?.accessKey?.trim();
  const region =
    import.meta.env.VITE_CLOUDBASE_REGION?.trim() || rt?.cloudbase?.region?.trim() || 'ap-shanghai';
  const audiencePublicUrl =
    import.meta.env.VITE_AUDIENCE_PUBLIC_URL?.trim() || rt?.audiencePublicUrl?.trim();
  if (!envId && !accessKey && !audiencePublicUrl) return null;
  const config = {
    ...(envId && accessKey ? { cloudbase: { envId, region, accessKey } } : {}),
    ...(audiencePublicUrl ? { audiencePublicUrl } : {}),
    packedAt: new Date().toISOString(),
  };
  return JSON.stringify(config).replace(/<\//g, '<\\/');
}

function buildIndexHtml(project: FmvProject): string {
  const title = escapeHtml(project.projectName || 'FmvMaker');
  const json = JSON.stringify(project).replace(/<\//g, '<\\/');
  const packConfig = buildPackRuntimeConfigJson();
  const packConfigScript = packConfig
    ? `\n    <script id="fmv-pack-config" type="application/json">${packConfig}</script>`
    : '';
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="stylesheet" href="./player.css" />
  </head>
  <body>
    <div id="app">
      <div class="player-stage">
        <div class="player-media-stack">
          <div id="media-layer-a" class="player-media-layer">
            <video class="player-layer-video" playsinline hidden></video>
            <img class="player-layer-image player-page-image" alt="" hidden />
          </div>
          <div id="media-layer-b" class="player-media-layer">
            <video class="player-layer-video" playsinline hidden></video>
            <img class="player-layer-image player-page-image" alt="" hidden />
          </div>
        </div>
        <div id="transition-overlay" class="transition-fade-overlay"></div>
        <div class="player-overlay-viewport">
          <div id="overlay-frame" class="player-overlay-frame">
            <div id="overlay" class="overlay-layer"></div>
          </div>
        </div>
        <div id="failed-panel" class="failed-panel terminal-panel" hidden></div>
        <div id="end-panel" class="end-panel terminal-panel" hidden></div>
      </div>
      <div id="status" class="player-status">加载中…</div>
      <div id="pack-live-root" class="pack-live-root"></div>
      <button type="button" id="teacher-panel-fab" class="teacher-panel-fab" hidden>教师</button>
      <aside id="teacher-panel" class="teacher-panel" hidden aria-label="教师控制">
        <div class="teacher-panel-header">
          <strong>教师控制</strong>
          <button type="button" class="teacher-panel-btn teacher-panel-btn--ghost" data-action="hide">隐藏</button>
        </div>
        <p class="teacher-panel-pos" data-field="flow-pos">主流程：—</p>
        <div class="teacher-panel-actions">
          <button type="button" class="teacher-panel-btn" data-action="prev">后退</button>
          <button type="button" class="teacher-panel-btn" data-action="next">前进</button>
          <button type="button" class="teacher-panel-btn" data-action="replay">重播</button>
        </div>
        <div class="teacher-panel-jump">
          <select data-field="jump" aria-label="跳转到节点"></select>
          <button type="button" class="teacher-panel-btn" data-action="jump">跳转</button>
        </div>
        <section class="teacher-panel-live-section" aria-label="现场互动">
          <p class="teacher-panel-section-title">现场互动</p>
          <div id="teacher-panel-live-mount"></div>
        </section>
      </aside>
    </div>
    <script id="fmv-project-data" type="application/json">${json}</script>${packConfigScript}
    <script>window.process=window.process||{env:{NODE_ENV:'production',IS_MP_BUILD:''}};</script>
    <script src="./player.js"></script>
  </body>
</html>
`;
}

const USER_GUIDE = `FmvMaker 课程播放包 — 使用说明
================================

【上课播放 — 推荐】（支持现场投票、弹幕、二维码）
  1. 把压缩包完整解压到一个文件夹（不要直接在压缩包里打开文件）
  2. Windows：双击「启动播放器.bat」或「StartPlayer.bat」
     Mac：双击「启动播放器.command」
     Linux：终端执行 chmod +x 启动播放器.sh && ./启动播放器.sh
  3. 浏览器会自动打开；右侧「教师控制」里可点「开启现场」

【只看剧情、不用现场互动】
  可双击 index.html，用 Chrome 或 Edge 打开

【结束播放】
  关掉启动时出现的黑色窗口即可

【常见问题】
  · 现场互动连不上：不要用双击 index.html，请用对应系统的启动脚本（见上）
  · Linux 未找到 Python：sudo apt install python3（或确保 python3 在 PATH）
  · 提示端口占用：关掉之前启动播放器时留下的黑色窗口；脚本会自动换其他端口
  · 视频不自动播放：在页面上点一下即可
  · 浏览器：请用 Chrome 或 Edge
`;

const README = `FmvMaker 独立播放器包
====================

请先阅读「使用说明.txt」。

目录说明：
- 启动播放器.bat / StartPlayer.bat   Windows 一键启动（推荐）
- 启动播放器.command     macOS 一键启动
- 启动播放器.sh          Linux（需 python3，首次 chmod +x）
- index.html               仅观看时可双击打开
- project.fmvmaker.json    项目数据（备份）
- player.js / player.css   播放器程序
- Assets/                  视频、图片、音频等资源
`;

async function loadTemplateFile(name: string): Promise<string> {
  const response = await fetch(`/pack-template/${name}`);
  if (!response.ok) {
    throw new Error(`缺少播放器模板「${name}」。请在项目根目录执行: npm run build:player`);
  }
  return response.text();
}

async function loadLauncherFile(name: string): Promise<string> {
  const response = await fetch(`/pack-launcher/${encodeURIComponent(name)}`);
  if (!response.ok) {
    throw new Error(`缺少启动脚本「${name}」。请确认 public/pack-launcher/ 目录完整`);
  }
  return response.text();
}

export async function packProjectToZip(
  project: FmvProject,
  dirHandle: ProjectDirHandle,
  options: PackProjectOptions = {},
): Promise<PackProjectResult> {
  const zip = new JSZip();
  const projectJson = JSON.stringify(project, null, 2);
  if (project.nodes.some(node=>getLesson(node)?.kind==='campaign')) {
    for (const name of ['MapStage-LICENSE.txt','MAPS.txt']) {
      const file=await fetch('/lesson-maps/'+name);
      if (!file.ok || file.headers.get('content-type')?.includes('text/html')) throw new Error('地图授权文件缺失 '+name);
      zip.file('lesson-maps/'+name,await file.text());
    }
  }

  zip.file('index.html', buildIndexHtml(project));
  zip.file(PROJECT_FILE, projectJson);
  zip.file('使用说明.txt', USER_GUIDE);
  zip.file('README.txt', README);

  zip.file('启动播放器.bat', buildStartPlayerBat());
  zip.file('StartPlayer.bat', buildStartPlayerBat());

  for (const name of LAUNCHER_SCRIPT_FILES) {
    const content = await loadLauncherFile(name);
    zip.file(
      name,
      content,
      UNIX_EXECUTABLE_LAUNCHERS.has(name) ? { unixPermissions: 0o755 } : undefined,
    );
  }

  for (const name of TEMPLATE_FILES) {
    const content = await loadTemplateFile(name);
    zip.file(name, content);
  }

  const allAssetFiles = await collectAllAssetFiles(dirHandle);
  const analysis = analyzePackAssets(project, allAssetFiles);
  const onlyReferenced = options.onlyReferenced !== false;
  const assetFiles = onlyReferenced
    ? filterAssetFilesByReference(allAssetFiles, collectReferencedAssetPaths(project))
    : allAssetFiles;

  for (const [path, file] of assetFiles) {
    zip.file(path, file, /\.(mp4|webm|mov|mp3|m4a|webp|png|jpe?g)$/i.test(path) ? {compression:'STORE'} : undefined);
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = `${sanitizeFilename(project.projectName)}.fmvmaker.zip`;
  return {
    blob,
    filename,
    assetCount: assetFiles.size,
    skippedAssetCount: onlyReferenced ? analysis.unreferenced.length : 0,
    savedBytes: onlyReferenced ? analysis.unreferencedBytes : 0,
  };
}

export function downloadPackBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
