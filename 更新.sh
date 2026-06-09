#!/bin/bash
# Linux / macOS - pull latest code from GitHub
set -uo pipefail
cd "$(dirname "$0")"

echo ""
echo "Pull latest code from GitHub (no ZIP download)"
echo ""
echo "Examples:"
echo "  ./update.sh"
echo "  FMV_GIT_PROXY=http://127.0.0.1:7890 ./update.sh"
echo "  ./update.sh --branch linux --proxy http://127.0.0.1:7890"
echo "  ./update.sh --force"
echo "  ./update.sh --start"
echo ""

bash scripts/sync-repo.sh "$@"
status=$?
if [ "$status" -ne 0 ]; then
  read -r -p "Press Enter to exit..." || true
  exit "$status"
fi

read -r -p "Press Enter to exit..." || true
