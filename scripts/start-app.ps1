$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path "node_modules")) {
  Write-Host "首次运行，正在安装依赖…" -ForegroundColor Yellow
  npm install --no-audit --no-fund
}

$env:BASE_PATH = ''
$env:DB_PATH = Join-Path $root "data\family.db"
$env:PORT = '8080'
if (-not $env:SESSION_SECRET) { $env:SESSION_SECRET = 'family-points-local-secret' }

Write-Host "正在启动 Go API（:8080）…" -ForegroundColor Yellow
$api = Start-Process -FilePath "go" -ArgumentList "run", "." -WorkingDirectory (Join-Path $root "server-go") -PassThru -WindowStyle Hidden

$ip = (
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike "127.*" -and
      $_.IPAddress -notlike "169.254.*" -and
      $_.InterfaceAlias -notmatch "vEthernet|VMware|Hyper-V|Loopback|Mihomo|Tailscale|ZeroTier" -and
      (
        $_.IPAddress -like "192.168.*" -or
        $_.IPAddress -like "10.*" -or
        $_.IPAddress -match "^172\.(1[6-9]|2[0-9]|3[0-1])\."
      )
    } |
    Select-Object -First 1
).IPAddress

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host " 优+心愿罐已启动" -ForegroundColor Green
Write-Host " 本机：http://localhost:3000" -ForegroundColor Green
if ($ip) { Write-Host " 手机/iPad（同一 WiFi）：http://${ip}:3000" -ForegroundColor Green }
Write-Host " 关闭窗口即停止服务" -ForegroundColor Green
Write-Host "======================================" -ForegroundColor Green
Write-Host ""

try {
  npm run dev -- -H 0.0.0.0 -p 3000
} finally {
  if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
}
