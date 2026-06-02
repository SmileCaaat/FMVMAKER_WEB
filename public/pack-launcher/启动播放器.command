#!/bin/bash
cd "$(dirname "$0")"
echo ""
echo "  正在启动播放器…"
echo "  浏览器将打开 http://127.0.0.1:8080"
echo "  按 Ctrl+C 可结束"
echo ""
if command -v python3 >/dev/null 2>&1; then
  open "http://127.0.0.1:8080" 2>/dev/null || xdg-open "http://127.0.0.1:8080" 2>/dev/null || true
  exec python3 -m http.server 8080
elif command -v python >/dev/null 2>&1; then
  open "http://127.0.0.1:8080" 2>/dev/null || xdg-open "http://127.0.0.1:8080" 2>/dev/null || true
  exec python -m http.server 8080
else
  echo "  未找到 Python，请安装 Python 或改用 Windows 下的「启动播放器.bat」。"
  read -r -p "按回车键退出…"
fi
