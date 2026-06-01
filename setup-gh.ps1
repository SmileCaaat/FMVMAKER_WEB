# GitHub CLI 一次性配置：登录后可由 Cursor Agent 使用 gh 修改仓库简介、PR 等
$ErrorActionPreference = 'Stop'

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Write-Host '[FmvMaker] gh 未安装。请从 https://cli.github.com/ 下载，或让 Agent 自动安装。' -ForegroundColor Yellow
  exit 1
}

Write-Host "[FmvMaker] $(gh --version)"

gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host '[FmvMaker] 请在浏览器中完成 GitHub 登录（只需一次）...' -ForegroundColor Cyan
  gh auth login -h github.com -p https -w
  gh auth setup-git
}

Write-Host '[FmvMaker] 登录状态：' -ForegroundColor Green
gh auth status

$repo = 'SmileCaaat/FMVMAKER_WEB'
Write-Host "[FmvMaker] 更新仓库 About：$repo" -ForegroundColor Cyan
gh repo edit $repo `
  --description 'Browser-based FMV editor & standalone player. Inspired by FireDragonGameStudio/FmvMaker (Unity). Independent web implementation.' `
  --homepage 'https://github.com/FireDragonGameStudio/FmvMaker'

Write-Host '[FmvMaker] 完成。' -ForegroundColor Green
