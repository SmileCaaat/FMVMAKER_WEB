#!/bin/bash
# 从 GitHub 拉取最新代码（替代手动下载 ZIP）
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BRANCH="${FMV_SYNC_BRANCH:-}"
PROXY="${FMV_GIT_PROXY:-}"
FORCE=0
START=0

while [ $# -gt 0 ]; do
  case "$1" in
    --branch)
      BRANCH="$2"
      shift 2
      ;;
    --proxy)
      PROXY="$2"
      shift 2
      ;;
    --force)
      FORCE=1
      shift
      ;;
    --start)
      START=1
      shift
      ;;
    -h|--help)
      echo "用法: $0 [--branch main|linux] [--proxy http://127.0.0.1:7890] [--force] [--start]"
      exit 0
      ;;
    *)
      echo "[错误] 未知参数: $1"
      exit 1
      ;;
  esac
done

die() {
  echo ""
  echo "[错误] $1"
  echo ""
  exit 1
}

git_cmd() {
  if [ -n "$PROXY" ]; then
    git -c "http.proxy=$PROXY" -c "https.proxy=$PROXY" "$@"
  else
    git "$@"
  fi
}

echo "========================================"
echo "  FmvMaker Web — 更新源代码"
echo "========================================"
echo ""

[ -f package.json ] || die "未找到 package.json，请在项目根目录运行。"

if [ ! -d .git ]; then
  echo "[提示] 本目录不是 Git 仓库（可能是 ZIP 解压）。"
  echo ""
  echo "建议首次用克隆代替 ZIP："
  echo "  git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git"
  echo "  cd FMVMAKER_WEB"
  echo ""
  echo "之后运行 ./更新.sh 即可同步，无需再下载 ZIP。"
  echo ""
  exit 1
fi

command -v git >/dev/null 2>&1 || die "未找到 git，请先安装。"

if [ -z "$BRANCH" ]; then
  BRANCH="$(git_cmd rev-parse --abbrev-ref HEAD)"
fi

echo "目标分支: $BRANCH"
if [ -n "$PROXY" ]; then
  echo "代理: $PROXY"
fi
echo ""

DIRTY="$(git_cmd status --porcelain)"
STASHED=0
if [ -n "$DIRTY" ]; then
  if [ "$FORCE" -ne 1 ]; then
    echo "[错误] 存在未提交的本地修改。请先 commit，或加 --force 暂存后更新。"
    git status -sb
    exit 1
  fi
  echo "[sync] 暂存本地修改 (git stash)..."
  git_cmd stash push -m "sync-repo auto stash"
  STASHED=1
fi

LOCK_BEFORE=""
if [ -f package-lock.json ]; then
  LOCK_BEFORE="$(sha256sum package-lock.json | awk '{print $1}')"
fi

echo "[sync] git fetch..."
git_cmd fetch origin

echo "[sync] git pull origin $BRANCH ..."
git_cmd pull --ff-only origin "$BRANCH"

if [ "$STASHED" -eq 1 ]; then
  echo "[sync] 恢复暂存 (git stash pop)..."
  git_cmd stash pop
fi

LOCK_AFTER=""
if [ -f package-lock.json ]; then
  LOCK_AFTER="$(sha256sum package-lock.json | awk '{print $1}')"
fi

NEED_DEPS=0
if [ ! -d node_modules ]; then
  echo "[deps] node_modules 缺失"
  NEED_DEPS=1
fi
if [ -n "$LOCK_BEFORE" ] && [ -n "$LOCK_AFTER" ] && [ "$LOCK_BEFORE" != "$LOCK_AFTER" ]; then
  echo "[deps] package-lock.json 已变更"
  NEED_DEPS=1
fi

if [ "$NEED_DEPS" -eq 1 ]; then
  command -v npm >/dev/null 2>&1 || die "需要 npm。请先运行 ./启动.sh 或安装 Node.js 20+。"
  echo ""
  echo "[deps] 安装依赖..."
  if [ -f package-lock.json ]; then
    npm ci
  else
    npm install
  fi
  [ $? -eq 0 ] || die "依赖安装失败，请检查网络或代理。"
  echo "[deps] 完成"
  echo ""
fi

if [ ! -f public/pack-template/player.js ]; then
  echo "[build] 生成独立播放器模板..."
  npm run build:player || echo "[WARN] build:player 失败"
  echo ""
fi

echo "[完成] 已与 origin/$BRANCH 同步。"
echo ""

if [ "$START" -eq 1 ]; then
  echo "启动开发服务器 http://localhost:5173 ..."
  echo ""
  npm run dev
fi
