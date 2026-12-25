# Usa la ventana de instalar o de quitar como una persona y deja capturas y registro. Falla si no llega al final.
# -Accion muestras | instalar | quitar
param([string]$Accion, [string]$Instalador, [string]$Carpeta, [string]$Nombre)
$ErrorActionPreference = 'Stop'
$foto = Join-Path $PSScriptRoot 'captura.ps1'
function Exe {
  $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
  $r = Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq $Nombre } | Select-Object -First 1
  if ($r) { Join-Path (Split-Path ($r.UninstallString -split '"')[1]) "$Nombre.exe" }
}
function Correr($exe, $argumentos) {
  $p = Start-Process $exe -ArgumentList $argumentos -PassThru
  $null = $p.Handle
  Start-Sleep 2
  & $foto (Join-Path $Carpeta "$Accion-pantalla.png")
  if (-not $p.WaitForExit(240000)) { $p.Kill(); throw 'La ventana no termino' }
  $p.ExitCode
}
$destino = Join-Path $Carpeta $Accion
if ($Accion -eq 'muestras') {
  $c = Correr $Instalador "/prueba=`"$destino`" /muestras"
  if ($c -ne 0) { throw "Muestras: codigo $c" }
}
elseif ($Accion -eq 'instalar') {
  $c = Correr $Instalador "/prueba=`"$destino`""
  Get-Content (Join-Path $destino 'ventana.log') -Encoding UTF8
  if ($c -ne 0) { throw "Instalar: codigo $c" }
  $exe = Exe
  if (-not $exe -or -not (Test-Path $exe)) { throw 'No quedo instalada' }
  Write-Host "Instalada en $exe, version $((Get-Item $exe).VersionInfo.ProductVersion)"
  [IO.File]::WriteAllText((Join-Path $Carpeta 'instalada.txt'), $exe)
}
else {
  $exe = Exe
  $d = Join-Path (Split-Path $exe) "Uninstall $Nombre.exe"
  # Como lo llama Windows desde «Aplicaciones»: tiene que salir nuestra ventana.
  Start-Process $d
  Start-Sleep 6
  & $foto (Join-Path $Carpeta 'quitar-desde-windows.png')
  $v = Get-Process | Where-Object { $_.MainWindowTitle -eq "Quitar $Nombre" }
  if (-not $v) { throw 'Al quitarla desde Windows no salio nuestra ventana' }
  $v | Stop-Process
  Start-Sleep 1
  $null = Correr (Join-Path (Split-Path $exe) 'resources\Desinstalar.exe') "/prueba=`"$destino`""
  $fin = (Get-Date).AddSeconds(90)
  $registro = Join-Path $destino 'ventana.log'
  while ((Get-Date) -lt $fin -and -not ((Test-Path $registro) -and (Select-String -Path $registro -Pattern 'termina' -Quiet))) { Start-Sleep 1 }
  Get-Content $registro -Encoding UTF8
  if (Test-Path (Split-Path $exe)) { Get-ChildItem (Split-Path $exe) -Recurse | Select-Object -First 20 FullName; throw 'Quedaron archivos' }
  if (Exe) { throw 'Sigue en la lista de aplicaciones' }
  Write-Host 'Quitada sin dejar archivos'
}
