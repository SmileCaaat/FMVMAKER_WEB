@echo off
setlocal EnableExtensions
title FmvMaker Web - Update

cd /d "%~dp0"

echo.
echo Pull latest code from GitHub (no ZIP download)
echo.
echo Examples:
echo   update.bat
echo   update.bat -- -Proxy http://127.0.0.1:7890
echo   update.bat -- -Branch linux -Proxy http://127.0.0.1:7890
echo   update.bat -- -Force
echo   update.bat -- -Start
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\sync-repo.ps1" %*

if errorlevel 1 (
    echo.
    pause
    exit /b 1
)

echo.
pause
