#!/bin/bash
# FmvMaker Web 编辑器 — Linux / macOS 一键启动（与 Windows「启动.bat」等效）
# 无 Node 时自动下载 darwin-arm64 / linux-arm64 等到 tools/node，并安装 node_modules

set -uo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
SCRIPT_DIR="$ROOT/scripts"

die() {
  echo ""
  echo "[错误] $1"
  echo ""
  read -r -p "按回车键退出…" || true
  exit 1
}

echo "========================================"
echo "  FmvMaker Web"
echo "========================================"
echo ""
echo "平台: $(uname -s) $(uname -m)"
echo ""

if [ ! -f package.json ]; then
  die "未找到 package.json，请在项目根目录运行此脚本。"
fi

if [ ! -f "$SCRIPT_DIR/ensure-node.sh" ]; then
  die "缺少 scripts/ensure-node.sh。请完整克隆仓库（git clone），勿只拷贝部分文件夹。"
fi

# Node 20+（系统或 tools/node 便携版）
bash "$SCRIPT_DIR/ensure-node.sh" || die "Node.js 准备失败"
if [ -x "$ROOT/tools/node/bin/node" ]; then
  export PATH="$ROOT/tools/node/bin:$PATH"
fi

command -v node >/dev/null 2>&1 || die "未找到 Node.js"
command -v npm >/dev/null 2>&1 || die "未找到 npm"

NODE_MAJOR="$(node -e "console.log(parseInt(process.versions.node.split('.')[0],10))")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  die "需要 Node.js 20 或更高版本，当前：$(node -v)"
fi

echo "Node.js $(node -v)"
echo "npm $(npm -v)"
echo ""

# ARM / Apple Silicon 内存较小时降低 OOM 风险
case "$(uname -m)" in
  aarch64 | arm64) export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" ;;
esac

need_install=0
if [ ! -d node_modules ] || [ ! -f node_modules/.bin/vite ]; then
  echo "[deps] 缺少 node_modules 或 vite"
  need_install=1
elif ! node_modules/.bin/vite --version >/dev/null 2>&1; then
  echo "[deps] node_modules 平台不匹配或已损坏（请勿从 Windows 复制 node_modules）"
  need_install=1
fi

install_deps() {
  echo ""
  echo "正在安装依赖（必须在当前 Mac/Linux 上本地安装）…"
  echo ""
  if [ -d node_modules ]; then
    rm -rf node_modules
  fi
  if [ -f package-lock.json ]; then
    if ! npm ci; then
      echo "[deps] npm ci 失败，改用 npm install…"
      npm install || return 1
    fi
  else
    npm install || return 1
  fi
  if ! node_modules/.bin/vite --version >/dev/null 2>&1; then
    echo "[deps] 安装后 vite 仍不可用"
    return 1
  fi
  echo ""
  echo "依赖安装完成。"
  echo ""
  return 0
}

if [ "$need_install" = 1 ]; then
  install_deps || die "依赖安装失败。请检查网络后重试，或手动执行：rm -rf node_modules && npm install"
fi

if [ ! -f public/pack-template/player.js ]; then
  echo "正在构建播放器模板…"
  npm run build:player || echo "[警告] 播放器模板构建失败，打包功能可能不可用。"
  echo ""
fi

URL="http://localhost:5173"
echo "开发服务器：$URL"
echo "请用 Chrome / Edge / Chromium 打开；Firefox 不支持打开本地项目文件夹。"
echo "上课请点工具栏「课堂模式」。"
echo "按 Ctrl+C 结束。"
echo ""

if command -v open >/dev/null 2>&1; then
  (sleep 2 && open "$URL") >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
  (sleep 2 && xdg-open "$URL") >/dev/null 2>&1 &
fi

npm run dev
