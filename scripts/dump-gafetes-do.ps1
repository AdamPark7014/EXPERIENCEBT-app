#Requires -Version 5.1
<#
.SYNOPSIS
  Off-box dump of DigitalOcean gafetes DB + media (read-only on the droplet).

.DESCRIPTION
  SSH to root@147.182.128.128, pg_dump postgres_registro_db / bd_pruebas,
  and copy irreplaceable gafete PDFs. Does NOT stop containers, does NOT
  compose down, does NOT touch volumes, does NOT import anything.

  Blocked today if KeyPath is the Hetzner key (id_ed25519_nexara_hetzner):
  DO needs its own private key. See docs/DUMP-DO.md.

.NOTES
  Never: docker compose down -v
  Next step after a successful dump: docs/IMPORT-DEMO.md

.EXAMPLE
  pwsh -File scripts/dump-gafetes-do.ps1 -KeyPath C:\keys\id_ed25519_do
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$KeyPath,

  # -Host is the operator-facing switch; $Host is reserved in PowerShell.
  [Parameter()]
  [Alias('Host')]
  [string]$SshHost = '147.182.128.128',

  [string]$OutDir = '',

  [string]$User = 'root',

  [string]$RemoteBackupRoot = '/root/backups/registro',

  # Live Flask stack (see scripts/runbooks/migrate-live-data.md)
  [string]$PgContainer = 'postgres_registro_db',
  [string]$PgDb = 'bd_pruebas',
  [string]$PgUser = 'postgres',

  # Media paths from audits 21 / 41 / 42
  [string]$FlaskContainer = 'flask_registro_app',
  [string]$HostGafetesGuardados = '/opt/sistema-registro-eventos/gafetes_guardados',
  [string]$ContainerElisaGafetes = '/app/gafetes_elisa_guardados'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-Command([string]$Name) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required command not found on PATH: $Name"
  }
}

# --- preflight ---
Assert-Command ssh
Assert-Command scp

if (-not (Test-Path -LiteralPath $KeyPath)) {
  throw "KeyPath not found: $KeyPath"
}

$keyLeaf = Split-Path -Leaf $KeyPath
if ($keyLeaf -match 'hetzner') {
  Write-Warning @"
Key filename looks like the Hetzner key ($keyLeaf).
root@$SshHost rejects id_ed25519_nexara_hetzner — use the DigitalOcean private key.
See docs/DUMP-DO.md.
"@
}

$stampLocal = Get-Date -Format 'yyyyMMdd'
$stampUtc = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ')

if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = "C:\Users\adpoz\backups\experiencebt-gafetes-$stampLocal"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$dbDir = Join-Path $OutDir 'db'
$mediaDir = Join-Path $OutDir 'media'
$elisaDir = Join-Path $OutDir 'media-elisa-KEEP-NOT-IMPORT'
New-Item -ItemType Directory -Force -Path $dbDir, $mediaDir, $elisaDir | Out-Null

$sshOpts = @(
  '-i', $KeyPath,
  '-o', 'BatchMode=yes',
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ConnectTimeout=20'
)

function Invoke-Remote([string]$RemoteScript) {
  & ssh @sshOpts "${User}@${SshHost}" $RemoteScript
  if ($LASTEXITCODE -ne 0) {
    throw "ssh remote command failed (exit $LASTEXITCODE)"
  }
}

function Copy-FromRemote([string]$RemotePath, [string]$LocalPath) {
  & scp @sshOpts "${User}@${SshHost}:${RemotePath}" $LocalPath
  if ($LASTEXITCODE -ne 0) {
    throw "scp failed (exit $LASTEXITCODE): $RemotePath -> $LocalPath"
  }
}

$target = "${User}@${SshHost}"
$remoteStampDir = "$RemoteBackupRoot/offbox_${stampUtc}"
$remoteDumpFc = "$remoteStampDir/bd_pruebas_${stampUtc}.dump"
$remoteDumpSql = "$remoteStampDir/bd_pruebas_${stampUtc}.sql"
$remoteSha = "$remoteStampDir/bd_pruebas_${stampUtc}.sha256"
$remoteMediaTar = "$remoteStampDir/gafetes_guardados_${stampUtc}.tar.gz"
$remoteElisaTar = "$remoteStampDir/gafetes_elisa_guardados_${stampUtc}.tar.gz"

Write-Host "=== dump-gafetes-do ==="
Write-Host "Host     : $target"
Write-Host "Key      : $KeyPath"
Write-Host "OutDir   : $OutDir"
Write-Host "StampUTC : $stampUtc"
Write-Host ""
Write-Host "SAFETY: this script never runs 'docker compose down' or '-v'."
Write-Host ""

# --- connectivity ---
Write-Host "[1/6] SSH preflight (whoami + docker ps names)..."
Invoke-Remote "set -euo pipefail; whoami; hostname; docker ps --format '{{.Names}}' | sort"

# --- counts (readonly) ---
Write-Host "[2/6] Live row counts (readonly)..."
Invoke-Remote @"
set -euo pipefail
docker exec $PgContainer psql -U $PgUser -d $PgDb -Atc "SELECT 'empresarios', COUNT(*) FROM \"Registro_Empresarios\" UNION ALL SELECT 'alumnos', COUNT(*) FROM \"Registro_Alumnos\" UNION ALL SELECT 'elisa', COUNT(*) FROM \"Registro_elisaCarrillo\";"
"@

