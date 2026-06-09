#!/bin/bash
# Linux / macOS — 从 GitHub 拉取最新代码
set -uo pipefail
cd "$(dirname "$0")"

echo ""
echo "从 GitHub 拉取最新代码（无需下载 ZIP）"
echo "常用: ./更新.sh"
echo "      FMV_GIT_PROXY=http://127.0.0.1:7890 ./更新.sh"
echo "      ./更新.sh --branch linux --proxy http://127.0.0.1:7890"
echo "      ./更新.sh --force"
echo "      ./更新.sh --start"
echo ""

bash scripts/sync-repo.sh "$@"
status=$?
if [ "$status" -ne 0 ]; then
  read -r -p "按回车键退出…" || true
  exit "$status"
fi

read -r -p "按回车键退出…" || true
