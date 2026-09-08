#Requires -Version 5.1
<#
.SYNOPSIS
  Empaqueta el agente print-bridge en dist/print-bridge-windows.zip (standalone).
#>
[CmdletBinding()]
param(
  [string]$OutDir = ''
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $Root 'dist' }

$files = @(
  'README.md',
  'start.cmd',
  'start.ps1',
  'server.mjs',
  'print-label.ps1',
  'set-ql-media.ps1',
  'package.json',
  '.env.example'
)

foreach ($f in $files) {
  $p = Join-Path $Root $f
  if (-not (Test-Path -LiteralPath $p)) { throw "Falta $f" }
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stage = Join-Path $OutDir '_stage-print-bridge'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

foreach ($f in $files) {
  Copy-Item -LiteralPath (Join-Path $Root $f) -Destination (Join-Path $stage $f)
}

$zip = Join-Path $OutDir 'print-bridge-windows.zip'
if (Test-Path $zip) { Remove-Item -Force $zip }

Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage

$info = Get-Item $zip
Write-Host "[pack] $($info.FullName) ($([Math]::Round($info.Length / 1KB, 1)) KB)" -ForegroundColor Green
Write-Output $info.FullName
