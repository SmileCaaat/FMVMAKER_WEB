# Ensure Node.js 20+ is available: use PATH, or install portable build under tools/node
$ErrorActionPreference = 'Stop'

$MinMajor = 20
$BundledVersion = '22.22.0'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$NodeDir = Join-Path $ProjectRoot 'tools\node'

function Test-NodeExe([string]$NodeExe) {
    if (-not (Test-Path -LiteralPath $NodeExe)) { return $false }
    try {
        $version = & $NodeExe -v 2>$null
        if (-not $version) { return $false }
        $major = [int]($version -replace '^v', '' -split '\.' | Select-Object -First 1)
        return $major -ge $MinMajor
    } catch {
        return $false
    }
}

function Install-PortableNode {
    $zipName = "node-v$BundledVersion-win-x64.zip"
    $url = "https://nodejs.org/dist/v$BundledVersion/$zipName"
    $zipPath = Join-Path $env:TEMP $zipName
    $extractRoot = Join-Path $env:TEMP "node-extract-$BundledVersion"

    Write-Host ''
    Write-Host "  [setup] Node.js not found. Downloading v$BundledVersion (portable)..."
    Write-Host "  [setup] This may take a few minutes on first run."
    Write-Host ''

    if (Test-Path $extractRoot) {
        Remove-Item -LiteralPath $extractRoot -Recurse -Force -ErrorAction SilentlyContinue
    }

    try {
        Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing
    } catch {
        Write-Host "  [ERROR] Download failed: $_" -ForegroundColor Red
        Write-Host "  [ERROR] Check network or install Node.js $MinMajor+ from https://nodejs.org/" -ForegroundColor Red
        exit 1
    }

    try {
        Expand-Archive -LiteralPath $zipPath -DestinationPath $extractRoot -Force
    } catch {
        Write-Host "  [ERROR] Extract failed: $_" -ForegroundColor Red
        exit 1
    } finally {
        Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue
    }

    $inner = Get-ChildItem -LiteralPath $extractRoot -Directory | Select-Object -First 1
    if (-not $inner) {
        Write-Host '  [ERROR] Invalid Node archive layout.' -ForegroundColor Red
        exit 1
    }

    $toolsDir = Join-Path $ProjectRoot 'tools'
    New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null
    if (Test-Path -LiteralPath $NodeDir) {
        Remove-Item -LiteralPath $NodeDir -Recurse -Force
    }
    Move-Item -LiteralPath $inner.FullName -Destination $NodeDir

    Remove-Item -LiteralPath $extractRoot -Recurse -Force -ErrorAction SilentlyContinue

    if (-not (Test-NodeExe (Join-Path $NodeDir 'node.exe'))) {
        Write-Host '  [ERROR] Portable Node install verification failed.' -ForegroundColor Red
        exit 1
    }

    Write-Host "  [setup] Node.js installed to tools\node"
    Write-Host ''
}

# Prefer system Node if already OK
$systemNode = Get-Command node -ErrorAction SilentlyContinue
if ($systemNode -and (Test-NodeExe $systemNode.Source)) {
    exit 0
}

# Prefer existing portable Node
$bundledNode = Join-Path $NodeDir 'node.exe'
if (Test-NodeExe $bundledNode) {
    exit 0
}

Install-PortableNode
exit 0
