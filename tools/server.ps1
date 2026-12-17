# Tiny local web server for Windows, started by "Buka-di-Windows.bat".
# Uses only what ships with Windows (PowerShell), so nothing needs to be installed.
# It serves this folder at http://localhost:8000 and opens the browser.
# Close the black window to stop it.

$ErrorActionPreference = "Stop"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
if (-not $root.EndsWith([IO.Path]::DirectorySeparatorChar)) { $root += [IO.Path]::DirectorySeparatorChar }

# File types the browser needs to know about (JavaScript modules refuse to load without the right one).
$types = @{
  ".html" = "text/html; charset=utf-8"; ".js" = "text/javascript; charset=utf-8"; ".mjs" = "text/javascript; charset=utf-8"
  ".css" = "text/css; charset=utf-8"; ".json" = "application/json; charset=utf-8"; ".svg" = "image/svg+xml"
  ".png" = "image/png"; ".jpg" = "image/jpeg"; ".wasm" = "application/wasm"; ".md" = "text/plain; charset=utf-8"
  ".txt" = "text/plain; charset=utf-8"; ".ico" = "image/x-icon"
}

# Use port 8000, or the next free one if something else is already using it.
$listener = $null
foreach ($p in 8000..8020) {
  try {
    $l = New-Object System.Net.HttpListener
    $l.Prefixes.Add("http://localhost:$p/")
    $l.Start()
    $listener = $l; $port = $p; break
  } catch { }
}
if (-not $listener) { Write-Host "Tidak bisa membuka port 8000-8020. Restart komputer lalu coba lagi."; exit 1 }

$url = "http://localhost:$port/"
Write-Host ""
Write-Host "  Ku Icon Animator sudah jalan di $url" -ForegroundColor Green
Write-Host "  JANGAN tutup jendela ini selama app dipakai." -ForegroundColor Yellow
Write-Host "  Selesai? Tutup jendela ini saja."
Write-Host ""
if ($env:KU_NO_BROWSER -ne "1") { Start-Process $url }

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart("/")
    if ($rel -eq "") { $rel = "index.html" }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ([IO.Directory]::Exists($file)) { $file = Join-Path $file "index.html" }
    # Only files inside this folder, never anything else on the computer.
    if (-not $file.StartsWith($root) -or -not [IO.File]::Exists($file)) {
      $res.StatusCode = 404
      $bytes = [Text.Encoding]::UTF8.GetBytes("Tidak ditemukan")
    } else {
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { "application/octet-stream" }
      $bytes = [IO.File]::ReadAllBytes($file)
    }
    # Always send the newest version, so edits show up after a normal refresh.
    $res.AddHeader("Cache-Control", "no-store")
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {
    $res.StatusCode = 500
  } finally {
    $res.OutputStream.Close()
  }
}
