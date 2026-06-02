@echo off
cd /d "%~dp0"
title FmvMaker Player
echo.
echo Starting player, please wait...
echo Browser will open automatically.
echo Close this window to stop playback.
echo.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0player-server.ps1"
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo Could not start. Right-click "StartPlayer.bat" and choose Run as administrator.
echo.
pause
exit /b 1
