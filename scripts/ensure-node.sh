#!/bin/bash
# Ensure Node.js 20+ on Linux / macOS: use PATH, or install portable build under tools/node
set -euo pipefail

MIN_MAJOR=20
BUNDLED_VERSION='22.22.0'
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
NODE_DIR="$PROJECT_ROOT/tools/node"

test_node_exe() {
  local exe="$1"
  if [ ! -x "$exe" ]; then
    return 1
  fi
  local major
  major="$("$exe" -e "console.log(parseInt(process.versions.node.split('.')[0],10))" 2>/dev/null || echo 0)"
  [ "$major" -ge "$MIN_MAJOR" ]
}

resolve_node_dist() {
  local os arch
  os="$(uname -s)"
  arch="$(uname -m)"
  case "$os" in
    Linux)
      case "$arch" in
        aarch64 | arm64) echo "linux-arm64" ;;
        x86_64 | amd64) echo "linux-x64" ;;
        *)
          echo "[错误] 不支持的 Linux 架构: $arch（需要 aarch64/arm64 或 x86_64）" >&2
          return 1
          ;;
      esac
      ;;
    Darwin)
      case "$arch" in
        arm64) echo "darwin-arm64" ;;
        x86_64) echo "darwin-x64" ;;
        *)
          echo "[错误] 不支持的 macOS 架构: $arch" >&2
          return 1
          ;;
      esac
      ;;
    *)
      echo "[错误] 不支持的操作系统: $os" >&2
      return 1
      ;;
  esac
}

download_file() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest"
    return 0
  fi
  if command -v wget >/dev/null 2>&1; then
    wget -q "$url" -O "$dest"
    return 0
  fi
  echo "[错误] 需要 curl 或 wget 以下载 Node.js" >&2
  return 1
}

install_portable_node() {
  local platform tarball url tmpdir extract_root inner
  platform="$(resolve_node_dist)"
  tarball="node-v${BUNDLED_VERSION}-${platform}.tar.xz"
  url="https://nodejs.org/dist/v${BUNDLED_VERSION}/${tarball}"

  echo ""
  echo "  [setup] 未找到 Node.js ${MIN_MAJOR}+，正在下载 v${BUNDLED_VERSION}（${platform}）…"
  echo "  [setup] 首次运行需联网，可能需要几分钟。"
  echo ""

  if ! command -v tar >/dev/null 2>&1; then
    echo "[错误] 未找到 tar。" >&2
    exit 1
  fi

  tmpdir="$(mktemp -d)"
  extract_root="$tmpdir/extract"
  mkdir -p "$extract_root"

  if ! download_file "$url" "$tmpdir/$tarball"; then
    echo "[错误] 下载失败: $url" >&2
    echo "  请检查网络，或手动安装 Node ${MIN_MAJOR}+：https://nodejs.org/" >&2
    rm -rf "$tmpdir"
    exit 1
  fi

  if ! tar -xJf "$tmpdir/$tarball" -C "$extract_root" 2>/dev/null; then
    echo "[错误] 解压失败（可能需要 xz）。macOS 一般自带；Linux 可执行：sudo apt install xz-utils" >&2
    rm -rf "$tmpdir"
    exit 1
  fi

  inner="$(find "$extract_root" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  if [ -z "$inner" ] || [ ! -x "$inner/bin/node" ]; then
    echo "[错误] Node 压缩包结构异常。" >&2
    rm -rf "$tmpdir"
    exit 1
  fi

  mkdir -p "$PROJECT_ROOT/tools"
  rm -rf "$NODE_DIR"
  mv "$inner" "$NODE_DIR"
  rm -rf "$tmpdir"

  if ! test_node_exe "$NODE_DIR/bin/node"; then
    echo "[错误] 便携版 Node 安装校验失败。" >&2
    exit 1
  fi

  echo "  [setup] Node.js 已安装到 tools/node"
  echo ""
}

# 从 Windows 拷来的 tools/node 无法在本机运行
if [ -e "$NODE_DIR/bin/node" ] && ! test_node_exe "$NODE_DIR/bin/node"; then
  echo "  [setup] 检测到 tools/node 平台不匹配，将重新下载…"
  rm -rf "$NODE_DIR"
fi

# Prefer system Node if already OK
if command -v node >/dev/null 2>&1 && test_node_exe "$(command -v node)"; then
  exit 0
fi

# Prefer existing portable Node
if test_node_exe "$NODE_DIR/bin/node"; then
  exit 0
fi

install_portable_node
