# Sequential rebuild (+ optional push) for Hetzner iteration.
# NEVER parallel-builds — docker/build.ps1 swaps root .dockerignore.
#
# Builds run for real when you invoke this script (needs Docker).
# Push defaults off; use -Push to transfer, or -DryRunPush to print save/scp only.
# Does NOT SSH recreate / touch Traefik / DNS / secrets.
#
# Usage (repo root):
#   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends
#   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends -Push
#   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends -DryRunPush
#   pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset api -Push
#
# Push-only dry-run (no build): 
#   pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends -DryRun
#
# See docs/DEPLOY-ITERATE.md

[CmdletBinding()]
param(
  [ValidateSet("frontends", "web", "manager", "taquilla", "api", "api-worker", "all")]
  [string] $Preset = "frontends",

  [string] $ApiPublicBase = "https://feriapuebla.experiencebt.com.mx",

  # When set, run push-images-to-hetzner.ps1 after successful builds.
  [switch] $Push,

  # Forwarded to push script (print save/scp only).
  [switch] $DryRunPush,

  [string] $SshKey = "$env:USERPROFILE\.ssh\id_ed25519_nexara_hetzner",
  [string] $HostName = "5.78.215.109",
  [int] $Port = 2222
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPs1 = Join-Path $Root "docker\build.ps1"

if (-not (Test-Path $BuildPs1)) { throw "Missing $BuildPs1" }

$apiV1 = "$ApiPublicBase/api/v1"

# Ordered jobs: Dockerfile, Tag, optional BuildArgs hashtable
$catalog = [ordered]@{
  api = @{
    Dockerfile = "docker/api.Dockerfile"
    Tag        = "experiencebt-api:latest"
    BuildArgs  = @{}
    Services   = @("api")
  }
  worker = @{
    Dockerfile = "docker/worker.Dockerfile"
    Tag        = "experiencebt-worker:latest"
    BuildArgs  = @{}
    Services   = @("worker")
  }
  web = @{
    Dockerfile = "docker/web.Dockerfile"
    Tag        = "experiencebt-feria-web:latest"
    BuildArgs  = @{
      NEXT_PUBLIC_API_URL = $apiV1
      NEXT_PUBLIC_WEB_URL = $ApiPublicBase
    }
    Services   = @("web")
  }
  manager = @{
    Dockerfile = "docker/admin.Dockerfile"
    Tag        = "experiencebt-admin:latest"
    BuildArgs  = @{
      NEXT_PUBLIC_ADMIN_API_URL = $apiV1
    }
    Services   = @("manager")
  }
  taquilla = @{
    Dockerfile = "docker/taquilla.Dockerfile"
    Tag        = "experiencebt-taquilla:latest"
    BuildArgs  = @{
      NEXT_PUBLIC_API_URL = $apiV1
    }
    Services   = @("taquilla")
  }
}

$presetKeys = @{
  frontends  = @("web", "manager", "taquilla")
  web        = @("web")
  manager    = @("manager")
  taquilla   = @("taquilla")
  api        = @("api")
  "api-worker" = @("api", "worker")
  all        = @("api", "worker", "web", "manager", "taquilla")
}

$keys = $presetKeys[$Preset]
$tags = @()
$services = @()

Write-Host "==> Sequential build preset=$Preset (dockerignore lock safe)" -ForegroundColor Cyan
$swAll = [System.Diagnostics.Stopwatch]::StartNew()

foreach ($key in $keys) {
  $job = $catalog[$key]
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  Write-Host "---- build $($job.Tag) ----" -ForegroundColor Yellow
  $args = @{
    Dockerfile = $job.Dockerfile
    Tag        = $job.Tag
  }
  if ($job.BuildArgs.Count -gt 0) {
    $args["BuildArgs"] = $job.BuildArgs
  }
  & $BuildPs1 @args
  $sw.Stop()
  Write-Host ("OK {0} in {1:N1}s" -f $job.Tag, $sw.Elapsed.TotalSeconds) -ForegroundColor Green
  $tags += $job.Tag
  $services += $job.Services
}

$swAll.Stop()
Write-Host ("==> Built {0} image(s) in {1:N1}s" -f $tags.Count, $swAll.Elapsed.TotalSeconds) -ForegroundColor Green

$imageCsv = ($tags -join ",")
$svcArgs = ($services | Select-Object -Unique) -join " "

if ($Push -or $DryRunPush) {
  $pushScript = Join-Path $PSScriptRoot "push-images-to-hetzner.ps1"
  $pushArgs = @{
    Images   = $imageCsv
    SshKey   = $SshKey
    HostName = $HostName
    Port     = $Port
  }
  if ($DryRunPush -or -not $Push) {
    $pushArgs["DryRun"] = $true
  }
  if ($DryRunPush -and -not $Push) {
    Write-Host "==> DryRunPush (no scp)" -ForegroundColor Yellow
  }
  elseif (-not $Push) {
    Write-Host "==> Push not requested — showing push dry-run. Re-run with -Push to transfer." -ForegroundColor Yellow
    $pushArgs["DryRun"] = $true
  }
  & $pushScript @pushArgs
}
else {
  Write-Host ""
  Write-Host "Next (push — comma list, not @()):" -ForegroundColor Cyan
  Write-Host "  pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images '$imageCsv'"
  Write-Host "Or re-run this script with -Push"
}

Write-Host ""
Write-Host "After images are on the VPS, recreate (no Traefik / no DNS):" -ForegroundColor Cyan
Write-Host "  ssh -i $SshKey -p $Port root@$HostName"
Write-Host "  cd /opt/experiencebt && bash scripts/remote-recreate.sh --dry-run $svcArgs"
Write-Host "  cd /opt/experiencebt && bash scripts/remote-recreate.sh $svcArgs"
Write-Host ""
Write-Host "Clean API (drop entrypoint-clean overlay): docs/DEPLOY-ITERATE.md § API limpia"
Write-Host "Docs: docs/DEPLOY-ITERATE.md"
