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
  const packConfig = project.liveSession?.localBoardOnly ? null : buildPackRuntimeConfigJson();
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

const BAY_JOIN_GUIDE = `手机互动与全程弹幕
1. 开课后按 Q，选择“开启 CloudBase 课堂”。学生只扫一次，保留页面，后续题目自动出现。手机可以用流量。遇到腾讯云页面访问提示，倒计时结束后点“确定访问”。
2. 弹幕直接上屏，作品由老师选取后展示。暂停提交时仍可发弹幕。迟到的同学按 Q 再看同一张学生码。
3. 进入路线地图后，手机先收到“要素”。在大屏下方“手机选项”依次点“入口”“市场”，学生每次在原页面点选。三项齐全就是一条路线。若手机已同时显示三组，直接选完提交。
4. 点“教师选稿”再点“电脑选稿”，在独立窗口选一份展示或两份对照。投影时建议用扩展屏，避免让学生看到待选作品。也可以在允许互访的同一局域网配对教师手机，私下选稿或翻页。
5. 如需离线互动，请在开课时选“仅用局域网”。学生手机与授课电脑须在同一个允许互访的网络。没有可用网络时可在大屏直接演示。
6. 课末按 M，可导出人数和选项分布。点“结束互动”并确认，关闭课堂并清除本机选稿与统计。云端记录按 CloudBase 设置管理。`;

const VOYAGE_GUIDE = `久久为功 · 推动粤港澳大湾区建设（全程版）

完整解压，再双击“启动互动课堂.bat”，上课时请保持启动窗口开启。
Windows 便携版无需另装软件。自行从画布导出且包内没有 runtime/node.exe 时，需预先安装 Node.js 20 或更高版本。
只做本机演示时，可用 Chrome 或 Edge 打开 index.html。影片和地图在本机，手机互动须运行启动程序。

用方向键或翻页笔前进、后退，按 M 打开目录，H 看讲课提示，Esc 返回。提示会出现在投影上。
全课仅有一段视频。第 3 幕相册第 4 张“1966 年的澳门”揭晓后，点“播放视频”观看约 5 分钟的澳门“一二三”事件影像。相册内也可按 V，空格暂停或继续，Esc 回原处。

全课共七轮手机互动。进入对应场景即换题。“同伴访谈”可按 Q，在“手机选项”依次切换“方向”和“下一步”。
${BAY_JOIN_GUIDE}

战略支点
点“进入湾区”，让学生先说出自己的路线。没有手机也可以在大屏点选或点“看一条示例”。
鼠标移至金色莲花，观察花瓣与制度、通关、标准、货币四个词。点莲花或“看湾区协作”再展开协作示例。
点“追问堵点”，看原话后回到湾区。点选堵点，观察要素受阻，再讨论怎样破局、如何疏通。

地理数据与授权见同目录“地图资料.txt”。`;

const ATLAS_NOTES = `

第 16 页开放方向图
曲线仅表示联系方向，并非具体运输线路。线宽和点位大小不代表流量或经济规模。
Made with Natural Earth. 1:50m physical data, land and lakes.
https://www.naturalearthdata.com/downloads/50m-physical-vectors/
Terrain Tiles was accessed on 2026-12-23 from https://registry.opendata.aws/terrain-tiles/
Mapzen Terrain Tiles, via the AWS Open Data Registry. https://github.com/tilezen/joerd/blob/master/docs/attribution.md
Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration.
United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736.
Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017.
Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich.
Canada terrain data contains information licensed under the Open Government Licence – Canada.
Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers.
Mexico terrain data source INEGI, Continental relief, 2016.
New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved).
Norway terrain data © Kartverket.
United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved.
`;

const ORIGINAL_GUIDE = `久久为功 · 推动粤港澳大湾区建设（教师原稿版）

请先完整解压，双击“启动互动课堂.bat”。上课期间保留启动窗口。
Windows 便携版已附运行环境。自行导出时，若没有 runtime/node.exe，请先安装 Node.js 20 或更高版本。
仅在电脑演示时，也可用 Edge 或 Chrome 打开 index.html。手机互动需要运行启动程序。

放映
在原稿页点画面、按方向键或使用翻页笔，逐步显示内容。鼠标移至下方可见导航。
按 M 打开目录，按 H 看提示，按 Esc 关闭浮层。互动页可按 P 对照原稿，再按 P 返回，选择会保留。

第 6 页 · 1966 年澳门“一二三”事件影像（全课唯一视频，约 5 分钟）
先点一下，显示右侧的结论。点左下角“播放视频”，按空格暂停或继续，左右键快进或快退。
点“回到课堂”或按 Esc 回到第 6 页，再向右翻到第 7 页。按 V 可以重放。也可直接点“下一页”跳过。

第 11–13 页 · 战略支点
第 10 页提出“如何理解”后，向右进入地图。选择要素、入口和市场，或点“看一条示例”。
鼠标移至金色莲花，花瓣会展开并浮现制度、通关、标准、货币。点莲花或“看湾区协作”看协作示例。再点“追问堵点”，看第 12 页的原话，回到同一条路线。
切换制度、标准、通关、货币，观察要素停在哪里。讨论如何破局，回到引文，再试着疏通。下一页是第 14 页黄金交易。

第 16 页 · 向西开放与向海开放
先显示新疆，再显示粤港澳大湾区。点图放大，两图都出现后可用左右键切换。按 Esc 返回本页，再翻一步揭示结论。
单独使用图片时，可从 Assets/image 目录取用“新疆向西开放.png”和“湾区向海开放.png”。

第 22–28 页 · 四大平台和交通
匹配项目与合作平台，查看跨海大桥、高铁、深中通道、城际接驳、车辆跨境和口岸查验。
可按需启动三维巡览。继续翻页，回到第 29 页规则机制。

本版共两轮手机互动，分别为路线点选和破局讨论。
${BAY_JOIN_GUIDE}

地理数据与授权见同目录“地图资料.txt”。`;

