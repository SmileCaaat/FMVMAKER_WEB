@echo off
setlocal EnableExtensions
title FmvMaker Web

cd /d "%~dp0"

echo ========================================
echo   FmvMaker Web
echo ========================================
echo.

REM --- Node.js ---
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found.
    echo Please install Node.js 20+ from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm not found. Reinstall Node.js from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do echo Node.js %%v
for /f "tokens=*" %%v in ('npm -v') do echo npm %%v
echo.

REM --- Dependency check ---
set "NEED_INSTALL=0"

if not exist "package.json" (
    echo [ERROR] package.json not found. Run this script from the project root.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo [deps] node_modules missing
    set "NEED_INSTALL=1"
)

if not exist "node_modules\.bin\vite.cmd" (
    echo [deps] vite not installed
    set "NEED_INSTALL=1"
)

if "%NEED_INSTALL%"=="0" (
    call node_modules\.bin\vite.cmd --version >nul 2>&1
    if errorlevel 1 (
        echo [deps] vite broken or wrong platform, will reinstall
        set "NEED_INSTALL=1"
    )
)

if not exist "public\pack-template\player.js" (
    echo.
    echo Building standalone player template...
    call npm run build:player
    if errorlevel 1 (
        echo.
        echo [WARN] Player template build failed. Project pack may be unavailable.
        echo.
    )
)

if "%NEED_INSTALL%"=="1" (
    echo.
    echo Installing dependencies, please wait...
    echo.

    if exist "node_modules\" (
        echo Removing old node_modules...
        rmdir /s /q "node_modules" 2>nul
    )

    if exist "package-lock.json" (
        call npm ci
    ) else (
        call npm install
    )

    if errorlevel 1 (
        echo.
        echo [ERROR] Dependency install failed.
        echo Check network connection and try again.
        echo.
        pause
        exit /b 1
    )

    call node_modules\.bin\vite.cmd --version >nul 2>&1
    if errorlevel 1 (
        echo.
        echo [ERROR] Dependencies installed but vite still unavailable.
        echo.
        pause
        exit /b 1
    )

    echo.
    echo Dependencies installed successfully.
    echo.
) else (
    echo Dependencies OK, starting directly...
    echo.
)

echo Starting dev server: http://localhost:5173
echo Close this window to stop.
echo.

call npm run dev

echo.
echo Server stopped.
pause
