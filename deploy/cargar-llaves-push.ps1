# Avisos push de la app del comprador (ola 3): sube las llaves sin mostrarlas.
#
# Lo corre Adam en su PC (doble clic en cargar-llaves-push.bat). Lee de C:\dev\secrets\experiencebt\:
#   firebase-cuenta-servicio.json  Firebase > Configuración > Cuentas de servicio > Generar nueva clave privada
#   google-services.json           Firebase > Configuración > General > app Android > google-services.json
#   AuthKey_XXXXXXXXXX.p8          Apple Developer > Keys > + > Apple Push Notifications service (APNs)
# Lo que haya se sube; lo que falte se salta (Android y iOS van por separado).
#   Servidor: FCM_SERVICE_ACCOUNT_B64, APNS_KEY_B64 y APNS_KEY_ID en /opt/experiencebt/.env (push-servidor.sh),
#             y se recrea solo ebt-api con la misma imagen.
#   GitHub:   FCM_PROJECT_ID, FCM_SENDER_ID, FCM_API_KEY, FCM_APP_ID_FERIA y FCM_APP_ID_EXPERIENCEBT (con gh).
# Nunca imprime una llave. Este archivo no contiene secretos y puede vivir en el repo.

$ErrorActionPreference = 'Stop'

$Dir = 'C:\dev\secrets\experiencebt'
$Repo = 'AdamPark7014/EXPERIENCEBT-app'
$Aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$Remoto = 'root@5.78.215.109'
$Llave = Join-Path $HOME '.ssh\id_ed25519_nexara_hetzner'
$Ssh = @('-o', 'ConnectTimeout=15', '-i', $Llave, '-p', '2222')
$Scp = @('-o', 'ConnectTimeout=15', '-i', $Llave, '-P', '2222')

function B64([string]$ruta) { [Convert]::ToBase64String([IO.File]::ReadAllBytes($ruta)) }

function Secreto-GitHub([string]$nombre, [string]$valor) {
  # Por la entrada estándar: el valor no queda en la línea de comandos ni en pantalla.
  $valor | gh secret set $nombre -R $Repo | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "gh no pudo guardar $nombre (¿gh auth login?)." }
  Write-Host "  GitHub: $nombre" -ForegroundColor Green
}

try {
  $env_ = @()

  $cuenta = Join-Path $Dir 'firebase-cuenta-servicio.json'
  if (Test-Path $cuenta) {
    $j = Get-Content -LiteralPath $cuenta -Raw | ConvertFrom-Json
    if ($j.type -ne 'service_account' -or -not $j.private_key) { throw "$cuenta no es una cuenta de servicio de Firebase." }
    $env_ += "FCM_SERVICE_ACCOUNT_B64=$(B64 $cuenta)"
    Write-Host 'Firebase (servidor): cuenta de servicio leída.' -ForegroundColor Green
  } else { Write-Host "Sin ${cuenta}: el servidor no mandará push a Android todavía." -ForegroundColor Yellow }

  $p8 = Get-ChildItem -LiteralPath $Dir -Filter 'AuthKey_*.p8' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($p8) {
    $keyId = $p8.BaseName.Substring(8)
    if ($keyId -notmatch '^[A-Z0-9]{10}$') { throw "El nombre $($p8.Name) no trae el Key ID de Apple (AuthKey_XXXXXXXXXX.p8)." }
    $env_ += "APNS_KEY_B64=$(B64 $p8.FullName)"
    $env_ += "APNS_KEY_ID=$keyId"
    Write-Host "Apple (servidor): llave APNs $keyId leída." -ForegroundColor Green
  } else { Write-Host "Sin AuthKey_*.p8 en ${Dir}: el servidor no mandará push a iPhone todavía." -ForegroundColor Yellow }

  if ($env_.Count -gt 0) {
    $local = Join-Path $Dir 'push.env'
    [IO.File]::WriteAllText($local, (($env_ -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))
    $env_ = $null
    Write-Host 'Subiendo al servidor...' -ForegroundColor Cyan
    & scp @Scp $local "${Remoto}:/tmp/push.env.nuevo"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar al servidor (scp).' }
    & scp @Scp (Join-Path $Aqui 'push-servidor.sh') "${Remoto}:/tmp/push-servidor.sh"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar push-servidor.sh.' }
    & ssh @Ssh $Remoto 'chmod 600 /tmp/push.env.nuevo && sed -i ''s/\r$//'' /tmp/push.env.nuevo /tmp/push-servidor.sh && bash /tmp/push-servidor.sh'
    if ($LASTEXITCODE -ne 0) { throw 'El servidor no terminó de cargar las llaves.' }
    Remove-Item -LiteralPath $local -Force
  }

  $gs = Join-Path $Dir 'google-services.json'
  if (Test-Path $gs) {
    $g = Get-Content -LiteralPath $gs -Raw | ConvertFrom-Json
    $porPaquete = @{}
    foreach ($c in $g.client) { $porPaquete[$c.client_info.android_client_info.package_name] = $c }
    $feria = $porPaquete['mx.experiencebt.boletos']; $ebt = $porPaquete['mx.experiencebt.app']
    if (-not $feria -or -not $ebt) { throw 'google-services.json debe traer las dos apps (descárgalo de nuevo después de registrar ambas).' }
    Write-Host 'Subiendo a GitHub...' -ForegroundColor Cyan
    Secreto-GitHub 'FCM_PROJECT_ID' $g.project_info.project_id
    Secreto-GitHub 'FCM_SENDER_ID' $g.project_info.project_number
    Secreto-GitHub 'FCM_API_KEY' $feria.api_key[0].current_key
    Secreto-GitHub 'FCM_APP_ID_FERIA' $feria.client_info.mobilesdk_app_id
    Secreto-GitHub 'FCM_APP_ID_EXPERIENCEBT' $ebt.client_info.mobilesdk_app_id
  } else { Write-Host "Sin ${gs}: las apps Android saldrán sin push." -ForegroundColor Yellow }

  Write-Host ''
  Write-Host 'Listo. Nada se mostró ni se guardó en el repo.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host "No se pudo: $($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Enter para cerrar'
