# Sube la cuenta CentumPay de Adam como secreto del servidor (como la API de Cloudflare).
#
# Lo corre Adam en su PC (doble clic en cargar-llaves-centumpay.bat). Lee
# C:\dev\secrets\experiencebt\centumpay-llaves.txt, arma /opt/secrets/centumpay.env
# con las variables CENTUMPAY_* y lo sube por SSH. En el servidor,
# centumpay-servidor.sh lo reparte a ExperienceBT y Black Ticket y reinicia solo
# sus API. Nunca imprime una llave. Ver docs/CENTUMPAY-SERVIDOR.md.
#
# Este archivo no contiene secretos y puede vivir en el repo.

$ErrorActionPreference = 'Stop'

$Archivo = 'C:\dev\secrets\experiencebt\centumpay-llaves.txt'
$Local = 'C:\dev\secrets\experiencebt\centumpay.env'
$Aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remoto = 'root@5.78.215.109'
$Llave = Join-Path $HOME '.ssh\id_ed25519_nexara_hetzner'
$Ssh = @('-o', 'ConnectTimeout=15', '-i', $Llave, '-p', '2222')
$Scp = @('-o', 'ConnectTimeout=15', '-i', $Llave, '-P', '2222')

function Leer-Llaves {
  if (-not (Test-Path $Archivo)) { throw "No encuentro $Archivo" }
  $mapa = @{ 'API KEY' = 'CENTUMPAY_API_KEY'; 'API SECRET' = 'CENTUMPAY_API_SECRET'; 'API TOTP' = 'CENTUMPAY_API_TOTP'; 'API HASH' = 'CENTUMPAY_API_HASH' }
  $llaves = [ordered]@{}
  foreach ($linea in Get-Content -LiteralPath $Archivo -Encoding UTF8) {
    if ($linea -match 'Pruebas') { break }   # solo el bloque de llaves reales
    if ($linea -match '^\s*(API (KEY|SECRET|TOTP|HASH))\s*[=:]\s*(.+?)\s*$') {
      $llaves[$mapa[$Matches[1].ToUpper()]] = $Matches[3]
    }
  }
  $faltan = @($mapa.Values | Where-Object { -not $llaves.Contains($_) })
  if ($faltan.Count -gt 0) { throw "En el archivo faltan: $($faltan -join ', ')" }
  $valores = @($llaves.Values)
  if (@($valores | Select-Object -Unique).Count -ne $valores.Count) {
    throw 'Hay dos llaves con el mismo valor (¿se pegó la misma dos veces?). Corrígelo en el Bloc de notas; no se subió nada.'
  }
  Write-Host 'Leídas las 4 llaves reales (no se muestran).' -ForegroundColor Green
  return $llaves
}

try {
  $llaves = Leer-Llaves
  $lineas = @('# CentumPay: cuenta única del servidor. No va a ningún repo.')
  foreach ($k in $llaves.Keys) { $lineas += "$k=$($llaves[$k])" }
  # Saltos de línea de Linux y sin BOM, para que bash y docker lo lean bien.
  [IO.File]::WriteAllText($Local, (($lineas -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))
  $llaves = $null; $lineas = $null

  Write-Host 'Subiendo al servidor...' -ForegroundColor Cyan
  & scp @Scp $Local "${Remoto}:/tmp/centumpay.env.nuevo"
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar el secreto al servidor (scp).' }
  & scp @Scp (Join-Path $Aqui 'centumpay-servidor.sh') "${Remoto}:/tmp/centumpay-servidor.sh"
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar centumpay-servidor.sh.' }
  & ssh @Ssh $Remoto 'chmod 600 /tmp/centumpay.env.nuevo && sed -i ''s/\r$//'' /tmp/centumpay.env.nuevo /tmp/centumpay-servidor.sh && bash /tmp/centumpay-servidor.sh'
  if ($LASTEXITCODE -ne 0) { throw 'El servidor no terminó de configurar la pasarela.' }

  Write-Host ''
  Write-Host 'Listo: la cuenta CentumPay quedó como secreto del servidor (/opt/secrets/centumpay.env).' -ForegroundColor Green
  Write-Host "Copia local: $Local"
} catch {
  Write-Host ''
  Write-Host "No se pudo: $($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Enter para cerrar'
