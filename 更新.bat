@echo off
chcp 65001 >nul
setlocal EnableExtensions
title 赤心画布 - 更新

cd /d "%~dp0"

echo.
echo 从 GitHub 拉取最新代码（不走 ZIP 下载）
echo.
echo 示例:
echo   update.bat
echo   update.bat -- -Proxy http://127.0.0.1:7890
echo   update.bat -- -Branch linux -Proxy http://127.0.0.1:7890
echo   update.bat -- -Force
echo   update.bat -- -Start
echo.

REM 用绝对路径调用 PowerShell，不依赖 PATH
if exist "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" goto run_sync

echo [ERROR] 未找到 PowerShell，无法执行同步脚本。
echo         可手动执行: git pull
echo.
pause
exit /b 1

:run_sync
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync-repo.ps1" %*

if errorlevel 1 goto sync_failed

echo.
pause
exit /b 0

:sync_failed
echo.
pause
exit /b 1
