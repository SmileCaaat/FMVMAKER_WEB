#!/bin/bash

cd "$(dirname "$0")"

echo ""
echo "  正在启动播放器…"
echo "  按 Ctrl+C 可结束"
echo ""

PORT=8080
MAX_PORT=8099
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

pick_port() {
  while [ "$PORT" -le "$MAX_PORT" ]; do
    if "$PYTHON_BIN" -c "import socket; s=socket.socket(); s.bind(('127.0.0.1', $PORT)); s.close()" 2>/dev/null; then
      return 0
    fi
    PORT=$((PORT + 1))
  done
  return 1
}

if ! pick_port; then
  echo "  无法启动本地服务（已尝试端口 8080–${MAX_PORT}）。"
  echo "  请关闭之前启动的播放器窗口，或结束占用端口的程序。"
  read -r -p "按回车键退出…"
  exit 1
fi

URL="http://127.0.0.1:${PORT}"
echo "  浏览器将打开 ${URL}"
echo ""

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open "$URL" >/dev/null 2>&1 &
fi

exec "$PYTHON_BIN" -m http.server "$PORT"
