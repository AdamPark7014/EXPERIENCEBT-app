# Push pumpkin-* images to Hetzner after local docker build completes.
#
# -Images MUST be a single string (comma / space / semicolon separated).
# Nested `pwsh -File … -Images @(a,b)` expands the array so the 2nd item
# binds to -SshKey. Same-process `& script -Images @(…)` is OK, but prefer:
#
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images "pumpkin-admin:latest,pumpkin-taquilla:latest"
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
  all         = "pumpkin-api:latest,pumpkin-worker:latest,pumpkin-web:latest,pumpkin-admin:latest,pumpkin-taquilla:latest"
  frontends   = "pumpkin-web:latest,pumpkin-admin:latest,pumpkin-taquilla:latest"
  api         = "pumpkin-api:latest"
  "api-worker" = "pumpkin-api:latest,pumpkin-worker:latest"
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
  throw "No images to push. Example: -Images 'pumpkin-admin:latest,pumpkin-taquilla:latest' or -Preset frontends"
}

# Detect the classic nested-pwsh @() footgun: 2nd image stole -SshKey.
if ($SshKey -match '^(pumpkin|boletera|experiencebt)-.+:') {
  throw @"
-SshKey looks like an image tag ('$SshKey').
You probably ran: pwsh -File … -Images @(img1, img2)
PowerShell expands @() across nested pwsh so img2 binds to -SshKey.

Fix — pass a comma list or -Preset:
  pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images 'pumpkin-admin:latest,pumpkin-taquilla:latest'
  pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends
"@
}

Write-Host "Images ($($imageList.Count)): $($imageList -join ', ')" -ForegroundColor Cyan

if ($DryRun) {
  Write-Host "DryRun: would docker save → scp → docker load on ${HostName}:$Port" -ForegroundColor Yellow
  Write-Host "  save: $($imageList -join ' ')"
  Write-Host "  scp -i $SshKey -P $Port <tar> root@${HostName}:/tmp/ebt-images.tar"
  Write-Host "  ssh … docker load -i /tmp/ebt-images.tar"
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
$tar = Join-Path $env:TEMP "ebt-images.tar"
if (Test-Path $tar) { Remove-Item $tar -Force }
Write-Host "Saving $($imageList.Count) images → $tar" -ForegroundColor Cyan
docker save -o $tar @imageList
if ($LASTEXITCODE -ne 0) { throw "docker save failed" }
$size = (Get-Item $tar).Length / 1MB
Write-Host ("Archive {0:N1} MB — scp…" -f $size) -ForegroundColor Cyan

scp -i $SshKey -P $Port $tar "root@${HostName}:/tmp/ebt-images.tar"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

ssh -i $SshKey -p $Port "root@$HostName" "docker load -i /tmp/ebt-images.tar && rm -f /tmp/ebt-images.tar && docker images 'pumpkin-*:latest' --format '{{.Repository}}:{{.Tag}} {{.Size}}'"
Remove-Item $tar -Force -ErrorAction SilentlyContinue
Write-Host "Loaded on VPS. Recreate containers (does not touch Traefik):" -ForegroundColor Green
Write-Host "  ssh … 'cd /opt/experiencebt && bash scripts/remote-recreate.sh --dry-run manager taquilla web'"
Write-Host "  # or: bash scripts/remote-recreate.sh manager taquilla web"
Write-Host "Docs: docs/DEPLOY-ITERATE.md"
