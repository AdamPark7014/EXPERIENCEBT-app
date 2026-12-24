# Build a Boletera image using docker/.dockerignore (repo-root context).
# The Docker CLI here does not support --ignorefile; this script temporarily
# replaces the root .dockerignore contents and always restores the original.
#
# HARD RULE: never run two docker/build.ps1 (or build.sh) in parallel on the
# same checkout. Both swap root .dockerignore; racing builds corrupt context
# and/or leave the wrong ignore file behind. Use a sequential loop or
# deploy/scripts/rebuild-and-push.ps1 instead.
#
# Usage (from repo root or docker/):
#   ./docker/build.ps1 -Dockerfile docker/api.Dockerfile -Tag experiencebt-api:latest
#   ./docker/build.ps1 -Dockerfile docker/web.Dockerfile -Tag experiencebt-feria-web:latest -BuildArgs @{ NEXT_PUBLIC_API_URL = "https://feriapuebla.experiencebt.com.mx/api/v1" }

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string] $Dockerfile,

  [Parameter(Mandatory = $true)]
  [string] $Tag,

  [string] $Target,

  [hashtable] $BuildArgs = @{},

  [string[]] $ExtraArgs = @()
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DockerIgnore = Join-Path $Root ".dockerignore"
$PreferredIgnore = Join-Path $PSScriptRoot ".dockerignore"
$LockPath = Join-Path $PSScriptRoot ".build.lock"

if (-not (Test-Path (Join-Path $Root $Dockerfile)) -and -not (Test-Path $Dockerfile)) {
  throw "Dockerfile not found: $Dockerfile"
}

$df = if (Test-Path $Dockerfile) { (Resolve-Path $Dockerfile).Path } else { (Resolve-Path (Join-Path $Root $Dockerfile)).Path }

# Exclusive lock (mkdir) — parallel builds race on root .dockerignore swap.
# Same path as build.sh so mixed pwsh/sh cannot race each other.
$lockHeld = $false
try {
  New-Item -ItemType Directory -Path $LockPath -ErrorAction Stop | Out-Null
  $lockHeld = $true
}
catch {
  throw @"
Another docker/build.ps1 (or build.sh) holds $LockPath.
Do NOT parallel-build: root .dockerignore is swapped for the preferred list
and racing jobs corrupt each other. Build sequentially, e.g.:

  pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends

If no build is running, remove the stale lock: Remove-Item -Recurse $LockPath
"@
}

$hadIgnore = Test-Path $DockerIgnore
$originalIgnore = if ($hadIgnore) { [System.IO.File]::ReadAllText($DockerIgnore) } else { $null }
$preferred = [System.IO.File]::ReadAllText($PreferredIgnore)

Push-Location $Root
try {
  [System.IO.File]::WriteAllText($DockerIgnore, $preferred)

  $cmd = @("build", "-f", $df, "-t", $Tag)
  if ($Target) { $cmd += @("--target", $Target) }
  foreach ($key in $BuildArgs.Keys) {
    $cmd += @("--build-arg", "$key=$($BuildArgs[$key])")
  }
  if ($ExtraArgs.Count -gt 0) { $cmd += $ExtraArgs }
  $cmd += "."

  Write-Host ">> docker $($cmd -join ' ')" -ForegroundColor Cyan
  & docker @cmd
  if ($LASTEXITCODE -ne 0) { throw "docker build failed with exit $LASTEXITCODE" }
}
finally {
  if ($null -ne $originalIgnore) {
    [System.IO.File]::WriteAllText($DockerIgnore, $originalIgnore)
  }
  elseif ((Test-Path $DockerIgnore) -and -not $hadIgnore) {
    Remove-Item -Force $DockerIgnore -ErrorAction SilentlyContinue
  }
  if ($lockHeld) {
    Remove-Item -Recurse -Force $LockPath -ErrorAction SilentlyContinue
  }
  Pop-Location
}
