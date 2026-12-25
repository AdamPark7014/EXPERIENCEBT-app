# Recorre el asistente como una persona (Siguiente, Siguiente, Instalar) y guarda una captura de cada paso.
# Al final escribe la ruta del .exe instalado en <Carpeta>\instalada.txt
param([string]$Instalador, [string]$Carpeta, [string]$Clave, [string]$Nombre)
$ErrorActionPreference = 'Stop'
$foto = Join-Path $PSScriptRoot 'captura.ps1'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]
$tipo = [Windows.Automation.ControlType]
function Hijos($de, $que) {
  @($de.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition $A::ControlTypeProperty, $que)))
}

$p = Start-Process $Instalador -PassThru
$paso = 0
$anterior = ''
$final = $false
$limite = (Get-Date).AddMinutes(3)
while ((Get-Date) -lt $limite) {
  Start-Sleep -Milliseconds 800
  $w = @($A::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) |
    Where-Object { $_.Current.Name -like "*$Nombre*" -and $_.Current.ClassName -eq '#32770' } | Select-Object -First 1
  if (-not $w) { if ($p.HasExited -and $paso) { break } else { continue } }
  $textos = (@($w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) | ForEach-Object { $_.Current.Name } | Where-Object { $_ }) -join ' | '
  $b = Hijos $w $tipo::Button | Where-Object { $_.Current.IsEnabled -and $_.Current.Name -match '^&?(Siguiente|Instalar|Terminar|Next|Install|Finish)' } | Select-Object -First 1
  if (-not $b -or $textos -eq $anterior) { continue }
  $anterior = $textos
  $paso++
  Write-Host "Paso ${paso} [$($b.Current.Name)]: $textos"
  & $foto (Join-Path $Carpeta "$Clave-instalador-$paso.png")
  $final = $b.Current.Name -match 'Terminar|Finish'
  if ($final) {
    # Se cierra sin abrir la aplicacion: la abre la prueba que sigue.
    $c = Hijos $w $tipo::CheckBox | Select-Object -First 1
    if ($c) { $c.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern).Toggle() }
  }
  $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  if ($final) { break }
}
if (-not $final) {
  & $foto (Join-Path $Carpeta "$Clave-instalador-falla.png")
  $ventanas = (@($A::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) | ForEach-Object { "$($_.Current.ClassName)=$($_.Current.Name)" }) -join ' | '
  throw "El asistente no termino. Ventanas: $ventanas"
}
Start-Sleep 2
$acceso = Join-Path ([Environment]::GetFolderPath('Desktop')) "$Nombre.lnk"
if (-not (Test-Path $acceso)) { throw 'Falta el acceso directo del escritorio' }
$exe = (New-Object -ComObject WScript.Shell).CreateShortcut($acceso).TargetPath
if (-not (Test-Path $exe)) { throw "El acceso directo no lleva a la aplicacion: $exe" }
[IO.File]::WriteAllText((Join-Path $Carpeta 'instalada.txt'), $exe)
Write-Host "Instalada en $paso pasos: $exe"
