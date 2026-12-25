# Recorre el asistente como una persona (Siguiente, Siguiente, Instalar) y guarda una captura de cada paso.
param([string]$Instalador, [string]$Carpeta, [string]$Clave, [string]$Exe)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Carpeta | Out-Null
$foto = Join-Path $PSScriptRoot 'captura.ps1'
$ws = New-Object -ComObject WScript.Shell
$p = Start-Process $Instalador -PassThru
$paso = 0
$limite = (Get-Date).AddMinutes(4)
$anterior = ''
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$raiz = [Windows.Automation.AutomationElement]::RootElement
while ((Get-Date) -lt $limite) {
  Start-Sleep -Milliseconds 900
  $cond = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ProcessIdProperty), $p.Id
  $w = $raiz.FindFirst('Children', $cond)
  if (-not $w) { if ($p.HasExited) { break } else { continue } }
  $esBoton = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ControlTypeProperty), ([Windows.Automation.ControlType]::Button)
  $botones = @($w.FindAll('Descendants', $esBoton))
  $textos = ($w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }) -join ' | '
  $b = $botones | Where-Object { $_.Current.IsEnabled -and $_.Current.Name -match '^(&?Siguiente|&?Instalar|&?Terminar|&?Next|&?Install|&?Finish)' } | Select-Object -First 1
  if (-not $b -or $textos -eq $anterior) { continue }
  $anterior = $textos
  $paso++
  Write-Host "Paso ${paso}: $textos"
  & $foto (Join-Path $Carpeta "$Clave-instalador-$paso.png")
  if ($b.Current.Name -match 'Terminar|Finish') {
    # Se cierra sin abrir la aplicacion: la abre la prueba que sigue.
    $esCasilla = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ControlTypeProperty), ([Windows.Automation.ControlType]::CheckBox)
    $c = $w.FindFirst('Descendants', $esCasilla)
    if ($c) { $c.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle() }
  }
  $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
}
if (-not (Test-Path $Exe)) { & $foto (Join-Path $Carpeta "$Clave-instalador-falla.png"); throw "No quedo instalada en $Exe" }
$acceso = Join-Path ([Environment]::GetFolderPath('Desktop')) ((Split-Path $Exe -Leaf) -replace '\.exe$', '.lnk')
if (-not (Test-Path $acceso)) { throw 'Falta el acceso directo del escritorio' }
Write-Host "Instalada en $paso pasos, con acceso directo"
