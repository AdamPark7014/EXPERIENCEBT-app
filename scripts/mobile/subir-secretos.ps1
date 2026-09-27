<#
.SINOPSIS
    Carga en GitHub los seis secretos que necesita el flujo iOS - TestFlight.

.DESCRIPCION
    Lee el material que dejo `crear-certificado.ps1` en la carpeta de secretos y
    lo publica como secretos del repositorio. Los valores no se imprimen nunca
    en pantalla.

    Los seis secretos:

      IOS_DIST_CERT_P12        el .p12 en base64        <- del guion anterior
      IOS_DIST_CERT_PASSWORD   la contrasena del .p12   <- la que elegiste tu
      IOS_TEAM_ID              10 caracteres            <- developer.apple.com, arriba a la derecha
      ASC_KEY_ID               10 caracteres            <- del nombre AuthKey_XXXXXXXXXX.p8
      ASC_ISSUER_ID            un UUID                  <- App Store Connect > Integraciones
      ASC_PRIVATE_KEY          el .p8 en base64         <- el fichero AuthKey_*.p8

.PARAMETER Repo
    El repositorio de GitHub en formato `owner/repo`. NO tiene valor por
    omision, y es deliberado: a dia de hoy este proyecto no tiene un remoto de
    GitHub conocido, y un valor por omision inventado subiria un certificado de
    firma al repositorio equivocado. Si no lo pasas, el guion se lo pregunta a
    `gh` sobre el remoto que tenga configurada esta copia de trabajo; si no hay
    ninguno, se detiene y te pide el valor.

.EJEMPLO
    .\subir-secretos.ps1 -Repo miorg/EXPERIENCEBT-app
    .\subir-secretos.ps1 -Repo miorg/EXPERIENCEBT-app -TeamId ABCDE12345 -IssuerId 69a6de70-...
#>
[CmdletBinding()]
param(
    [string]$Repo = '',
    [string]$Carpeta = 'C:\dev\secrets\experiencebt-ios',
    [string]$TeamId = '',
    [string]$IssuerId = '',
    [string]$ClaveP12 = ''
)

$ErrorActionPreference = 'Stop'

function Fallo($mensaje) { Write-Host "  ERROR: $mensaje" -ForegroundColor Red; exit 1 }

# El guion vive en scripts\mobile, dos niveles por debajo de la raiz del repo.
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

# --- Comprobaciones previas -------------------------------------------------

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Fallo "No hay 'gh' en el PATH. Instala GitHub CLI: https://cli.github.com"
}

& gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "  GitHub CLI no tiene sesion. Ejecuta primero:" -ForegroundColor Yellow
    Write-Host "      gh auth login" -ForegroundColor White
    Write-Host ""
    exit 1
}

# --- A que repositorio van los secretos -------------------------------------

if (-not $Repo) {
    Push-Location $repoRoot
    try {
        $detectado = (& gh repo view --json nameWithOwner -q '.nameWithOwner' 2>$null)
    }
    finally {
        Pop-Location
    }

    if ($LASTEXITCODE -eq 0 -and $detectado) {
        $Repo = $detectado.Trim()
        Write-Host "Repositorio detectado desde el remoto de esta copia: $Repo" -ForegroundColor DarkGray
    }
}

if (-not $Repo) {
    Write-Host ""
    Write-Host "  No se pudo averiguar a que repositorio de GitHub subir los secretos." -ForegroundColor Yellow
    Write-Host "  Este proyecto no declara ninguno, y adivinarlo significaria mandar un" -ForegroundColor Yellow
    Write-Host "  certificado de firma a un repositorio ajeno." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "  Vuelve a ejecutar indicandolo:" -ForegroundColor White
    Write-Host "      .\subir-secretos.ps1 -Repo <owner>/<repo>" -ForegroundColor White
    Write-Host ""
    exit 1
}

if ($Repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
    Fallo "-Repo debe tener la forma owner/repo, y llego '$Repo'."
}

# --- Material generado por crear-certificado.ps1 ----------------------------

$rutaB64 = Join-Path $Carpeta 'ios_distribution.p12.base64.txt'
if (-not (Test-Path $rutaB64)) {
    Fallo "No encuentro $rutaB64. Ejecuta antes: .\crear-certificado.ps1 -Paso p12 -ClaveP12 '...'"
}

