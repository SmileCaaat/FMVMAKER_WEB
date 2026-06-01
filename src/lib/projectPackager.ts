import JSZip from 'jszip';
import type { FmvProject } from '../types/project';
import { PROJECT_FILE } from '../types/project';
import { collectAllAssetFiles, type ProjectDirHandle } from './fileSystem';

const TEMPLATE_FILES = ['player.js', 'player.css'] as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeFilename(name: string): string {
  const cleaned = name.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  return cleaned || 'FmvProject';
}

function buildIndexHtml(project: FmvProject): string {
  const title = escapeHtml(project.projectName || 'FmvMaker');
  const json = JSON.stringify(project).replace(/<\//g, '<\\/');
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
    </div>
    <script id="fmv-project-data" type="application/json">${json}</script>
    <script src="./player.js"></script>
  </body>
</html>
`;
}

const README = `FmvMaker 独立播放器包
====================

使用方法：
1. 将整个 ZIP **完整解压** 到任意文件夹（不要直接在压缩包内打开 index.html）
2. 双击 **index.html**，用 Chrome / Edge 打开即可播放
3. 无需 Node.js、Python 或任何安装步骤

目录说明：
- index.html               播放器入口
- project.fmvmaker.json    项目数据（备份）
- player.js / player.css   播放器程序
- Assets/video/            视频文件
- Assets/image/            图片文件
- Assets/text/             文本资源
- Assets/audio/            音频文件

说明：
- 推荐使用 Chrome / Edge 桌面浏览器
- 首次播放若被浏览器拦截，点击页面即可开始
- 媒体路径请使用 Assets/ 开头的相对路径（如 Assets/video/intro.mp4）
`;

async function loadTemplateFile(name: string): Promise<string> {
  const response = await fetch(`/pack-template/${name}`);
  if (!response.ok) {
    throw new Error(`缺少播放器模板「${name}」。请在项目根目录执行: npm run build:player`);
  }
  return response.text();
}

export async function packProjectToZip(
  project: FmvProject,
  dirHandle: ProjectDirHandle,
): Promise<{ blob: Blob; filename: string }> {
  for (const name of TEMPLATE_FILES) {
    await loadTemplateFile(name);
  }

  const zip = new JSZip();
  const projectJson = JSON.stringify(project, null, 2);

  zip.file('index.html', buildIndexHtml(project));
  zip.file(PROJECT_FILE, projectJson);
  zip.file('README.txt', README);

  for (const name of TEMPLATE_FILES) {
    const content = await loadTemplateFile(name);
    zip.file(name, content);
  }

  const assetFiles = await collectAllAssetFiles(dirHandle);
  for (const [path, file] of assetFiles) {
    zip.file(path, file);
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = `${sanitizeFilename(project.projectName)}.fmvmaker.zip`;
  return { blob, filename };
}

export function downloadPackBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
