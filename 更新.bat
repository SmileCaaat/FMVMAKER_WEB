@echo off
setlocal EnableExtensions
title FmvMaker Web — 更新

cd /d "%~dp0"

echo.
echo 从 GitHub 拉取最新代码（无需下载 ZIP）
echo 常用: 更新.bat
echo       更新.bat -- -Proxy http://127.0.0.1:7890
echo       更新.bat -- -Branch linux -Proxy http://127.0.0.1:7890
echo       更新.bat -- -Force
echo       更新.bat -- -Start
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync-repo.ps1" %*

if errorlevel 1 (
    echo.
    pause
    exit /b 1
)

echo.
pause
