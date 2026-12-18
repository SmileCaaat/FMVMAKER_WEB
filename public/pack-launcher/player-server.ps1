# FmvMaker pack player - local static server (no Node required)
param([int]$PreferredPort = 8080, [switch]$NoBrowser)

$Root = $PSScriptRoot

$Mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.mp4'  = 'video/mp4'
  '.webm' = 'video/webm'
  '.ogg'  = 'video/ogg'
  '.mp3'  = 'audio/mpeg'
  '.wav'  = 'audio/wav'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.gif'  = 'image/gif'
  '.webp' = 'image/webp'
  '.svg'  = 'image/svg+xml'
  '.txt'  = 'text/plain; charset=utf-8'
  '.woff2' = 'font/woff2'
}

function Get-Mime([string]$ext) {
  if ($Mime.ContainsKey($ext)) { return $Mime[$ext] }
  return 'application/octet-stream'
}

function Get-PortCandidates([int]$preferred) {
  $list = New-Object System.Collections.Generic.List[int]
  [void]$list.Add($preferred)
  for ($p = 8081; $p -le 8099; $p++) {
    if ($p -ne $preferred) { [void]$list.Add($p) }
  }
  foreach ($p in @(8765, 8877, 9000, 9080)) {
    if (-not $list.Contains($p)) { [void]$list.Add($p) }
  }
  return $list
}

function Try-StartListener([int]$port) {
  $listener = New-Object System.Net.HttpListener
  $prefix = "http://127.0.0.1:$port/"
  $listener.Prefixes.Add($prefix)
  try {
    $listener.Start()
    return @{ Listener = $listener; Port = $port; Prefix = $prefix }
  } catch {
    try { $listener.Close() } catch { }
    return $null
  }
}

$started = $null
foreach ($port in (Get-PortCandidates $PreferredPort)) {
  $started = Try-StartListener $port
  if ($started) { break }
}

if (-not $started) {
  Write-Host ''
  Write-Host '  Could not start local player (ports 8080-8099 tried).' -ForegroundColor Yellow
  Write-Host '  Common fixes:'
  Write-Host '    1) Close other black player windows from earlier'
  Write-Host '    2) Quit apps that use port 8080 (some Java / dev tools)'
  Write-Host '    3) Right-click launcher bat -> Run as administrator'
  Write-Host ''
  Write-Host '  Port 8080 status:'
  try {
    $lines = netstat -ano | Select-String ':8080\s'
    if ($lines) { $lines | ForEach-Object { Write-Host "    $_" } }
    else { Write-Host '    (nothing listening on 8080)' }
  } catch {
    Write-Host '    (could not check)'
  }
  Write-Host ''
  exit 1
}

$listener = $started.Listener
$Port = $started.Port
$url = "http://127.0.0.1:$Port/"

Write-Host ''
Write-Host '  ========================================'
Write-Host '  Player started.'
if ($Port -ne $PreferredPort) {
  Write-Host "  Note: port $PreferredPort was busy, using port $Port instead."
}
Write-Host "  Browser: $url"
Write-Host '  Close this window to stop.'
Write-Host '  ========================================'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

$rootFull = [IO.Path]::GetFullPath($Root).TrimEnd('\') + '\'

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $fs = $null
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
      $rel = $rel.Replace('/', [IO.Path]::DirectorySeparatorChar)
      $file = [IO.Path]::GetFullPath((Join-Path $Root $rel))
      if (-not $file.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase)) {
        $ctx.Response.StatusCode = 403
        $ctx.Response.Close()
        continue
      }
      if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        $ctx.Response.StatusCode = 404
        $ctx.Response.Close()
        continue
      }
      $ext = [IO.Path]::GetExtension($file).ToLowerInvariant()
      $ctx.Response.StatusCode = 200
      $ctx.Response.ContentType = Get-Mime $ext
      $fs = [IO.File]::OpenRead($file)
      $ctx.Response.Headers.Add('Accept-Ranges', 'bytes')
      $first = 0L
      $last = $fs.Length - 1
      $range = $ctx.Request.Headers['Range']
      if ($range -match '^bytes=(\d*)-(\d*)$' -and ($Matches[1] -or $Matches[2])) {
        if ($Matches[1]) {
          $first = [long]$Matches[1]
          if ($Matches[2]) { $last = [Math]::Min($last, [long]$Matches[2]) }
        } else {
          $first = [Math]::Max(0L, $fs.Length - [long]$Matches[2])
        }
        if ($first -gt $last) {
          $ctx.Response.StatusCode = 416
          $ctx.Response.Headers.Add('Content-Range', "bytes */$($fs.Length)")
          continue
        }
        $ctx.Response.StatusCode = 206
        $ctx.Response.Headers.Add('Content-Range', "bytes $first-$last/$($fs.Length)")
        $fs.Position = $first
      }
      $remaining = $last - $first + 1
      $ctx.Response.ContentLength64 = $remaining
      if ($ctx.Request.HttpMethod -eq 'HEAD') { continue }
      if ($last -eq ($fs.Length - 1)) {
        $fs.CopyTo($ctx.Response.OutputStream)
      } else {
        $buffer = New-Object byte[] 131072
        while ($remaining -gt 0) {
          $read = $fs.Read($buffer, 0, [int][Math]::Min($remaining, [long]$buffer.Length))
          if ($read -eq 0) { break }
          $ctx.Response.OutputStream.Write($buffer, 0, $read)
          $remaining -= $read
        }
      }
    } catch {
      try { $ctx.Response.StatusCode = 500 } catch { }
    } finally {
      if ($fs) { $fs.Dispose() }
      try { $ctx.Response.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
