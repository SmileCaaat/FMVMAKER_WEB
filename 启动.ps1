$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "========================================"
Write-Host "  FmvMaker Web"
Write-Host "========================================"
Write-Host ""

function Test-DependenciesOk {
    if (-not (Test-Path "package.json")) {
        throw "package.json not found. Run this script from the project root."
    }

    if (-not (Test-Path "node_modules")) {
        Write-Host "[deps] node_modules missing"
        return $false
    }

    $viteBin = Join-Path "node_modules\.bin" "vite.cmd"
    if (-not (Test-Path $viteBin)) {
        Write-Host "[deps] vite not installed"
        return $false
    }

    & $viteBin --version *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[deps] vite broken or wrong platform, will reinstall"
        return $false
    }

    return $true
}

function Install-Dependencies {
    if (Test-Path "node_modules") {
        Write-Host "Removing old node_modules..."
        Remove-Item -Recurse -Force "node_modules" -ErrorAction SilentlyContinue
    }

    if (Test-Path "package-lock.json") {
        npm ci
    } else {
        npm install
    }

    if ($LASTEXITCODE -ne 0) {
        throw "Dependency install failed. Check network connection and try again."
    }

    $viteBin = Join-Path "node_modules\.bin" "vite.cmd"
    & $viteBin --version *> $null
    if ($LASTEXITCODE -ne 0) {
        throw "Dependencies installed but vite still unavailable."
    }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js not found."
    Write-Host "Please install Node.js 20+ from https://nodejs.org/"
    Read-Host "Press Enter to exit"
    exit 1
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] npm not found. Reinstall Node.js from https://nodejs.org/"
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host ("Node.js " + (node -v))
Write-Host ("npm " + (npm -v))
Write-Host ""

try {
    if (-not (Test-DependenciesOk)) {
        Write-Host ""
        Write-Host "Installing dependencies, please wait..."
        Write-Host ""
        Install-Dependencies
        Write-Host ""
        Write-Host "Dependencies installed successfully."
        Write-Host ""
    } else {
        Write-Host "Dependencies OK, starting directly..."
        Write-Host ""
    }
} catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)"
    Write-Host ""
    Read-Host "Press Enter to exit"
    exit 1
}

if (-not (Test-Path "public\pack-template\player.js")) {
    Write-Host "Building standalone player template..."
    npm run build:player
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[WARN] Player template build failed. Project pack may be unavailable."
    }
    Write-Host ""
}

Write-Host "Starting dev server: http://localhost:5173"
Write-Host "Close this window to stop."
Write-Host ""

npm run dev

Write-Host ""
Write-Host "Server stopped."
Read-Host "Press Enter to exit"