# --- pg_dump on droplet, then scp off-box ---
Write-Host "[3/6] pg_dump -Fc + plain SQL on droplet (no restore, no down -v)..."
Invoke-Remote @"
set -euo pipefail
mkdir -p '$remoteStampDir'
# Never: docker compose down -v
docker exec $PgContainer pg_dump -U $PgUser -d $PgDb -Fc > '$remoteDumpFc'
docker exec $PgContainer pg_dump -U $PgUser -d $PgDb > '$remoteDumpSql'
sha256sum '$remoteDumpFc' '$remoteDumpSql' > '$remoteSha'
ls -lh '$remoteDumpFc' '$remoteDumpSql' '$remoteSha'
docker volume ls | grep -F 'sistema-registro-eventos_postgres_data' || {
  echo 'ERROR: protected volume missing from docker volume ls' >&2
  exit 1
}
"@

Write-Host "[4/6] scp DB dumps to OutDir\db ..."
Copy-FromRemote $remoteDumpFc (Join-Path $dbDir "bd_pruebas_${stampUtc}.dump")
Copy-FromRemote $remoteDumpSql (Join-Path $dbDir "bd_pruebas_${stampUtc}.sql")
Copy-FromRemote $remoteSha (Join-Path $dbDir "bd_pruebas_${stampUtc}.sha256")

# --- media: gafetes_guardados (~84–85 MB on host) ---
Write-Host "[5/6] Tar + scp gafetes_guardados (~84 MB host path)..."
Invoke-Remote @"
set -euo pipefail
if [ -d '$HostGafetesGuardados' ]; then
  tar -C /opt/sistema-registro-eventos -czf '$remoteMediaTar' gafetes_guardados
  sha256sum '$remoteMediaTar' >> '$remoteSha'
  ls -lh '$remoteMediaTar'
  find '$HostGafetesGuardados' -type f -name '*.pdf' | wc -l
elif docker exec $FlaskContainer test -d /app/gafetes_guardados; then
  echo "WARN: host path missing; falling back to ${FlaskContainer}:/app/gafetes_guardados" >&2
  docker exec $FlaskContainer tar -C /app -czf - gafetes_guardados > '$remoteMediaTar'
  sha256sum '$remoteMediaTar' >> '$remoteSha'
  ls -lh '$remoteMediaTar'
else
  echo "ERROR: no gafetes_guardados source found" >&2
  exit 1
fi
"@
Copy-FromRemote $remoteMediaTar (Join-Path $mediaDir "gafetes_guardados_${stampUtc}.tar.gz")

# --- Elisa media: keep on disk, do NOT import (see IMPORT-DEMO.md) ---
Write-Host "[6/6] Tar + scp Elisa PDFs (KEEP on disk — do not import)..."
Invoke-Remote @"
set -euo pipefail
# Canonical live copy is inside the Flask container (host dir is often empty).
if docker exec $FlaskContainer test -d '$ContainerElisaGafetes'; then
  docker exec $FlaskContainer tar -C /app -czf - gafetes_elisa_guardados > '$remoteElisaTar'
  sha256sum '$remoteElisaTar' >> '$remoteSha'
  ls -lh '$remoteElisaTar'
  docker exec $FlaskContainer sh -c 'find $ContainerElisaGafetes -type f -name "*.pdf" | wc -l'
else
  echo "WARN: container path missing: $ContainerElisaGafetes — skipping Elisa media tar" >&2
  rm -f '$remoteElisaTar'
fi
"@

$elisaFlag = (& ssh @sshOpts $target "test -f '$remoteElisaTar' && echo YES || echo NO").Trim()
if ($elisaFlag -eq 'YES') {
  Copy-FromRemote $remoteElisaTar (Join-Path $elisaDir "gafetes_elisa_guardados_${stampUtc}.tar.gz")
} else {
  Write-Warning "Elisa media tar not produced; DB dump still valid. Check audits 21/41."
}

$manifest = Join-Path $OutDir "MANIFEST-${stampUtc}.txt"
@(
  "stamp_utc=$stampUtc"
  "host=$SshHost"
  "pg_container=$PgContainer"
  "pg_db=$PgDb"
  "out_dir=$OutDir"
  "remote_dir=$remoteStampDir"
  "note_elisa=media-elisa-KEEP-NOT-IMPORT — do not import kind elisa"
  "next_step=docs/IMPORT-DEMO.md"
  "forbidden=docker compose down -v"
) | Set-Content -Encoding utf8 -Path $manifest

Write-Host ""
Write-Host "=== DONE (off-box copy) ==="
Write-Host "Local OutDir: $OutDir"
Get-ChildItem -Recurse $OutDir | Select-Object FullName, Length | Format-Table -AutoSize
Write-Host ""
Write-Host "NEXT STEP: follow docs/IMPORT-DEMO.md"
Write-Host "  - Restore DB only into local/staging registro Postgres"
Write-Host "  - Import empresa + estudiante only; skip kind elisa"
Write-Host "  - Elisa PDFs stay under media-elisa-KEEP-NOT-IMPORT (archive only)"
Write-Host "  - Never docker compose down -v on the DO live stack"
