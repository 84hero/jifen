# 本地端到端验证 jifen 掩码：临时库 + 本地二进制，不碰生产数据
$ErrorActionPreference = 'Stop'
$root = 'F:\code\student\jifen\server-go'
$tmp  = Join-Path $env:TEMP 'jifen-mask-check'
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$db = Join-Path $tmp 'test.db'
Remove-Item -LiteralPath $db -Force -ErrorAction SilentlyContinue

Push-Location $root
& go build -o (Join-Path $tmp 'jifen-api.exe') .
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
Pop-Location

$env:PORT = '8099'
$env:DB_PATH = $db
$env:SESSION_SECRET = 'local-test-secret'
$env:APP_VERSION = '20261154.009'
$proc = Start-Process -FilePath (Join-Path $tmp 'jifen-api.exe') -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2

$base = 'http://127.0.0.1:8099/jifen/api'
$sess = New-Object Microsoft.PowerShell.Commands.WebRequestSession

function PostJson($url, $body) {
  Invoke-RestMethod -Uri $url -Method Post -Body ($body | ConvertTo-Json -Depth 6) -ContentType 'application/json' -WebSession $sess
}
function PatchJson($url, $body) {
  Invoke-RestMethod -Uri $url -Method Patch -Body ($body | ConvertTo-Json -Depth 6) -ContentType 'application/json' -WebSession $sess
}

try {
  PostJson "$base/setup" @{
    familyName = '掩码验证家庭'
    owner      = @{ name = '爸爸'; emoji = '👨'; phone = '18610501890'; password = 'test123456' }
    question   = @{ question = '家里小宠物叫什么'; answer = '验证答案' }
    kids       = @(@{ name = '小朋友'; emoji = '🐻'; birthdate = '2019-05-01' })
  } | Out-Null

  $login = PostJson "$base/auth" @{ action = 'parent-login'; phone = '18610501890'; password = 'test123456' }
  "登录 ok: $($login.ok)"

  $add = PostJson "$base/parents" @{ name = '妈妈'; emoji = '👩'; phone = '15801238733'; password = 'test123456' }
  "新建成员返回手机号: $($add.member.phone)"
  $memberId = $add.member.id

  $settings = Invoke-RestMethod -Uri "$base/parent/settings" -WebSession $sess
  foreach ($p in $settings.parents) { "列表成员: $($p.name) -> $($p.phone)" }
  $raw = ($settings.parents | ForEach-Object { $_.phone }) -join ','
  if ($raw -match '1[3-9]\d{9}') { throw "泄漏完整号码: $raw" }

  PatchJson "$base/members" @{ id = $memberId; name = '妈妈2'; emoji = '👩' } | Out-Null
  $after = Invoke-RestMethod -Uri "$base/parent/settings" -WebSession $sess
  $edited = $after.parents | Where-Object { $_.id -eq $memberId }
  "留空改资料后: $($edited.name) -> $($edited.phone)"

  $reset = PatchJson "$base/parents" @{ id = $memberId; newPassword = 'newpass123' }
  "按 id 重置密码 ok: $($reset.ok)"

  $null = PostJson "$base/auth" @{ action = 'parent-login'; phone = '15801238733'; password = 'newpass123' }
  "新密码可登录: 是"
} finally {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $db -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path $tmp 'jifen-api.exe') -Force -ErrorAction SilentlyContinue
}