$ErrorActionPreference = 'Stop'
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$arch = switch ($arch) {
    'AMD64' { 'x64' }
    'ARM64' { 'arm64' }
    default { throw "不支持的 Windows 架构 $arch，需要 x64 或 ARM64。" }
}
$tools = Join-Path (Split-Path -Parent $PSScriptRoot) 'tools'
$portable = Join-Path $tools 'node'
function Test-StartupRuntime([string]$dir) {
    $oldPath = $env:Path
    try {
        if ($dir) { $env:Path = "$dir;$oldPath" }
        $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
        $npm = (Get-Command npm.cmd -CommandType Application | Select-Object -First 1).Source
        if ($dir -and ((Split-Path $node) -ne $dir -or (Split-Path $npm) -ne $dir)) { return $false }
        $version = & $node -p "process.arch+' '+process.versions.node" 2>$null
        if ($LASTEXITCODE -or $version -notmatch "^$arch (.+)$" -or [version]$Matches[1] -lt [version]'20.19.0') { return $false }
        $nv = & $npm -v 2>$null
        if ($LASTEXITCODE -or $nv -notmatch '^\d+\.') { return $false }
        Write-Host "Node $version / npm $nv"
        return $true
    } catch { return $false }
    finally { $env:Path = $oldPath }
}
if (Test-StartupRuntime '') { return }
if (!(Test-StartupRuntime $portable)) {
    $hash = if ($arch -eq 'arm64') { '5b44fd410df7b4cd0a1891a05a7b606f8fb7d8786a94997b996a372e82478d7a' } else { 'c97fa376d2becdc8863fcd3ca2dd9a83a9f3468ee7ccf7a6d076ec66a645c77a' }
    $name = "node-v22.22.0-win-$arch"
    $temp = Join-Path $tools ([guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Path $temp -Force | Out-Null
    $zip = Join-Path $temp 'node.zip'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    try {
        $ok = $false
        foreach ($base in 'https://nodejs.org/dist','https://npmmirror.com/mirrors/node') {
            try {
                Write-Host "下载便携版 $name ($base)"
                Invoke-WebRequest "$base/v22.22.0/$name.zip" -UseBasicParsing -OutFile $zip -TimeoutSec 120
                if ((Get-FileHash -LiteralPath $zip).Hash -ne $hash) { throw 'SHA256 校验失败' }
                $ok = $true
                break
            } catch { Write-Warning "$_" }
        }
        if (!$ok) { throw '便携版 Node 下载失败，请检查网络或将完整运行环境放入 tools\node。' }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($zip,$temp)
        $candidate = Join-Path $temp $name
        if (!(Test-StartupRuntime $candidate)) { throw '下载的 Node 或 npm 无法运行。' }
        if (Test-Path -LiteralPath $portable) { Move-Item -LiteralPath $portable -Destination "$portable.bak-$([guid]::NewGuid())" }
        Move-Item -LiteralPath $candidate -Destination $portable
    } finally { Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue }
}
$env:Path = "$portable;$env:Path"
