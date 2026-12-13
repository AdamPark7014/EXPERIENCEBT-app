# Push experiencebt-* images to Hetzner after local docker build completes.
#
# -Images MUST be a single string (comma / space / semicolon separated).
# Nested `pwsh -File … -Images @(a,b)` expands the array so the 2nd item
# binds to -SshKey. Same-process `& script -Images @(…)` is OK, but prefer:
#
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images "experiencebt-admin:latest,experiencebt-taquilla:latest"
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -DryRun
#
# See docs/DEPLOY-ITERATE.md.

[CmdletBinding()]
param(
  [string] $SshKey = "$env:USERPROFILE\.ssh\id_ed25519_nexara_hetzner",
  [string] $HostName = "5.78.215.109",
  [int] $Port = 2222,
  # Single string — never [string[]] when callers use nested pwsh -File.
  [string] $Images = "",
  [ValidateSet("", "all", "frontends", "api", "api-worker")]
  [string] $Preset = "",
  [switch] $DryRun
)

$ErrorActionPreference = "Stop"

function Split-ImageList([string] $raw) {
  if ([string]::IsNullOrWhiteSpace($raw)) { return @() }
  return @(
    $raw -split '[,;\s]+' |
      ForEach-Object { $_.Trim() } |
      Where-Object { $_ }
  )
}

$presets = @{
  all         = "experiencebt-api:latest,experiencebt-worker:latest,experiencebt-feria-web:latest,experiencebt-admin:latest,experiencebt-taquilla:latest"
  frontends   = "experiencebt-feria-web:latest,experiencebt-admin:latest,experiencebt-taquilla:latest"
  api         = "experiencebt-api:latest"
  "api-worker" = "experiencebt-api:latest,experiencebt-worker:latest"
}

if ($Preset) {
  if ($Images) {
    throw "Pass either -Preset or -Images, not both."
  }
  $Images = $presets[$Preset]
}

if (-not $Images) {
  $Images = $presets["all"]
}

$imageList = @(Split-ImageList $Images)
if ($imageList.Count -eq 0) {
  throw "No images to push. Example: -Images 'experiencebt-admin:latest,experiencebt-taquilla:latest' or -Preset frontends"
}

# Detect the classic nested-pwsh @() footgun: 2nd image stole -SshKey.
if ($SshKey -match '^(pumpkin|boletera|experiencebt)-.+:') {
  throw @"
-SshKey looks like an image tag ('$SshKey').
You probably ran: pwsh -File … -Images @(img1, img2)
PowerShell expands @() across nested pwsh so img2 binds to -SshKey.

Fix — pass a comma list or -Preset:
  pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images 'experiencebt-admin:latest,experiencebt-taquilla:latest'
  pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends
"@
}

Write-Host "Images ($($imageList.Count)): $($imageList -join ', ')" -ForegroundColor Cyan

if ($DryRun) {
  Write-Host "DryRun: would docker save → scp → docker load on ${HostName}:$Port" -ForegroundColor Yellow
  Write-Host "  save: $($imageList -join ' ')"
  Write-Host "  scp -i $SshKey -P $Port <ebt-images-PID-fecha.tar> root@${HostName}:/tmp/ebt-images-PID-fecha.tar"
  Write-Host "  ssh … docker load -i /tmp/ebt-images-PID-fecha.tar (y lo borra)"
  Write-Host "  then: bash /opt/experiencebt/scripts/remote-recreate.sh --dry-run <services>"
  exit 0
}

if (-not (Test-Path $SshKey)) {
  throw "SSH key not found: $SshKey"
}

foreach ($img in $imageList) {
  $id = docker images -q $img
  if (-not $id) { throw "Missing local image: $img — build first (sequential docker/build.ps1 or rebuild-and-push.ps1)" }
}

# Plain tar: Windows shells often lack gzip; docker load accepts uncompressed tar.
# Unique name (PID + time) so two agents pushing at once never share the archive,
# locally or in /tmp on the VPS; removed in finally even when a step fails.
$stamp = "{0}-{1:yyyyMMddHHmmss}" -f $PID, (Get-Date)
$tar = Join-Path $env:TEMP "ebt-images-$stamp.tar"
$remoteTar = "/tmp/ebt-images-$stamp.tar"
$loaded = $false
try {
  Write-Host "Saving $($imageList.Count) images → $tar" -ForegroundColor Cyan
  docker save -o $tar @imageList
  if ($LASTEXITCODE -ne 0) { throw "docker save failed" }
  $size = (Get-Item $tar).Length / 1MB
  Write-Host ("Archive {0:N1} MB — scp…" -f $size) -ForegroundColor Cyan

  scp -i $SshKey -P $Port $tar "root@${HostName}:$remoteTar"
  if ($LASTEXITCODE -ne 0) { throw "scp failed" }

  ssh -i $SshKey -p $Port "root@$HostName" "docker load -i $remoteTar; rc=`$?; rm -f $remoteTar; [ `$rc -eq 0 ] && docker images 'experiencebt-*:latest' --format '{{.Repository}}:{{.Tag}} {{.Size}}'; exit `$rc"
  if ($LASTEXITCODE -ne 0) { throw "docker load failed on VPS" }
  $loaded = $true
}
finally {
  Remove-Item $tar -Force -ErrorAction SilentlyContinue
  # A cut scp can leave a partial archive on the VPS: remove it (best effort).
  if (-not $loaded) { ssh -i $SshKey -p $Port "root@$HostName" "rm -f $remoteTar" 2>$null }
}
Write-Host "Loaded on VPS. Recreate containers (does not touch Traefik):" -ForegroundColor Green
Write-Host "  ssh … 'cd /opt/experiencebt && bash scripts/remote-recreate.sh --dry-run manager taquilla web'"
Write-Host "  # or: bash scripts/remote-recreate.sh manager taquilla web"
Write-Host "Docs: docs/DEPLOY-ITERATE.md"
