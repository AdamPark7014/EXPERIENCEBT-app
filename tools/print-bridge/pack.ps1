#Requires -Version 5.1
<#
.SYNOPSIS
  Empaqueta el agente print-bridge en dist/print-bridge-windows.zip (standalone, sin Node).
.DESCRIPTION
  Incluye el agente PowerShell (agent.ps1 + instalador) y, como alternativa, el puente Node (server.mjs).
  Excluye .env, node_modules y dist. Con -CopyTo copia el ZIP resultante a otra ruta (carpeta o archivo).
.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\pack.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File .\pack.ps1 -CopyTo 'C:\ruta\static\print-bridge.zip'
#>
[CmdletBinding()]
param(
  [string]$OutDir = '',

  # Ruta opcional (carpeta o archivo .zip) a la que copiar el ZIP generado.
  [string]$CopyTo = ''
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $Root 'dist' }

# Lista blanca: nunca entra .env (config local), node_modules ni dist.
$files = @(
  'README.md',
  'Instalar-Impresora-QL.cmd',
  'Desinstalar-Impresora-QL.cmd',
  'install.ps1',
  'uninstall.ps1',
  'agent.ps1',
  'run-hidden.vbs',
  'print-label.ps1',
  'raw-print.ps1',
  'set-ql-media.ps1',
  'start.cmd',
  'start-node.cmd',
  'start.ps1',
  'server.mjs',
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
Write-Host "[pack] $($info.FullName) ($([Math]::Round($info.Length / 1KB, 1)) KB, $($files.Count) archivos)" -ForegroundColor Green

if ($CopyTo) {
  $dest = $CopyTo
  if ((Test-Path -LiteralPath $CopyTo -PathType Container) -or $CopyTo.EndsWith('\') -or $CopyTo.EndsWith('/')) {
    New-Item -ItemType Directory -Force -Path $CopyTo | Out-Null
    $dest = Join-Path $CopyTo $info.Name
  }
  else {
    $parent = Split-Path -Parent $dest
    if ($parent) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
  }
  Copy-Item -LiteralPath $info.FullName -Destination $dest -Force
  Write-Host "[pack] copiado a $dest" -ForegroundColor Green
}

Write-Output $info.FullName
