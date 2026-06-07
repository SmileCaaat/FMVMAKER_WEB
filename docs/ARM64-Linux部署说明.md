# ARM64 Linux 部署说明

本文说明 FmvMaker Web 在 **ARM64 架构 Linux**（如树莓派 4/5、Apple Silicon 上的 Linux 虚拟机、鲲鹏/飞腾开发板、AWS Graviton 等）上运行时需要了解的事项。

> **结论先行**：应用源码本身与 CPU 架构无关，**一般不需要改代码**。主要关注 Node 环境、浏览器能力，以及「开发机」与「静态部署」两种使用方式的区别。

---

## 1. 架构分层：什么跑在哪里

| 层级 | 运行环境 | 与 ARM64 的关系 |
|------|----------|-----------------|
| **编辑器 / 播放器 UI** | 浏览器（Chrome / Chromium / Edge） | 纯前端静态资源，与 CPU 无关 |
| **本地文件夹读写** | 浏览器 File System Access API | 取决于浏览器是否支持，与 CPU 无关 |
| **视频 / 图片播放** | 浏览器 HTML5 `<video>` / `<img>` | 取决于浏览器编解码能力 |
| **开发服务器** | Node.js + Vite（`npm run dev`） | 需在 ARM64 Linux 上安装 **ARM64 版 Node**，并在本机 `npm install` |
| **生产静态文件** | Nginx / Caddy / `vite preview` 等 | `dist/` 为纯静态文件，任意平台均可托管 |

本项目的业务逻辑全部在浏览器中执行；Node.js 仅用于 **开发构建**，不参与运行时。

---

## 2. 当前代码的平台假设（无需修改）

经梳理，现有实现 **没有 Windows 或 x86 专用逻辑**：

- 资源路径统一使用正斜杠 `videos/foo.mp4`，与 Linux 兼容
- 本地读写依赖 `showDirectoryPicker()`，不依赖操作系统 API
- 无 Electron、无原生 Node 扩展、无 `.bat` / PowerShell 调用
- 依赖均为跨平台 npm 包；Vite 使用的 esbuild 已包含 `@esbuild/linux-arm64` 可选包

**平台启动脚本：**

| 文件 | 平台 |
|------|------|
| `启动.bat` | Windows 编辑器一键启动 |
| `启动.sh` | **Linux / macOS 编辑器**（`linux` 分支；ARM64 自动下载 Node） |
| `启动播放器.sh` | 打包 ZIP 课堂播放（需 **Python 3**） |
| `启动播放器.command` | macOS 打包播放（Linux 请用 `.sh`） |

---

## 3. 两种典型使用场景

### 场景 A：在 ARM64 Linux 上开发 / 调试

适用于在本机改代码、热更新调试。

**环境要求：**

- Node.js **20.x LTS** 或 **22.x**（ARM64 构建）
- 推荐浏览器：**Google Chrome**、**Chromium** 或 **Microsoft Edge**（Linux 桌面版）

**推荐（一键）：**

```bash
git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git
cd FMVMAKER_WEB
git checkout linux

chmod +x 启动.sh
./启动.sh
```

`启动.sh` 会检测 **linux-arm64**，无 Node 时自动下载便携版到 `tools/node/`，并执行 `npm ci` 安装依赖后启动 `http://localhost:5173`。详见 [LINUX快速开始.md](./LINUX快速开始.md)。

**手动步骤（等价）：**

```bash
cd /path/to/FMVMAKER_WEB

# 切勿从 Windows 复制 node_modules，必须在 ARM64 Linux 上重新安装
npm install

# 开发模式（默认 http://localhost:5173）
npm run dev

# 或生产构建 + 本地预览
npm run build
npm run preview
```

**注意：**

1. 若从 Windows 拷贝整个项目，请 **删除 `node_modules/` 后重新 `npm install`**，否则 esbuild / rollup 等原生二进制可能不匹配。
2. `package-lock.json` 可一并拷贝；在目标平台执行 `npm ci` 或 `npm install` 即可拉取正确的 ARM64 依赖。
3. Vite 开发服务器需通过 **localhost** 或 **HTTPS** 访问，以满足浏览器「安全上下文」要求（File System Access API 需要）。

