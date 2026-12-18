# Carga las llaves de CentumPay de Adam en ExperienceBT y Black Ticket, cifradas.
#
# Lo corre Adam en su PC (doble clic en cargar-llaves-centumpay.bat). Lee
# C:\dev\secrets\experiencebt\centumpay-llaves.txt, inicia sesión con SU cuenta
# y manda las llaves a la ruta del panel (PUT /payments/gateway), que las guarda
# cifradas con PAYMENT_CREDENTIALS_KEY. Nunca imprime una llave ni la escribe en
# otro lado. Al guardar, la API registra el aviso de pago en CentumPay: eso
# comprueba las llaves contra su API sin hacer ningún cobro.
#
# Este archivo no contiene secretos y puede vivir en el repo.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Archivo = 'C:\dev\secrets\experiencebt\centumpay-llaves.txt'
$EbtApi = 'https://admin.experiencebt.com.mx/api/v1'
$BtBase = 'https://admin.blackticketapp.com'

function Leer-Llaves {
  if (-not (Test-Path $Archivo)) { throw "No encuentro $Archivo" }
  $mapa = @{ 'API KEY' = 'apiKey'; 'API SECRET' = 'apiSecret'; 'API TOTP' = 'apiTotp'; 'API HASH' = 'apiHash' }
  $llaves = @{}
  foreach ($linea in Get-Content -LiteralPath $Archivo -Encoding UTF8) {
    if ($linea -match 'Pruebas') { break }   # solo el bloque de llaves reales
    if ($linea -match '^\s*(API (KEY|SECRET|TOTP|HASH))\s*[=:]\s*(.+?)\s*$') {
      $llaves[$mapa[$Matches[1].ToUpper()]] = $Matches[3]
    }
  }
  $faltan = @($mapa.Values | Where-Object { -not $llaves.ContainsKey($_) })
  if ($faltan.Count -gt 0) { throw "En el archivo faltan: $($faltan -join ', ')" }
  Write-Host "Leídas las 4 llaves reales (no se muestran)." -ForegroundColor Green
  return $llaves
}

function Pedir-Clave([string]$texto) {
  $seguro = Read-Host $texto -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

function Mostrar-Resultado($vista, [string]$sistema) {
  $cuenta = if ($vista.account) { $vista.account } else { $vista }
  Write-Host ""
  Write-Host "== $sistema ==" -ForegroundColor Cyan
  if ($cuenta -and $cuenta.lastVerifyError) {
    Write-Host "CentumPay rechazó la comprobación: $($cuenta.lastVerifyError)" -ForegroundColor Yellow
  } elseif ($cuenta -and $cuenta.lastVerifiedAt) {
    Write-Host "Llaves guardadas cifradas y aceptadas por CentumPay (sin cobro)." -ForegroundColor Green
  } else {
    Write-Host "Llaves guardadas cifradas. La comprobación con CentumPay llega con la versión nueva del sistema." -ForegroundColor Green
  }
  if ($vista.reason) { Write-Host "Estado de la venta: $($vista.reason)" }
}

function Cargar-ExperienceBT($llaves) {
  Write-Host ""
  Write-Host "ExperienceBT: entra con tu cuenta del panel." -ForegroundColor Cyan
  $correo = Read-Host 'Correo'
  $clave = Pedir-Clave 'Contraseña'
  $login = Invoke-RestMethod -Method Post -Uri "$EbtApi/auth/login" -ContentType 'application/json' `
    -Body (@{ email = $correo; password = $clave } | ConvertTo-Json)
  $clave = $null
  $h = @{ Authorization = "Bearer $($login.accessToken)" }

  # PowerShell 5 entrega el arreglo JSON como un solo objeto: se desenvuelve uno por uno.
  $clientes = @((Invoke-RestMethod -Uri "$EbtApi/admin/platform/clients" -Headers $h) | ForEach-Object { $_ })
  for ($i = 0; $i -lt $clientes.Count; $i++) { Write-Host ("[{0}] {1}" -f ($i + 1), $clientes[$i].organization.name) }
  $sel = Read-Host 'Números de los clientes que cobran con esta cuenta (ej. 1,3)'
  foreach ($n in ($sel -split '[,\s]+' | Where-Object { $_ })) {
    $org = $clientes[[int]$n - 1].organization
    $cuerpo = @{ organizationId = $org.id; provider = 'centumpay'; credentials = $llaves; testMode = $false } | ConvertTo-Json -Depth 4
    $vista = Invoke-RestMethod -Method Put -Uri "$EbtApi/payments/gateway" -Headers $h -ContentType 'application/json' -Body $cuerpo
    Mostrar-Resultado $vista "ExperienceBT · $($org.name)"
  }
}

function Cargar-BlackTicket($llaves) {
  Write-Host ""
  Write-Host "Black Ticket: primero el usuario del entorno de prueba (portero)." -ForegroundColor Cyan
  $sesion = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $usuario = Read-Host 'Usuario del portero'
  $clave = Pedir-Clave 'Contraseña del portero'
  try {
    Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$BtBase/_acceso" -WebSession $sesion -MaximumRedirection 0 `
      -ContentType 'application/x-www-form-urlencoded' `
      -Body ("usuario=" + [uri]::EscapeDataString($usuario) + "&contrasena=" + [uri]::EscapeDataString($clave) + "&r=%2F") | Out-Null
  } catch { if (-not $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 303) { throw 'El portero no aceptó el usuario.' } }
  $clave = $null

  Write-Host "Ahora tu cuenta del panel de Black Ticket." -ForegroundColor Cyan
  $correo = Read-Host 'Correo'
  $clave = Pedir-Clave 'Contraseña'
  $login = Invoke-RestMethod -Method Post -Uri "$BtBase/api/v1/auth/login" -WebSession $sesion -ContentType 'application/json' `
    -Body (@{ email = $correo; password = $clave } | ConvertTo-Json)
  $clave = $null
  $h = @{ Authorization = "Bearer $($login.accessToken)" }
  $orgId = $login.user.organizationId
  if (-not $orgId) {
    $yo = Invoke-RestMethod -Uri "$BtBase/api/v1/auth/me" -Headers $h -WebSession $sesion
    $orgId = $yo.organizationId
  }
  if (-not $orgId) { $orgId = Read-Host 'Tu usuario no tiene organización: pega el id de la organización de Black Ticket' }
  $cuerpo = @{ organizationId = $orgId; credentials = $llaves; testMode = $false } | ConvertTo-Json -Depth 4
  $vista = Invoke-RestMethod -Method Put -Uri "$BtBase/api/v1/payments/gateway?organizationId=$orgId" -Headers $h `
    -WebSession $sesion -ContentType 'application/json' -Body $cuerpo
  Mostrar-Resultado $vista 'Black Ticket'
}

try {
  $llaves = Leer-Llaves
  Write-Host ""
  Write-Host '[1] ExperienceBT   [2] Black Ticket   [3] Los dos'
  $opcion = Read-Host 'Dónde cargo las llaves'
  if ($opcion -in @('1', '3')) { Cargar-ExperienceBT $llaves }
  if ($opcion -in @('2', '3')) { Cargar-BlackTicket $llaves }
  $llaves = $null
  Write-Host ""
  Write-Host 'Listo. Las llaves quedaron cifradas en el servidor.' -ForegroundColor Green
} catch {
  Write-Host ""
  Write-Host "No se pudo: $($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Enter para cerrar'
