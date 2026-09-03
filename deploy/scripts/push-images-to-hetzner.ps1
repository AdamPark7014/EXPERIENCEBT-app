# Push pumpkin-* images to Hetzner after local docker build completes.
# Usage (repo root):
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images pumpkin-admin:latest,pumpkin-taquilla:latest
# Note: pass multiple images as a comma list (or @(...) in the SAME process).
# Do NOT expand @() across a nested `pwsh -File` call — the 2nd item binds to -SshKey.

[CmdletBinding()]
param(
  [string] $SshKey = "$env:USERPROFILE\.ssh\id_ed25519_nexara_hetzner",
  [string] $HostName = "5.78.215.109",
  [int] $Port = 2222,
  [string[]] $Images = @(
    "pumpkin-api:latest",
    "pumpkin-worker:latest",
    "pumpkin-web:latest",
    "pumpkin-admin:latest",
    "pumpkin-taquilla:latest"
  )
)

if ($Images.Count -eq 1 -and $Images[0] -match ',') {
  $Images = @($Images[0].Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
}

$ErrorActionPreference = "Stop"
foreach ($img in $Images) {
  $id = docker images -q $img
  if (-not $id) { throw "Missing local image: $img — wait for deploy/build-images.log ALL_OK" }
}

# Plain tar: Windows shells often lack gzip; docker load accepts uncompressed tar.
$tar = Join-Path $env:TEMP "ebt-images.tar"
if (Test-Path $tar) { Remove-Item $tar -Force }
Write-Host "Saving $($Images.Count) images → $tar" -ForegroundColor Cyan
# Explicit array expansion: avoid PowerShell eating -Images @(...) into a single arg.
$imageList = @($Images | ForEach-Object { "$_" })
docker save -o $tar @imageList
if ($LASTEXITCODE -ne 0) { throw "docker save failed" }
$size = (Get-Item $tar).Length / 1MB
Write-Host ("Archive {0:N1} MB — scp…" -f $size) -ForegroundColor Cyan

scp -i $SshKey -P $Port $tar "root@${HostName}:/tmp/ebt-images.tar"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

ssh -i $SshKey -p $Port "root@$HostName" "docker load -i /tmp/ebt-images.tar && rm -f /tmp/ebt-images.tar && docker images 'pumpkin-*:latest' --format '{{.Repository}}:{{.Tag}} {{.Size}}'"
Remove-Item $tar -Force -ErrorAction SilentlyContinue
Write-Host "Loaded on VPS. Next: push updated compose, then remote-up.sh" -ForegroundColor Green
