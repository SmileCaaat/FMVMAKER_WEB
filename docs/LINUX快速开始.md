# Linux / ARM64 快速开始

面向 **ARM64 Linux**（树莓派、鲲鹏、Apple Silicon 上的 Linux 等）的一键启动说明。请使用 **`linux` 分支**。

## 1. 获取代码

```bash
git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git
cd FMVMAKER_WEB
git checkout linux
```

> 不要从 Windows 拷贝 `node_modules/` 或 `tools/node/`，必须在 Linux 本机首次运行脚本时自动安装。

## 2. 一键启动编辑器

```bash
chmod +x 启动.sh
./启动.sh
```

脚本会自动：

1. 检测 **aarch64 / arm64** 架构
2. 若无 Node 20+，从 nodejs.org 下载 **linux-arm64** 便携版到 `tools/node/`（需联网，仅首次）
3. 执行 `npm ci` 安装 **ARM64 原生** 依赖（esbuild 等）
4. 必要时构建 `public/pack-template/`
5. 启动 `http://localhost:5173`，并尝试用浏览器打开

## 3. 浏览器

请安装 **Chrome、Chromium 或 Edge**（Linux 桌面版）。**Firefox 无法**「打开项目文件夹」。

## 4. 上课

1. **打开项目** → 选择含 `project.fmvmaker.json` 的目录  
2. 点击 **课堂模式**（右侧教师面板与打包播放器一致）  
3. **现场配置** 中确认 CloudBase / 观众页地址  

## 5. 播放打包 ZIP（不需 Node）

```bash
chmod +x 启动播放器.sh
./启动播放器.sh
```

仅需 **Python 3** + 浏览器；`.command` 为 macOS 专用，Linux 请用 `.sh`。

## 6. 常见问题

| 现象 | 处理 |
|------|------|
| `xz` 解压失败 | `sudo apt install xz-utils` |
| 无 curl/wget | `sudo apt install curl` |
| `npm ci` 内存不足 | 脚本已为 ARM64 设置 `NODE_OPTIONS=--max-old-space-size=2048`；可增加 swap |
| vite 无法执行 | 删除 `node_modules` 后重新 `./启动.sh` |
| Git 推送失败 | 配置代理，见主仓库说明 |

更完整的 ARM64 说明见 [ARM64-Linux部署说明.md](./ARM64-Linux部署说明.md)。