# El .p8 de App Store Connect lleva el identificador de clave en el nombre:
# AuthKey_ABC1234DEF.p8 -> ASC_KEY_ID = ABC1234DEF. Se aprovecha para no pedir
# a mano un dato que ya esta en el disco.
$p8 = Get-ChildItem -Path $Carpeta -Filter 'AuthKey_*.p8' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $p8) {
    Write-Host ""
    Write-Host "  Falta la clave de App Store Connect." -ForegroundColor Yellow
    Write-Host "  1. https://appstoreconnect.apple.com/access/integrations/api"
    Write-Host "  2. Genera una clave con rol 'App Manager'."
    Write-Host "  3. Descarga el AuthKey_XXXXXXXXXX.p8 (SOLO se puede descargar una vez)."
    Write-Host "  4. Deja el fichero, sin renombrar, en: $Carpeta" -ForegroundColor White
    Write-Host ""
    exit 1
}
$keyId = $p8.BaseName -replace '^AuthKey_', ''
Write-Host "Clave de App Store Connect: $($p8.Name)  ->  ASC_KEY_ID = $keyId" -ForegroundColor DarkGray

# --- Datos que solo sabe quien tiene la cuenta de Apple ---------------------

if (-not $TeamId)   { $TeamId   = Read-Host "IOS_TEAM_ID (10 caracteres, esquina superior derecha de developer.apple.com)" }
if (-not $IssuerId) { $IssuerId = Read-Host "ASC_ISSUER_ID (el UUID que aparece encima de la tabla de claves)" }
if (-not $ClaveP12) {
    $segura = Read-Host "IOS_DIST_CERT_PASSWORD (la contrasena que le pusiste al .p12)" -AsSecureString
    $ClaveP12 = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura))
}

$TeamId = $TeamId.Trim()
$IssuerId = $IssuerId.Trim()

if ($TeamId.Length -ne 10) { Fallo "IOS_TEAM_ID deberia tener 10 caracteres y tiene $($TeamId.Length)." }
if ($IssuerId -notmatch '^[0-9a-fA-F-]{36}$') { Fallo "ASC_ISSUER_ID no parece un UUID." }
if (-not $ClaveP12) { Fallo "La contrasena del .p12 no puede ir vacia." }

# --- Aviso si el repositorio es publico -------------------------------------

$visibilidad = (& gh repo view $Repo --json visibility --jq '.visibility' 2>$null)
if ($LASTEXITCODE -ne 0) {
    Fallo "gh no puede ver $Repo. Comprueba el nombre y que tu sesion tenga acceso."
}
if ($visibilidad -eq 'PUBLIC') {
    Write-Host ""
    Write-Host "  AVISO: $Repo es PUBLICO." -ForegroundColor Yellow
    Write-Host "  Los secretos en si estan a salvo (GitHub los cifra y no los expone a"
    Write-Host "  bifurcaciones), pero por eso mobile-ios-testflight.yml se dispara SOLO"
    Write-Host "  a mano. Si alguien le anade un disparador 'pull_request', cualquiera"
    Write-Host "  podria extraer el certificado desde un PR." -ForegroundColor Yellow
    Write-Host ""
}

# --- Carga ------------------------------------------------------------------

$b64p12 = (Get-Content $rutaB64 -Raw).Trim()
$b64p8  = [System.Convert]::ToBase64String([System.IO.File]::ReadAllBytes($p8.FullName))

$secretos = [ordered]@{
    'IOS_DIST_CERT_P12'      = $b64p12
    'IOS_DIST_CERT_PASSWORD' = $ClaveP12
    'IOS_TEAM_ID'            = $TeamId
    'ASC_KEY_ID'             = $keyId
    'ASC_ISSUER_ID'          = $IssuerId
    'ASC_PRIVATE_KEY'        = $b64p8
}

Write-Host "Cargando seis secretos en $Repo ..." -ForegroundColor Cyan
foreach ($nombre in $secretos.Keys) {
    # `--body` y no una tuberia: PowerShell anade un salto de linea al final de
    # lo que manda por la entrada estandar, y ese salto se guardaria dentro del
    # secreto. En la contrasena del .p12 eso significa que la firma falla en el
    # runner con un error de llavero que no dice nada.
    & gh secret set $nombre --repo $Repo --body $secretos[$nombre]
    if ($LASTEXITCODE -ne 0) { Fallo "No se pudo crear el secreto $nombre" }
    Write-Host ("  OK  {0,-24} ({1} caracteres)" -f $nombre, $secretos[$nombre].Length) -ForegroundColor Green
}

Write-Host ""
Write-Host "Hecho. Lanza la construccion con:" -ForegroundColor Green
Write-Host "  gh workflow run mobile-ios-testflight.yml --repo $Repo -f version=1.0.0 -f subir=true" -ForegroundColor White
Write-Host "o desde la pestana Actions del repositorio."
Write-Host ""
