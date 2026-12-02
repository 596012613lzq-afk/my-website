# 老头的小站 · 仓库自动备份
# 作用：把 GitHub 上的整个仓库打包下载到 D:\Backups\my-website，只保留最近 14 份。
# 由计划任务「老头的小站-自动备份」每天调用，也可以手动运行。

$ErrorActionPreference = 'Stop'

$repo   = '596012613lzq-afk/my-website'
$branch = 'main'
$dest   = 'D:\Backups\my-website'
$keep   = 14

New-Item -ItemType Directory -Force -Path $dest | Out-Null

$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$zip   = Join-Path $dest ("my-website-{0}.zip" -f $stamp)
$url   = "https://codeload.github.com/$repo/zip/refs/heads/$branch"

try {
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -TimeoutSec 120
} catch {
  Write-Output ("备份失败：{0}" -f $_.Exception.Message)
  exit 1
}

$size = (Get-Item -LiteralPath $zip).Length
if ($size -lt 10000) {
  Write-Output ("备份文件异常（{0} 字节），已删除" -f $size)
  Remove-Item -LiteralPath $zip -Force
  exit 1
}

# 只保留最近 N 份
Get-ChildItem -LiteralPath $dest -Filter 'my-website-*.zip' |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $keep |
  Remove-Item -Force

$log = Join-Path $dest 'backup.log'
Add-Content -LiteralPath $log -Value ("{0}  备份完成 {1} ({2:N0} KB)" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), (Split-Path $zip -Leaf), ($size / 1KB)) -Encoding utf8

Write-Output ("备份完成：{0}（{1:N0} KB）" -f $zip, ($size / 1KB))
