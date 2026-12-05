@echo off
chcp 65001 >nul
setlocal EnableExtensions
title 赤心画布 - 开发服务器

cd /d "%~dp0"

echo ========================================
echo   赤心画布 / ChiXin Canvas
echo   底层引擎 FmvMaker Engine
echo ========================================
echo.

REM ============================================
REM 1. Node.js
REM    先查系统 PATH；没有则试便携版；再没有才用 PowerShell 自动安装。
REM    关键修复：调用 PowerShell 一律用绝对路径，不依赖 PATH，
REM    避免出现 "'powershell' 不是内部或外部命令"。
REM ============================================
where node >nul 2>&1
if not errorlevel 1 goto check_node

if exist "%~dp0tools\node\node.exe" goto use_portable

echo [setup] 未在 PATH 中找到 Node.js，尝试自动安装...
if not exist "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" goto no_node
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\ensure-node.ps1"
if errorlevel 1 goto no_node
if exist "%~dp0tools\node\node.exe" goto use_portable
goto check_node

:use_portable
set "PATH=%~dp0tools\node;%PATH%"
echo [setup] 使用便携版 Node: tools\node

:check_node
where node >nul 2>&1
if errorlevel 1 goto no_node

where npm >nul 2>&1
if errorlevel 1 goto no_npm

node -e "process.exit(parseInt(process.versions.node.split('.')[0],10)>=20?0:1)" >nul 2>&1
if errorlevel 1 goto node_too_old

echo Node.js:
node -v
echo npm:
call npm -v
echo.

REM ============================================
REM 2. 依赖检查
REM ============================================
if not exist "package.json" goto no_package

set "NEED_INSTALL=0"

if not exist "node_modules\" set "NEED_INSTALL=1"
if not exist "node_modules\.bin\vite.cmd" set "NEED_INSTALL=1"

if not "%NEED_INSTALL%"=="0" goto after_vite_probe
call node_modules\.bin\vite.cmd --version >nul 2>&1
if errorlevel 1 set "NEED_INSTALL=1"
:after_vite_probe

if exist "public\pack-template\player.js" goto after_player_build
echo.
echo 正在构建独立播放器模板...
call npm run build:player
if errorlevel 1 echo [WARN] 播放器模板构建失败，打包功能可能不可用。
:after_player_build

if "%NEED_INSTALL%"=="1" goto install_deps

echo 依赖正常，直接启动...
echo.
goto start_server

:install_deps
echo.
echo 正在安装依赖，请稍候...
echo.

if not exist "node_modules\" goto pick_pm
echo 清理旧的 node_modules...
rmdir /s /q "node_modules" 2>nul
:pick_pm
if not exist "package-lock.json" goto npm_install
call npm ci
goto after_install
:npm_install
call npm install
:after_install

if errorlevel 1 goto install_failed

call node_modules\.bin\vite.cmd --version >nul 2>&1
if errorlevel 1 goto install_broken

echo.
echo 依赖安装完成。
echo.

:start_server
echo.
echo 开发服务器: http://localhost:5173
echo 关闭此窗口即可停止。
echo.
call npm run dev

echo.
echo 服务器已停止。
pause
exit /b 0

REM ============================================
REM 错误分支
REM ============================================
:no_node
echo.
echo [ERROR] 未检测到 Node.js，且无法自动安装。
echo         请手动安装 Node.js 20 或更高版本: https://nodejs.org/
echo         安装完成后重新双击本文件。
echo.
pause
exit /b 1

:no_npm
echo.
echo [ERROR] 检测到 node 但没有 npm，安装可能不完整。
echo         请重新安装 Node.js: https://nodejs.org/
echo.
pause
exit /b 1

:node_too_old
echo.
echo [ERROR] Node.js 版本过低，需要 20 或更高版本。
echo         当前版本:
node -v
echo.
pause
exit /b 1

:no_package
echo.
echo [ERROR] 找不到 package.json，请从项目根目录运行本文件。
echo.
pause
exit /b 1

:install_failed
echo.
echo [ERROR] 依赖安装失败，请检查网络后重试。
echo.
pause
exit /b 1

:install_broken
echo.
echo [ERROR] 依赖已安装但 vite 仍不可用，请删除 node_modules 后重试。
echo.
pause
exit /b 1
