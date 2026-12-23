@echo off
setlocal EnableExtensions
cd /d "%~dp0" || exit /b 1
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dpn0.ps1" %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
