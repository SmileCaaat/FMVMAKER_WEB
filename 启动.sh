#!/bin/bash
# FmvMaker Web 编辑器 — Linux / macOS 一键启动（与 Windows「启动.bat」等效）
# ARM64 Linux：首次运行自动下载 linux-arm64 版 Node 到 tools/node，并 npm ci 安装依赖

set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
SCRIPT_DIR="$ROOT/scripts"

echo "========================================"
echo "  FmvMaker Web"
echo "========================================"
echo ""
echo "平台: $(uname -s) $(uname -m)"
echo ""

if [ ! -f package.json ]; then
  echo "[错误] 未找到 package.json，请在项目根目录运行此脚本。"
  read -r -p "按回车键退出…"
  exit 1
fi

# Node 20+（系统或 tools/node 便携版）
bash "$SCRIPT_DIR/ensure-node.sh"
if [ -x "$ROOT/tools/node/bin/node" ]; then
  export PATH="$ROOT/tools/node/bin:$PATH"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未找到 Node.js。"
  read -r -p "按回车键退出…"
  exit 1
fi

NODE_MAJOR="$(node -e "console.log(parseInt(process.versions.node.split('.')[0],10))")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "[错误] 需要 Node.js 20 或更高版本，当前：$(node -v)"
  read -r -p "按回车键退出…"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[错误] 未找到 npm。"
  read -r -p "按回车键退出…"
  exit 1
fi

echo "Node.js $(node -v)"
echo "npm $(npm -v)"
echo ""

# ARM 板卡内存较小时降低 OOM 风险
if [ "$(uname -m)" = "aarch64" ] || [ "$(uname -m)" = "arm64" ]; then
  export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}"
fi

need_install=0
if [ ! -d node_modules ] || [ ! -f node_modules/.bin/vite ]; then
  need_install=1
elif ! node_modules/.bin/vite --version >/dev/null 2>&1; then
  echo "[deps] 检测到 node_modules 平台不匹配（请勿从 Windows 复制 node_modules）"
  need_install=1
fi

if [ "$need_install" = 1 ]; then
  echo "正在安装依赖（必须在当前 Linux/ARM64 上本地安装）…"
  echo ""
  if [ -d node_modules ]; then
    rm -rf node_modules
  fi
  if [ -f package-lock.json ]; then
    npm ci
  else
    npm install
  fi
  echo ""
fi

if [ ! -f public/pack-template/player.js ]; then
  echo "正在构建播放器模板…"
  npm run build:player || echo "[警告] 播放器模板构建失败，打包功能可能不可用。"
  echo ""
fi

URL="http://localhost:5173"
echo "开发服务器：$URL"
echo "请用 Chrome / Chromium / Edge 打开；Firefox 不支持打开本地项目文件夹。"
echo "上课请点工具栏「课堂模式」。"
echo "按 Ctrl+C 结束。"
echo ""

if command -v xdg-open >/dev/null 2>&1; then
  (sleep 2 && xdg-open "$URL") >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  (sleep 2 && open "$URL") >/dev/null 2>&1 &
fi

npm run dev