const BOARD_GUIDE = `赤心画布 · 互动课堂

完整解压文件夹后，Windows 双击「启动互动课堂.bat」，保持启动窗口开启。
如包中没有 runtime/node.exe，请先安装 Node.js 20 或更高版本。
macOS 和 Linux 安装 Node.js 后运行「启动播放器.command」或「启动播放器.sh」。
只用本机演示可以用 Chrome 或 Edge 打开 index.html。

1. 电脑和手机接入同一允许互访的局域网。选择“邀请学生”，确认二维码下方是授课电脑当前的网络地址。
2. 老师也扫同一个码，点手机底部“教师配对”，在电脑的“教师选稿”中输入自己手机的六位码。
3. 学生依次点选要素、湾区入口、目标市场，理由选填，点“提交给老师”。
4. 老师选一条路线确认上屏，或选两条对照上屏。点“湾区熔炉”看协作过程，点“看全湾汇流”看不同要素汇合、分流。
5. 依次点“追问堵点”“看原话”“回到湾区熔炉”。切换四个堵点，观察上游排队和下游停流。点“模拟疏通”放行，再点“追问破局”继续看原话。
6. 讨论结束后点“教师选稿”再结束本轮。退出课堂时关闭启动窗口。
如校园无线网络禁止设备互访，可改用允许互访的课堂热点，也可以在大屏点选演示。

地图数据来源与授权见同目录的「地图资料.txt」。`;

async function loadTemplateFile(name: string): Promise<string> {
  const response = await fetch(`/pack-template/${name}`);
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`缺少播放器模板「${name}」。请在项目根目录执行: npm run build:player`);
  }
  return response.text();
}

async function loadLauncherFile(name: string): Promise<string> {
  const response = await fetch(`/pack-launcher/${encodeURIComponent(name)}`);
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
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
  const lessons = project.nodes.map(getLesson);
  const hasBoard = lessons.some(item => item?.kind === 'flowBoard'||item?.voyage?.activity);
  const boardGuide = lessons.some(item=>item?.kind==='bayVoyage'&&item.mode==='original')
    ?ORIGINAL_GUIDE:lessons.some(item=>item?.voyage)?VOYAGE_GUIDE:BOARD_GUIDE;
  const relief = hasBoard || lessons.some(item => item?.kind === 'bayAtlas' && item.mode === 'transit');
  if (relief) {
    zip.file('bay-scene.js', await loadTemplateFile('bay-scene.js'));
    const notes=await loadLauncherFile('bay-notes.txt');
    zip.file('地图资料.txt', lessons.some(item=>item?.voyage?.atlas) ? notes+ATLAS_NOTES : notes);
    zip.file('three-LICENSE.txt', await loadLauncherFile('three-LICENSE.txt'));
  }
  if (hasBoard) {
    for (const name of ['board.js','board.css']) zip.file(name, await loadTemplateFile(name));
    zip.file('flow-server.mjs', await loadLauncherFile('flow-server.mjs'));
    const bat = (await loadLauncherFile('start-board.bat')).replace(/\r?\n/g,'\r\n');
    const unix = (await loadLauncherFile('start-board.sh')).replace(/\r\n/g,'\n');
    zip.file('启动互动课堂.bat', bat);
    zip.file('StartBoard.sh', unix, { unixPermissions: 0o755 });
    if (project.liveSession?.localBoardOnly||project.liveSession?.cloudBoard) {
      zip.file('使用说明.txt', boardGuide);
      for (const name of ['启动播放器.bat','StartPlayer.bat']) zip.file(name,bat);
      for (const name of UNIX_EXECUTABLE_LAUNCHERS) zip.file(name,unix,{ unixPermissions: 0o755 });
    } else zip.file('互动课堂说明.txt', boardGuide);
  }
  if (!hasBoard || (!project.liveSession?.localBoardOnly&&!project.liveSession?.cloudBoard)) {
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
