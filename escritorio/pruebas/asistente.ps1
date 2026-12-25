# Recorre el asistente como una persona (Siguiente, Siguiente, Instalar) y guarda una captura de cada paso.
# Al final escribe la ruta del .exe instalado en <Carpeta>\instalada.txt
param([string]$Instalador, [string]$Carpeta, [string]$Clave, [string]$Nombre)
$ErrorActionPreference = 'Stop'
$foto = Join-Path $PSScriptRoot 'captura.ps1'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Ven {
  delegate bool Cada(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, Cada f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, StringBuilder l, uint f, uint t, out IntPtr r);
  public static string Texto(IntPtr h) { var s = new StringBuilder(2048); IntPtr r; SendMessageTimeoutW(h, 0x000D, (IntPtr)2048, s, 2, 500, out r); return s.ToString(); }
  public static string Clase(IntPtr h) { var s = new StringBuilder(200); GetClassNameW(h, s, 200); return s.ToString(); }
  public static List<IntPtr> Todas() { var o = new List<IntPtr>(); EnumWindows((h, l) => { if (IsWindowVisible(h)) o.Add(h); return true; }, IntPtr.Zero); return o; }
  public static List<IntPtr> Dentro(IntPtr p) { var o = new List<IntPtr>(); EnumChildWindows(p, (h, l) => { if (IsWindowVisible(h)) o.Add(h); return true; }, IntPtr.Zero); return o; }
}
'@

Write-Host "Abriendo $(Split-Path $Instalador -Leaf)"
$p = Start-Process $Instalador -PassThru
$paso = 0
$anterior = ''
$final = $false
$limite = (Get-Date).AddSeconds(150)
while ((Get-Date) -lt $limite) {
  Start-Sleep -Milliseconds 700
  $w = [Ven]::Todas() | Where-Object { [Ven]::Clase($_) -eq '#32770' -and [Ven]::Texto($_) -like "*$Nombre*" } | Select-Object -First 1
  if (-not $w) { if ($p.HasExited) { Write-Host "El instalador se cerro con $($p.ExitCode)"; break } else { continue } }
  $b = [Ven]::GetDlgItem($w, 1)  # en NSIS, 1 es siempre Siguiente / Instalar / Terminar
  $boton = [Ven]::Texto($b)
  $textos = ([Ven]::Dentro($w) | ForEach-Object { [Ven]::Texto($_) } | Where-Object { $_ }) -join ' | '
  if ($boton -match 'Cerrar|Close' -or -not [Ven]::IsWindowEnabled($b) -or $textos -eq $anterior) { continue }
  Start-Sleep -Milliseconds 500
  $anterior = $textos
  $paso++
  Write-Host "Paso $paso [$boton]: $textos"
  [void][Ven]::SetForegroundWindow($w)
  & $foto (Join-Path $Carpeta "$Clave-instalador-$paso.png")
  $final = $boton -match 'Terminar|Finalizar|Finish'
  if ($final) {
    # Se cierra sin abrir la aplicacion: la abre la prueba que sigue.
    $c = [Ven]::Dentro($w) | Where-Object { [Ven]::Clase($_) -eq 'Button' -and [Ven]::Texto($_) -match "^&?(Ejecutar|Abrir|Run)" } | Select-Object -First 1
    if ($c) { [void][Ven]::PostMessageW($c, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero); Start-Sleep -Milliseconds 300 }
  }
  [void][Ven]::PostMessageW($b, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero)
  if ($final) { break }
}
if (-not $final) {
  & $foto (Join-Path $Carpeta "$Clave-instalador-falla.png")
  Write-Host ('Ventanas: ' + (([Ven]::Todas() | ForEach-Object { "$([Ven]::Clase($_))=$([Ven]::Texto($_))" }) -join ' | '))
  if (-not $p.HasExited) { $p.Kill() }
  throw 'El asistente no termino'
}
Start-Sleep 3
$acceso = Join-Path ([Environment]::GetFolderPath('Desktop')) "$Nombre.lnk"
if (-not (Test-Path $acceso)) { throw 'Falta el acceso directo del escritorio' }
$exe = (New-Object -ComObject WScript.Shell).CreateShortcut($acceso).TargetPath
if (-not (Test-Path $exe)) { throw "El acceso directo no lleva a la aplicacion: $exe" }
[IO.File]::WriteAllText((Join-Path $Carpeta 'instalada.txt'), $exe)
Write-Host "Instalada en $paso pasos: $exe"
exit 0
