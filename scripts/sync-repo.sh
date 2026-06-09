#!/bin/bash
# Pull latest code from GitHub (replaces downloading ZIP)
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
      echo "Usage: $0 [--branch main|linux] [--proxy http://127.0.0.1:7890] [--force] [--start]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1"
      exit 1
      ;;
  esac
done

die() {
  echo ""
  echo "ERROR: $1"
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
echo "  FmvMaker Web - Sync from GitHub"
echo "========================================"
echo ""

[ -f package.json ] || die "package.json not found. Run from project root."

if [ ! -d .git ]; then
  echo "This folder is not a git repo (maybe from ZIP)."
  echo ""
  echo "First time, clone instead of ZIP:"
  echo "  git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git"
  echo "  cd FMVMAKER_WEB"
  echo ""
  echo "Then run ./update.sh for future syncs."
  echo ""
  exit 1
fi

command -v git >/dev/null 2>&1 || die "git not found."

if [ -z "$BRANCH" ]; then
  BRANCH="$(git_cmd rev-parse --abbrev-ref HEAD)"
fi

echo "Branch: $BRANCH"
if [ -n "$PROXY" ]; then
  echo "Proxy: $PROXY"
fi
echo ""

DIRTY="$(git_cmd status --porcelain)"
STASHED=0
if [ -n "$DIRTY" ]; then
  if [ "$FORCE" -ne 1 ]; then
    echo "Uncommitted changes. Commit first, or pass --force to stash."
    git status -sb
    exit 1
  fi
  echo "sync: git stash..."
  git_cmd stash push -m "sync-repo auto stash"
  STASHED=1
fi

LOCK_BEFORE=""
if [ -f package-lock.json ]; then
  LOCK_BEFORE="$(sha256sum package-lock.json | awk '{print $1}')"
fi

echo "sync: git fetch..."
git_cmd fetch origin

echo "sync: git pull origin $BRANCH ..."
git_cmd pull --ff-only origin "$BRANCH"

if [ "$STASHED" -eq 1 ]; then
  echo "sync: git stash pop..."
  git_cmd stash pop
fi

LOCK_AFTER=""
if [ -f package-lock.json ]; then
  LOCK_AFTER="$(sha256sum package-lock.json | awk '{print $1}')"
fi

NEED_DEPS=0
if [ ! -d node_modules ]; then
  echo "deps: node_modules missing"
  NEED_DEPS=1
fi
if [ -n "$LOCK_BEFORE" ] && [ -n "$LOCK_AFTER" ] && [ "$LOCK_BEFORE" != "$LOCK_AFTER" ]; then
  echo "deps: package-lock.json changed"
  NEED_DEPS=1
fi

if [ "$NEED_DEPS" -eq 1 ]; then
  command -v npm >/dev/null 2>&1 || die "npm required. Run ./start script or install Node.js 20+."
  echo ""
  echo "deps: installing..."
  if [ -f package-lock.json ]; then
    npm ci
  else
    npm install
  fi
  [ $? -eq 0 ] || die "npm install failed. Check network or proxy."
  echo "deps: done"
  echo ""
fi

if [ ! -f public/pack-template/player.js ]; then
  echo "build: npm run build:player ..."
  npm run build:player || echo "WARN: build:player failed"
  echo ""
fi

echo "Done. Synced with origin/$BRANCH."
echo ""

if [ "$START" -eq 1 ]; then
  echo "Starting dev server http://localhost:5173 ..."
  echo ""
  npm run dev
fi
