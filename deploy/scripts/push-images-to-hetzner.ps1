# Push pumpkin-* images to Hetzner after local docker build completes.
# Usage (repo root):
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1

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

$ErrorActionPreference = "Stop"
foreach ($img in $Images) {
  $id = docker images -q $img
  if (-not $id) { throw "Missing local image: $img — wait for deploy/build-images.log ALL_OK" }
}

$tgz = Join-Path $env:TEMP "ebt-images.tgz"
Write-Host "Saving $($Images.Count) images → $tgz" -ForegroundColor Cyan
docker save @Images | gzip > $tgz
if ($LASTEXITCODE -ne 0) { throw "docker save failed" }
$size = (Get-Item $tgz).Length / 1MB
Write-Host ("Archive {0:N1} MB — scp…" -f $size) -ForegroundColor Cyan

scp -i $SshKey -P $Port $tgz "root@${HostName}:/tmp/ebt-images.tgz"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

ssh -i $SshKey -p $Port "root@$HostName" "gunzip -c /tmp/ebt-images.tgz | docker load && rm -f /tmp/ebt-images.tgz && docker images 'pumpkin-*:latest' --format '{{.Repository}}:{{.Tag}} {{.Size}}'"
Write-Host "Loaded on VPS. Next: push updated compose, then remote-up.sh" -ForegroundColor Green