### 场景 B：在 ARM64 Linux 上仅运行（不开发）

适用于树莓派、嵌入式板卡、服务器上给团队访问已构建好的工具。

**步骤：**

```bash
# 可在 x86 或 ARM64 任意机器上构建
npm run build

# 将 dist/ 目录部署到 ARM64 Linux
# 例如用 Nginx 托管
```

Nginx 示例（`/etc/nginx/sites-available/fmvmaker`）：

```nginx
server {
    listen 80;
    server_name fmvmaker.local;
    root /var/www/fmvmaker/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

或使用 Caddy、Python `http.server`、Docker 静态镜像等均可——**托管层与 ARM64 无特殊要求**。

### 场景 C：在 Linux 上播放打包 ZIP（课堂播放器）

编辑器 **打包项目** 后，将 ZIP 拷到目标 Linux（含 ARM64）解压：

```bash
cd /path/to/解压目录
chmod +x 启动播放器.sh
./启动播放器.sh
```

脚本会依次探测 `python3`、`python` 及 `/usr/bin/python3` 等常见路径，用 `python3 -m http.server 8080` 提供 HTTP，并用 `xdg-open` 打开浏览器。现场互动须通过此方式访问，**不要**直接 `file://` 打开 `index.html`。

详见 [项目打包.md](./项目打包.md)。

---

## 4. 浏览器要求（Linux 上最关键）

「打开项目文件夹」功能依赖 [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) 的 `showDirectoryPicker()`。

| 浏览器 | ARM64 Linux 支持情况 | 说明 |
|--------|----------------------|------|
| **Chrome / Chromium** | ✅ 推荐 | 桌面版 Chromium 86+ 支持目录选择；树莓派 OS 自带 Chromium 通常可用 |
| **Microsoft Edge** | ✅ 可用 | Linux 版 Edge 基于 Chromium，能力相近 |
| **Firefox** | ❌ 当前不可用 | 无 `showDirectoryPicker`，首页会提示不支持 |
| **Safari** | — | 无 Linux 版 |

**访问方式与安全上下文：**

| 访问 URL | File System Access API |
|----------|------------------------|
| `http://localhost:5173` | ✅ 可用 |
| `http://127.0.0.1:5173` | ✅ 可用 |
| `http://192.168.x.x:5173`（局域网 IP） | ⚠️ 可能受限，建议改用 HTTPS 或 localhost |
| `https://your-domain` | ✅ 可用（需有效证书） |

若通过局域网 IP 访问且目录选择失败，优先尝试 **localhost SSH 端口转发**，或为站点配置 **HTTPS**。

**视频编解码：**

- 推荐视频格式：**H.264 + AAC 的 MP4**（兼容性最好）
- 部分精简 ARM Linux 镜像可能缺少硬件解码，软件解码一般仍可用，高分辨率多路视频可能卡顿
- WebM（VP8/VP9）在 Chromium 上通常可用，但 MP4 更稳妥

---

## 5. ARM64 Linux 上可能遇到的问题

### 5.1 `npm install` / `npm run build` 失败

| 现象 | 可能原因 | 处理 |
|------|----------|------|
| esbuild / rollup 报错 | 使用了其他平台的 `node_modules` | 删除 `node_modules`，在 ARM64 上重装 |
| 内存不足 | 树莓派等内存较小 | 增加 swap，或使用 `NODE_OPTIONS=--max-old-space-size=2048 npm run build` |
| Node 版本过旧 | 不支持 ESM / 新语法 | 升级到 Node 20+ |

### 5.2 浏览器无法打开文件夹

| 现象 | 可能原因 | 处理 |
|------|----------|------|
| 按钮点击后提示不支持 API | 使用了 Firefox 或非 Chromium 内核 | 换 Chrome / Chromium / Edge |
| 非 localhost 访问 | 非安全上下文 | 改用 localhost 或 HTTPS |
| Snap 版 Chromium 权限异常 | Snap 沙箱限制 | 尝试 `.deb` 版 Chrome，或检查 Snap 文件访问权限 |

