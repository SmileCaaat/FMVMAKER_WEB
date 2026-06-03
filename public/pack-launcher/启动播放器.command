#!/bin/bash

cd "$(dirname "$0")"

echo ""
echo "  正在启动播放器…"
echo "  浏览器将打开 http://127.0.0.1:8080"
echo "  按 Ctrl+C 可结束"
echo ""

URL="http://127.0.0.1:8080"
PORT=8080

PYTHON_BIN=""

if command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="python3"
elif command -v python >/dev/null 2>&1; then
  PYTHON_BIN="python"
elif [ -x "/usr/bin/python3" ]; then
  PYTHON_BIN="/usr/bin/python3"
elif [ -x "/usr/local/bin/python3" ]; then
  PYTHON_BIN="/usr/local/bin/python3"
elif [ -x "/usr/local/miniforge3/bin/python3" ]; then
  PYTHON_BIN="/usr/local/miniforge3/bin/python3"
else
  echo "  未找到 Python。"
  echo "  macOS 可安装 Python 3；Linux 可执行：sudo apt install python3"
  read -r -p "按回车键退出…"
  exit 1
fi

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open "$URL" >/dev/null 2>&1 &
fi

exec "$PYTHON_BIN" -m http.server "$PORT"
