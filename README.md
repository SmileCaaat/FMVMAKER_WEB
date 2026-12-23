# 赤心画布

思政互动叙事创作与课堂互动平台。在浏览器里把影像编排成分支剧情、叠加画面与音频，保存到本地文件夹，一键打包成可双击运行的离线播放器；课堂上学生扫码即可参与投票、弹幕与词云。

底层引擎代号 **FmvMaker Engine**（仓库名与 `project.fmvmaker.json` 格式保持不变）。

**不依赖 Unity / WebGL / 服务端** — 视频与配置均留在本机。

> **仓库状态**：`git clone` 后需自备 `.env.local`（CloudBase 现场互动配置，**不入库**），`npm install && npm run dev` 即可。详见 [个人仓库与多机同步](./docs/个人仓库与多机同步.md)。
>
> **克隆前请安装 [Git LFS](https://git-lfs.com/) 并执行 `git lfs install`。** 仓库通过 LFS 托管《伟大的转折》的湘江战役视频，以及湾区课的 PPT 原稿、逐步揭晓的原稿画面和澳门历史影像。已克隆的电脑可在仓库目录依次执行 `git lfs install` 和 `git lfs pull`。如果图片或视频只有一百多字节，说明还需要下载对应的 LFS 内容。

> **灵感来源**：本项目的概念与工作流灵感源自 [FireDragonGameStudio/FmvMaker](https://github.com/FireDragonGameStudio/FmvMaker)（Unity 版 FMV 编排工具）。Web 版并非该仓库的分支或官方移植，而是在浏览器 + 本地文件夹场景下的独立实现；节点类型、微动循环、选项分支等设计与其保持概念对齐。

[中文文档](./docs/README.md) · [使用指南](./docs/使用指南.md) · [JSON 规范](./docs/JSON规范.md)

[《伟大的转折》智慧课堂版使用说明](./Project/智慧课堂版使用说明.md) · 全程弹幕、两轮课堂投票与四渡赤水地图推演。工程位于 `Project/weidazhuanzhe-smart`，与原版共用同一份 Git LFS 视频对象。

**《久久为功 · 推动粤港澳大湾区建设》** 在「本地课程」中有两个独立工程。[教师原稿版](./Project/bay-area-original/课堂流程.md)按 34 页原稿讲授，含两轮手机互动。[全程版](./Project/bay-area-full/课堂流程.md)含 25 幕和七轮手机互动。两版均在开课后按 Q 加入课堂，扫码一次即可持续发弹幕、参与选路。两版只保留同一段 1966 年澳门历史影像。

只需要湾区课程的 LFS 文件时，可运行 `git lfs pull --include="Project/bay-area-original/**,Project/bay-area-full/**"`。在仓库根目录运行 `node scripts/bay-original/check-course.mjs` 和 `node scripts/bay-full/check-course.mjs` 可核对课件和媒体。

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

### 日常更新源代码

勿再从 GitHub 下载 ZIP。克隆仓库后双击 [`更新.bat`](./更新.bat)（需代理时：`更新.bat -- -Proxy http://127.0.0.1:7890`）。Linux / macOS 用 [`更新.sh`](./更新.sh)。详见 [个人仓库与多机同步](./docs/个人仓库与多机同步.md)。

### 方式二：命令行

```bash
git lfs install          # 必做：仓库含 LFS 托管的视频，见上方说明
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
| 本地课程 | 顶栏「本地课程」（顺序在「服务器课程」之前）· 直接列出仓库 `Project/` 下带 `project.fmvmaker.json` 的课程并打开（本地 `npm run dev` / `vite preview` 下可用） |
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

## 容器化部署（推荐交付形态）

一套镜像承载三个入口，一条命令起全部：

| 入口 | 路径 | 用途 |
|------|------|------|
| 编排端 + 课堂模式 | `/` | 教师做课、全屏放映 |
| 离线放映 | `/player/` | 教室电脑直接打开，不装任何环境 |
| 学生扫码页 | `/?audience=1&room=xxx` | 手机扫码参与投票、弹幕 |

```bash
cd deploy
./build-image.sh          # 出 amd64 + arm64 两份镜像
docker compose up -d      # 打开 http://localhost:8080
```

镜像里只有 nginx 与一份静态产物，约 60 MB；支持 `docker save` 成 tar.gz 走 U 盘离线交付，
可在 linux/amd64 与 linux/arm64（摩尔线程 ME21）上同源运行。

配置（CloudBase、观众地址）**不进镜像**，由容器启动时以环境变量注入，换教室不用重建镜像。

详见 [`deploy/README-Docker.md`](./deploy/README-Docker.md)。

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
