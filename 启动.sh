#!/bin/bash
# FmvMaker Web 编辑器 — Linux / macOS 一键启动（与 Windows「启动.bat」等效）

set -e
cd "$(dirname "$0")"

echo "========================================"
echo "  FmvMaker Web"
echo "========================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未找到 Node.js。请安装 Node 20 或更高版本："
  echo "  https://nodejs.org/  或  sudo apt install nodejs npm"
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

if [ ! -f package.json ]; then
  echo "[错误] 未找到 package.json，请在项目根目录运行此脚本。"
  read -r -p "按回车键退出…"
  exit 1
fi

NEED_INSTALL=0
if [ ! -d node_modules ] || [ ! -f node_modules/.bin/vite ]; then
  NEED_INSTALL=1
fi

if [ "$NEED_INSTALL" = 1 ]; then
  echo "正在安装依赖（请勿从 Windows 直接复制 node_modules）…"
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

echo "开发服务器：http://localhost:5173"
echo "请用 Chrome 或 Edge 打开；Firefox 不支持打开本地项目文件夹。"
echo "关闭此终端窗口即可停止。"
echo ""

npm run dev
