# Push ExperienceBT compose + env EXAMPLE to Hetzner (no secrets, no DNS, no compose up).
# Usage (from repo root):
#   pwsh -File deploy/scripts/push-to-hetzner.ps1
# Optional:
#   pwsh -File deploy/scripts/push-to-hetzner.ps1 -RemoteDir /opt/experiencebt

[CmdletBinding()]
param(
  [string] $HostName = "5.78.215.109",
  [int] $Port = 2222,
  [string] $User = "root",
  [string] $IdentityFile = "$env:USERPROFILE\.ssh\id_ed25519_nexara_hetzner",
  [string] $RemoteDir = "/opt/experiencebt"
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Compose = Join-Path $Root "deploy\experiencebt-platform.yml"
$EnvExample = Join-Path $Root "deploy\.env.example"
$RemoteUp = Join-Path $Root "deploy\scripts\remote-up.sh"
$RemoteRecreate = Join-Path $Root "deploy\scripts\remote-recreate.sh"
$DeployReadme = Join-Path $Root "deploy\README.md"
$IterateDoc = Join-Path $Root "docs\DEPLOY-ITERATE.md"

foreach ($f in @($Compose, $EnvExample, $RemoteUp, $RemoteRecreate, $IdentityFile)) {
  if (-not (Test-Path $f)) { throw "Missing: $f" }
}

$sshTarget = "${User}@${HostName}"
$sshArgs = @("-i", $IdentityFile, "-p", "$Port", "-o", "StrictHostKeyChecking=accept-new")
$scpBase = @("-i", $IdentityFile, "-P", "$Port", "-o", "StrictHostKeyChecking=accept-new")

Write-Host "==> mkdir $RemoteDir on $HostName" -ForegroundColor Cyan
& ssh @sshArgs $sshTarget "mkdir -p '$RemoteDir/scripts' && chmod 755 '$RemoteDir'"
if ($LASTEXITCODE -ne 0) { throw "ssh mkdir failed" }

Write-Host "==> scp compose + env.example + remote-*.sh (+ iterate doc if present)" -ForegroundColor Cyan
& scp @scpBase $Compose "${sshTarget}:${RemoteDir}/experiencebt-platform.yml"
if ($LASTEXITCODE -ne 0) { throw "scp compose failed" }
& scp @scpBase $EnvExample "${sshTarget}:${RemoteDir}/.env.example"
if ($LASTEXITCODE -ne 0) { throw "scp env.example failed" }
& scp @scpBase $RemoteUp "${sshTarget}:${RemoteDir}/scripts/remote-up.sh"
if ($LASTEXITCODE -ne 0) { throw "scp remote-up.sh failed" }
& scp @scpBase $RemoteRecreate "${sshTarget}:${RemoteDir}/scripts/remote-recreate.sh"
if ($LASTEXITCODE -ne 0) { throw "scp remote-recreate.sh failed" }
if (Test-Path $DeployReadme) {
  & scp @scpBase $DeployReadme "${sshTarget}:${RemoteDir}/README.md"
}
if (Test-Path $IterateDoc) {
  & ssh @sshArgs $sshTarget "mkdir -p '$RemoteDir/docs'"
  & scp @scpBase $IterateDoc "${sshTarget}:${RemoteDir}/docs/DEPLOY-ITERATE.md"
}

Write-Host "==> remote chmod + listing" -ForegroundColor Cyan
& ssh @sshArgs $sshTarget @"
chmod 644 '$RemoteDir/experiencebt-platform.yml' '$RemoteDir/.env.example'
chmod 755 '$RemoteDir/scripts/remote-up.sh' '$RemoteDir/scripts/remote-recreate.sh'
# Do NOT overwrite an existing .env (may contain secrets).
if [ ! -f '$RemoteDir/.env' ]; then
  echo '(no .env yet — copy from .env.example on the VPS when ready)'
else
  echo '(.env already present — left untouched)'
fi
ls -la '$RemoteDir' '$RemoteDir/scripts'
"@

Write-Host ""
Write-Host "Done. Iterate: docs/DEPLOY-ITERATE.md | first bring-up: docs/DEPLOY-HETZNER-TERROR.md" -ForegroundColor Green
Write-Host "  - Build/load images BEFORE docker compose up"
Write-Host "  - Recreate only: bash $RemoteDir/scripts/remote-recreate.sh --dry-run manager taquilla web"
Write-Host "  - Fill $RemoteDir/.env from .env.example (no MP secrets required for smoke)"
Write-Host "  - Do NOT change GoDaddy / apex / admin / demo / panel / Traefik"
Write-Host "  - First Traefik ACME should use STAGING CA (manual; not this script)"
