param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
try {
    $logDir = Join-Path $PSScriptRoot 'logs'
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
    Start-Transcript -Path (Join-Path $logDir 'startup.log') -Force | Out-Null
    & "$PSScriptRoot\scripts\ensure-node.ps1"
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $ErrorActionPreference = 'Continue'
    & node.exe scripts/startup.cjs 2>&1 | ForEach-Object { Write-Host "$_" }
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -ne 0) { throw '环境检查失败，请查看上面的错误和 logs\startup.log。' }
    Stop-Transcript | Out-Null
    if (!$CheckOnly) {
        Write-Host '启动服务，默认端口 5173，若被占用将自动顺延。'
        & npm.cmd run dev
        exit $LASTEXITCODE
    }
} catch {
    Write-Host "[错误] $_" -ForegroundColor Red
    Stop-Transcript -ErrorAction SilentlyContinue | Out-Null
    exit 1
}
