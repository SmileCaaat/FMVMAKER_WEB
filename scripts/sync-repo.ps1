# Pull latest code from GitHub (replaces downloading ZIP)
param(
    [string]$Branch = '',
    [string]$Proxy = $env:FMV_GIT_PROXY,
    [switch]$Force,
    [switch]$Start
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '========================================'
Write-Host '  FmvMaker Web - Sync from GitHub'
Write-Host '========================================'
Write-Host ''

if (-not (Test-Path 'package.json')) {
    throw 'package.json not found. Run from project root.'
}

if (-not (Test-Path '.git')) {
    Write-Host 'This folder is not a git repo (maybe from ZIP).' -ForegroundColor Yellow
    Write-Host ''
    Write-Host 'First time, clone instead of ZIP:'
    Write-Host '  git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git'
    Write-Host '  cd FMVMAKER_WEB'
    Write-Host ''
    Write-Host 'Then run update.bat / update.sh for future syncs.'
    Write-Host ''
    exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host 'git not found. Install Git for Windows: https://git-scm.com/download/win' -ForegroundColor Red
    exit 1
}

function Invoke-Git {
    param([string[]]$GitArgs)
    if ($Proxy) {
        $out = & git -c "http.proxy=$Proxy" -c "https.proxy=$Proxy" @GitArgs
    } else {
        $out = & git @GitArgs
    }
    if ($LASTEXITCODE -ne 0) {
        throw "git $($GitArgs -join ' ') failed (exit $LASTEXITCODE)"
    }
    return $out
}

$targetBranch = $Branch
if (-not $targetBranch) {
    $targetBranch = (Invoke-Git @('rev-parse', '--abbrev-ref', 'HEAD') | Out-String).Trim()
}

Write-Host "Branch: $targetBranch"
if ($Proxy) {
    Write-Host "Proxy: $Proxy"
}
Write-Host ''

$dirty = (Invoke-Git @('status', '--porcelain') | Out-String).Trim()
$stashed = $false
if ($dirty) {
    if (-not $Force) {
        Write-Host 'Uncommitted changes. Commit first, or pass -Force to stash.' -ForegroundColor Red
        Write-Host ''
        git status -sb
        exit 1
    }
    Write-Host 'sync: git stash...'
    Invoke-Git @('stash', 'push', '-m', 'sync-repo auto stash')
    $stashed = $true
}

$lockBefore = ''
if (Test-Path 'package-lock.json') {
    $lockBefore = (Get-FileHash -Algorithm SHA256 'package-lock.json').Hash
}

Write-Host 'sync: git fetch...'
Invoke-Git @('fetch', 'origin')

Write-Host "sync: git pull origin $targetBranch ..."
Invoke-Git @('pull', '--ff-only', 'origin', $targetBranch)

if ($stashed) {
    Write-Host 'sync: git stash pop...'
    Invoke-Git @('stash', 'pop')
}

$lockAfter = ''
if (Test-Path 'package-lock.json') {
    $lockAfter = (Get-FileHash -Algorithm SHA256 'package-lock.json').Hash
}

$needDeps = $false
if (-not (Test-Path 'node_modules')) {
    Write-Host 'deps: node_modules missing'
    $needDeps = $true
}
if ($lockBefore -and $lockAfter -and $lockBefore -ne $lockAfter) {
    Write-Host 'deps: package-lock.json changed'
    $needDeps = $true
}

if ($needDeps) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        Write-Host 'npm required. Run start.bat first or install Node.js 20+.' -ForegroundColor Red
        exit 1
    }
    Write-Host ''
    Write-Host 'deps: installing...'
    if (Test-Path 'package-lock.json') {
        npm ci
    } else {
        npm install
    }
    if ($LASTEXITCODE -ne 0) {
        throw 'npm install failed. Check network or proxy.'
    }
    Write-Host 'deps: done'
    Write-Host ''
}

if (-not (Test-Path 'public\pack-template\player.js')) {
    Write-Host 'build: npm run build:player ...'
    npm run build:player
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'WARN: build:player failed. Pack may not work.' -ForegroundColor Yellow
    }
    Write-Host ''
}

Write-Host "Done. Synced with origin/$targetBranch." -ForegroundColor Green
Write-Host ''

if ($Start) {
    Write-Host 'Starting dev server http://localhost:5173 ...'
    Write-Host ''
    npm run dev
}
