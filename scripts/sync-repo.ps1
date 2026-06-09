# 从 GitHub 拉取最新代码（替代手动下载 ZIP）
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
Write-Host '  FmvMaker Web — 更新源代码'
Write-Host '========================================'
Write-Host ''

if (-not (Test-Path 'package.json')) {
    throw '未找到 package.json，请在项目根目录运行。'
}

if (-not (Test-Path '.git')) {
    Write-Host '[提示] 本目录不是 Git 仓库（可能是 ZIP 解压）。' -ForegroundColor Yellow
    Write-Host ''
    Write-Host '建议首次用克隆代替 ZIP：'
    Write-Host '  git clone https://github.com/SmileCaaat/FMVMAKER_WEB.git'
    Write-Host '  cd FMVMAKER_WEB'
    Write-Host ''
    Write-Host '之后双击「更新.bat」或运行本脚本即可同步，无需再下载 ZIP。'
    Write-Host ''
    exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host '[错误] 未找到 git。请安装 Git for Windows：https://git-scm.com/download/win' -ForegroundColor Red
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
        throw "git $($GitArgs -join ' ') 失败（exit $LASTEXITCODE）"
    }
    return $out
}

$targetBranch = $Branch
if (-not $targetBranch) {
    $targetBranch = (Invoke-Git @('rev-parse', '--abbrev-ref', 'HEAD') | Out-String).Trim()
}

Write-Host "目标分支: $targetBranch"
if ($Proxy) {
    Write-Host "代理: $Proxy"
}
Write-Host ''

$dirty = (Invoke-Git @('status', '--porcelain') | Out-String).Trim()
$stashed = $false
if ($dirty) {
    if (-not $Force) {
        Write-Host '[错误] 存在未提交的本地修改。请先 commit，或加参数 -Force 暂存后更新。' -ForegroundColor Red
        Write-Host ''
        git status -sb
        exit 1
    }
    Write-Host '[sync] 暂存本地修改 (git stash)...'
    Invoke-Git @('stash', 'push', '-m', 'sync-repo auto stash')
    $stashed = $true
}

$lockBefore = ''
if (Test-Path 'package-lock.json') {
    $lockBefore = (Get-FileHash -Algorithm SHA256 'package-lock.json').Hash
}

Write-Host '[sync] git fetch...'
Invoke-Git @('fetch', 'origin')

Write-Host "[sync] git pull origin $targetBranch ..."
Invoke-Git @('pull', '--ff-only', 'origin', $targetBranch)

if ($stashed) {
    Write-Host '[sync] 恢复暂存 (git stash pop)...'
    Invoke-Git @('stash', 'pop')
}

$lockAfter = ''
if (Test-Path 'package-lock.json') {
    $lockAfter = (Get-FileHash -Algorithm SHA256 'package-lock.json').Hash
}

$needDeps = $false
if (-not (Test-Path 'node_modules')) {
    Write-Host '[deps] node_modules 缺失'
    $needDeps = $true
}
if ($lockBefore -and $lockAfter -and $lockBefore -ne $lockAfter) {
    Write-Host '[deps] package-lock.json 已变更'
    $needDeps = $true
}

if ($needDeps) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        Write-Host '[错误] 需要 npm 安装依赖。请先运行「启动.bat」或安装 Node.js 20+。' -ForegroundColor Red
        exit 1
    }
    Write-Host ''
    Write-Host '[deps] 安装依赖...'
    if (Test-Path 'package-lock.json') {
        npm ci
    } else {
        npm install
    }
    if ($LASTEXITCODE -ne 0) {
        throw '依赖安装失败，请检查网络或代理。'
    }
    Write-Host '[deps] 完成'
    Write-Host ''
}

if (-not (Test-Path 'public\pack-template\player.js')) {
    Write-Host '[build] 生成独立播放器模板...'
    npm run build:player
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[WARN] build:player 失败，打包功能可能不可用。' -ForegroundColor Yellow
    }
    Write-Host ''
}

Write-Host '[完成] 已与 origin/$targetBranch 同步。' -ForegroundColor Green
Write-Host ''

if ($Start) {
    Write-Host '启动开发服务器 http://localhost:5173 ...'
    Write-Host ''
    npm run dev
}
