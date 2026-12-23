@echo off
setlocal
cd /d "%~dp0"
title Chixin Classroom
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0flow-server.mjs" --open
) else (
  where node >nul 2>nul
  if errorlevel 1 goto missing
  node "%~dp0flow-server.mjs" --open
)
if errorlevel 1 pause
exit /b
:missing
echo Node.js 20+ is required for student phones.
echo Opening index.html for local presentation only.
start "" "%~dp0index.html"
pause
