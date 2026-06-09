# FmvMaker Web

纯网页端互动影视（FMV）编排与预览工具。在浏览器里可视化搭建分支剧情、叠加画面与音频，保存到本地文件夹，并一键打包成可双击运行的 HTML 播放器。

**不依赖 Unity / WebGL / 服务端** — 视频与配置均留在本机。

> **个人私有仓库**：`git clone` 后已含 `.env.local`（CloudBase 现场互动），`npm install && npm run dev` 即可。详见 [个人仓库与多机同步](./docs/个人仓库与多机同步.md)。**请勿将仓库改为公开。**

> **灵感来源**：本项目的概念与工作流灵感源自 [FireDragonGameStudio/FmvMaker](https://github.com/FireDragonGameStudio/FmvMaker)（Unity 版 FMV 编排工具）。Web 版并非该仓库的分支或官方移植，而是在浏览器 + 本地文件夹场景下的独立实现；节点类型、微动循环、选项分支等设计与其保持概念对齐。

[中文文档](./docs/README.md) · [使用指南](./docs/使用指南.md) · [JSON 规范](./docs/JSON规范.md)

---

## 特性

| 类别 | 能力 |
|------|------|
| **项目** | 新建 / 打开 / 保存本地目录 · 导入 / 导出 JSON · 打包 ZIP 独立播放器 |
| **编排** | React Flow 节点画布 · 框选多选 · 拖线连接 · Comment 注释 · 撤销重做 |
| **节点** | Start / **End** / **Failed** / Video / VideoContext / **Image** / **ImageContext** / VideoBlock / **HotspotBlock** / ImageBlock / TextBlock |
| **子块** | VideoContext / **ImageContext** 内嵌选项、热区、立绘、字幕；Inspector 16:9 画面预览 |
| **图片页** | **Image** 全屏 CG · **Ken Burns** 缓慢缩放平移 · **ImageContext** 无视频分支 |
| **变量** | 项目级 **好感/分数** · 选项条件与增减 · **End 结算展示** |
| **转场** | **淡入淡出到黑** · **双图层叠化** · 节点级进入/离开覆盖 |
| **音频** | 节点内 **AudioBlock**（BGM/音效）· VideoBlock **点击音效** |
| **编辑** | 快捷键与右键菜单 · **F2** 重命名节点 · 按钮样式预设 · **Context 子块** 复制/粘贴/撤销 · **资源面板**（Content 浏览器） · **每 5 分钟自动保存**（已关联目录时） |
| **播放** | 主视频 · 微动循环 idle · 分支选项 · **热区点击**（形状/突出/Assets 媒体） · 图片/文字叠加 · **结局/失败终态页** · **预览内布局编辑** |
| **现场** | CloudBase 投票/弹幕 · 观众公网扫码 · **现场统计节点**（词云+图表） · 互动智慧课堂观众页 |

## 环境要求

| 用途 | 要求 |
|------|------|
| **开发 / 编辑器** | Node.js 20+ · Chrome 或 Edge 桌面版 |
| **打包后的 ZIP 播放器** | 仅需 Chrome / Edge，**无需 Node.js** |

> 完整功能（读写本地文件夹）依赖 [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API)，目前以 **Chrome / Edge 桌面版** 体验最佳。

## 快速开始

### 方式一：一键启动（Windows）

双击 [`启动.bat`](./启动.bat) — 无 Node 时自动下载到 `tools/node/`，并自动安装 `node_modules`，然后启动开发服务器。

### 方式一（Linux / ARM64）

```bash
git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git
cd FMVMAKER_WEB
git checkout linux
chmod +x 启动.sh
./启动.sh
```

无 Node 时会自动下载 **linux-arm64**（或 x64）便携版到 `tools/node/`，并 `npm ci` 后启动。详见 [LINUX 快速开始](./docs/LINUX快速开始.md)。

### 日常更新源代码

勿再从 GitHub 下载 ZIP。克隆仓库后双击 [`更新.bat`](./更新.bat)（需代理时：`更新.bat -- -Proxy http://127.0.0.1:7890`）。Linux / macOS 用 [`更新.sh`](./更新.sh)。详见 [个人仓库与多机同步](./docs/个人仓库与多机同步.md)。

### 方式二：命令行

```bash
git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git
cd FMVMAKER_WEB
npm install
npm run dev
```

浏览器打开 **http://localhost:5173**。仓库内已有 `.env.local`（现场互动配置）。通过顶栏 **新建项目** 或 **打开项目** 关联本地 FMV 资源目录。

## 项目目录结构

```text
MyFmvProject/
├── project.fmvmaker.json    # 节点、连线、配置
└── Assets/
    ├── video/               # 主视频、微动循环
    ├── image/               # 立绘、UI 图
    ├── text/                # 文本资源（可选）
    └── audio/               # BGM、音效、按钮点击音
```

示例 JSON 模板见 [`sample-project/`](./sample-project/)（需自行放入 mp4 等媒体文件）。

## 常用操作

| 操作 | 说明 |
|------|------|
| 启动预览 | 关联本地目录后，顶栏「启动预览」 |
| 打包分发 | 顶栏「打包项目」→ 下载 ZIP，**解压后双击 `index.html`** 即可播放 |
| 重命名节点 | 选中节点 → **F2** |
| 默认点击音 / 变量 / 转场 | 选中 **Start** 节点 → 属性面板配置 |
| 节点 BGM | 任意逻辑节点卡片底部 **+ 音频** |
| 预览布局编辑 | 预览 **VideoContext / ImageContext** 时 → **布局编辑** → 拖拽叠加层 · 保存后生效 |
| Context 子块撤销 | 节点视图选中子块后 **Delete** · **Ctrl+Z** 可恢复 |
| 管理 Assets 资源 | 画布下方 **资源面板** · 导入 / 拖入 · **Ctrl+C/V/X/Z** · **F2** 重命名 |

更多快捷键与 Inspector 说明见 [使用指南](./docs/使用指南.md)。

## 技术栈

React 19 · Vite 5 · TypeScript · [@xyflow/react](https://reactflow.dev/) · Zustand · HTML5 Video / Audio · File System Access API

## 构建

```bash
npm run build      # 编辑器 + 独立播放器模板
npm run preview    # 预览构建结果
```

## 与 Unity FmvMaker 的关系

本仓库的灵感与概念参考来自 **[FireDragonGameStudio/FmvMaker](https://github.com/FireDragonGameStudio/FmvMaker)**。感谢原作者在 Unity 生态中探索 FMV 节点编排的思路；Web 版由社区独立维护，与上述仓库无从属关系。

Web 版与 Unity 版在**节点类型、微动循环、选项分支**等概念上对齐，中间格式为 `project.fmvmaker.json`。详见 [项目概述](./docs/项目概述.md)。

## 文档

| 文档 | 内容 |
|------|------|
| [docs/README.md](./docs/README.md) | 文档索引 |
| [项目概述](./docs/项目概述.md) | 定位与能力清单 |
| [节点参考](./docs/节点参考.md) | 各节点字段说明 |
| [播放器逻辑](./docs/播放器逻辑.md) | 运行时行为 |
| [项目打包](./docs/项目打包.md) | ZIP 播放器说明 |

## 许可证

[MIT](./LICENSE)

## 作者

[SmileCaaat](https://github.com/SmileCaaat)