### 5.3 视频无法播放

| 现象 | 可能原因 | 处理 |
|------|----------|------|
| 黑屏 / 无法加载 | 路径错误或文件不在项目目录 | 确认 JSON 中路径为 `videos/xxx.mp4` 且文件存在 |
| 格式不支持 | 使用了 AV1 / HEVC 等 | 转码为 H.264 MP4 |
| 性能差 | 无硬件加速 | 降低分辨率 / 码率，或使用性能更好的板卡 |

### 5.4 保存项目失败

- 目录选择时需授予 **读写** 权限（代码使用 `mode: 'readwrite'`）
- 若用户只读打开目录，写回 `project.fmvmaker.json` 会失败；可使用编辑器内的 **导出 JSON** 降级保存

---

## 6. 与 Windows 开发环境的差异对照

| 项目 | Windows（当前） | ARM64 Linux |
|------|-----------------|-------------|
| 编辑器启动 | `启动.bat` | `npm run dev` 或 `启动.bat` 等价命令 |
| 打包播放器 | `启动播放器.bat` | `chmod +x 启动播放器.sh && ./启动播放器.sh` |
| 浏览器 | Chrome / Edge | Chrome / Chromium / Edge |
| 路径分隔符 | 代码内已用 `/`，无影响 | 无影响 |
| 开发依赖 | x86/x64 Node | **arm64 Node** |
| 生产部署 | 同左 | `dist/` 静态托管即可 |

---

## 7. 推荐部署架构（生产 /  kiosk）

```text
┌─────────────────────────────────────┐
│  ARM64 Linux 设备（树莓派 / 工控板等） │
│                                     │
│  Nginx ──► dist/  (静态 HTML/JS/CSS) │
│     ▲                               │
│     │ http://localhost 或 https      │
│  Chromium (全屏/kiosk 模式)           │
│     │                               │
│     └── showDirectoryPicker()       │
│         读写本地 FMV 项目文件夹        │
└─────────────────────────────────────┘
```

Chromium kiosk 启动示例（仅供参考，按实际路径修改）：

```bash
chromium-browser --kiosk --app=http://localhost --no-first-run
```

项目文件夹仍保存在 **本机磁盘**，由用户通过浏览器选择；服务器只托管编辑器前端。

---

## 8. 可选后续工作（当前未实现，非必须）

若长期在 ARM64 Linux 上使用，可考虑以下增强（**需要改代码时再处理**）：

| 优先级 | 项 | 说明 |
|--------|-----|------|
| 低 | 编辑器 `启动.sh` | 等价于 Windows 的 `启动.bat`（打包 ZIP 已含 `启动播放器.sh`） |
| 中 | Firefox 降级方案 | `<input webkitdirectory>` 只读打开项目 |
| 中 | 局域网 HTTPS | 便于多机访问且保留 File System Access API |
| 低 | Docker 镜像 | `node:22-bookworm` 多阶段构建，产出静态 `dist/` |
| 低 | CI 构建 | GitHub Actions `ubuntu-24.04-arm` 自动 build |

**当前版本不做上述改动也可正常使用**，前提是：Chromium 系浏览器 + localhost/HTTPS + 本机 `npm install`。

---

## 9. 快速检查清单

在 ARM64 Linux 目标机上按顺序确认：

- [ ] `node -v` 为 v20+ 且 `node -p process.arch` 为 `arm64`
- [ ] 已在目标机执行 `npm install`（未复用 Windows 的 `node_modules`）
- [ ] `npm run build` 成功生成 `dist/`
- [ ] 使用 Chrome / Chromium / Edge 打开
- [ ] 通过 `http://localhost:5173` 或 HTTPS 访问
- [ ] 「打开项目文件夹」能选中含 `project.fmvmaker.json` 的目录
- [ ] `videos/` 内 MP4 可在预览中播放

---

## 10. 相关文档

- [使用指南](./使用指南.md) — 日常操作流程
- [技术架构](./技术架构.md) — 模块与 File System Access API 说明
- [项目概述](./项目概述.md) — 整体定位与依赖
