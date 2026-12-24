<#
.SINOPSIS
    Compila el Android App Bundle (.aab) firmado de la app PUBLICA (boletos,
    mx.experiencebt.boletos) para Google Play.

.DESCRIPCION
    Gemelo de build-play-aab.ps1 (app de operacion), con dos diferencias:

      - El keystore vive FUERA del repo: C:\dev\secrets\experiencebt\boletos-upload.jks.
        `android\key.properties` (ignorado por Git) solo apunta a el con ruta
        absoluta. Una copia de las contrasenas queda junto al keystore.
      - -SubirSecretos carga en GitHub los cuatro secretos que usa
        .github/workflows/mobile-public-play.yml, para compilar en Actions.

    Uso:
        pwsh -File scripts\mobile\build-play-aab-boletos.ps1 -CreateKeystore        # la primera vez
        pwsh -File scripts\mobile\build-play-aab-boletos.ps1 -SubirSecretos -Repo owner/repo   # opcional, una vez
        pwsh -File scripts\mobile\build-play-aab-boletos.ps1 -BumpVersionCode       # cada publicacion
        pwsh -File scripts\mobile\build-play-aab-boletos.ps1 -VersionCode 3 -VersionName 1.0.2

    Resultado:
        apps\mobile-public\android\app\build\outputs\bundle\experiencebtRelease\app-experiencebt-release.aab

    Play NUNCA reutiliza un versionCode, ni de un bundle descartado. Y la llave de
    subida NO es la que firma lo que instala la gente: con Play App Signing, Google
    re-firma. Para APP_ANDROID_SHA256 (enlaces del correo) se usa la huella de la
    llave de firma de apps que muestra Play Console, no la de este keystore.
#>
[CmdletBinding()]
param(
  [switch]$CreateKeystore,
  [switch]$Clean,
  [switch]$BumpVersionCode,
  [switch]$SubirSecretos,
  [string]$Repo = "",
  [int]$VersionCode = 0,
  [string]$VersionName = "",
  [string]$KeyAlias = "boletos",
  [string]$SecretsDir = "C:\dev\secrets\experiencebt",
  [string]$StoreFileName = "boletos-upload.jks",
  [string]$Dname = "CN=ExperienceBT, O=ExperienceBT, C=MX"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$androidDir = Join-Path $repoRoot "apps\mobile-public\android"
$keystorePath = Join-Path $SecretsDir $StoreFileName
$backupProps = Join-Path $SecretsDir "boletos-upload.properties"
$keyPropsPath = Join-Path $androidDir "key.properties"
$gradlePropsPath = Join-Path $androidDir "gradle.properties"
# Ronda 9: flavor `experiencebt` (mx.experiencebt.boletos), el unico que se publica hoy.
$aabPath = Join-Path $androidDir "app\build\outputs\bundle\experiencebtRelease\app-experiencebt-release.aab"
$mappingPath = Join-Path $androidDir "app\build\outputs\mapping\experiencebtRelease\mapping.txt"
$releaseArchive = Join-Path $repoRoot "apps\mobile-public\play-releases"

function New-ClaveFuerte([int]$Longitud = 28) {
  $caracteres = (48..57 + 65..90 + 97..122) | ForEach-Object { [char]$_ }
  -join (1..$Longitud | ForEach-Object { $caracteres | Get-Random })
}

# En un .properties la barra invertida es escape (C:\dev -> C:dev). Gradle acepta "/" en Windows.
function Ruta-Properties([string]$ruta) { $ruta -replace '\\', '/' }

function Leer-Properties([string]$ruta) {
  $h = @{}
  foreach ($l in Get-Content $ruta) {
    if ($l -match '^\s*([^#=]+?)\s*=\s*(.*)$') { $h[$Matches[1]] = $Matches[2] }
  }
  $h
}

if (-not (Test-Path $androidDir)) { throw "No existe $androidDir." }

# ------------------------------------------------------------------ keystore
if ($CreateKeystore) {
  if (Test-Path $keystorePath) {
    throw "Ya existe $keystorePath. Borrarlo significa perder la llave de subida: hazlo solo a mano y sabiendo lo que implica (Play permite restablecerla, con espera)."
  }
  New-Item -ItemType Directory -Force -Path $SecretsDir | Out-Null
  $clave = New-ClaveFuerte 28

  Write-Host "Generando el keystore de subida en $keystorePath ..." -ForegroundColor Cyan
  & keytool -genkeypair -v -keystore $keystorePath -alias $KeyAlias -keyalg RSA -keysize 2048 `
    -validity 10000 -storepass $clave -keypass $clave -dname $Dname
  if ($LASTEXITCODE -ne 0) { throw "keytool fallo (codigo $LASTEXITCODE). Comprueba 'java -version' (JDK 17)." }

  @"
storePassword=$clave
keyPassword=$clave
keyAlias=$KeyAlias
storeFile=$(Ruta-Properties $keystorePath)
"@ | Set-Content -Path $backupProps -Encoding ASCII

  Write-Host ""
  Write-Host "IMPORTANTE: respalda fuera de esta PC (gestor de contrasenas o USB cifrada):" -ForegroundColor Yellow
  Write-Host "  - $keystorePath"
  Write-Host "  - $backupProps"
  Write-Host ""
}

if (-not (Test-Path $keyPropsPath)) {
  if (-not (Test-Path $backupProps)) {
    throw "No hay key.properties ni $backupProps. Ejecuta con -CreateKeystore la primera vez."
  }
  # key.properties esta en android\.gitignore: nunca entra al repo.
  Copy-Item $backupProps $keyPropsPath
  Write-Host "key.properties creado desde $backupProps" -ForegroundColor DarkGray
}

$props = Leer-Properties $keyPropsPath
if (-not (Test-Path ($props['storeFile'] -replace '/', '\'))) {
  throw "key.properties apunta a '$($props['storeFile'])', que no existe. Copia ahi el keystore respaldado."
}

# --------------------------------------------- secretos de GitHub (opcional)
if ($SubirSecretos) {
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "No hay 'gh' en el PATH." }
  if (-not $Repo) {
    Push-Location $repoRoot
    try { $Repo = (& gh repo view --json nameWithOwner -q '.nameWithOwner' 2>$null) } finally { Pop-Location }
  }
  if (-not $Repo -or $Repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
    throw "Indica el repositorio: -Repo owner/repo"
  }
  $secretos = [ordered]@{
    'ANDROID_BOLETOS_KEYSTORE_B64'      = [Convert]::ToBase64String([IO.File]::ReadAllBytes(($props['storeFile'] -replace '/', '\')))
    'ANDROID_BOLETOS_KEYSTORE_PASSWORD' = $props['storePassword']
    'ANDROID_BOLETOS_KEY_ALIAS'         = $props['keyAlias']
    'ANDROID_BOLETOS_KEY_PASSWORD'      = $props['keyPassword']
  }
  foreach ($n in $secretos.Keys) {
    # --body y no tuberia: PowerShell anade un salto de linea al final de la entrada estandar.
    & gh secret set $n --repo $Repo --body $secretos[$n]
    if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el secreto $n" }
    Write-Host ("  OK  {0,-36} ({1} caracteres)" -f $n, $secretos[$n].Length) -ForegroundColor Green
  }
  Write-Host "Compilar en Actions: gh workflow run mobile-public-play.yml --repo $Repo -f version_name=1.0.0 -f version_code=1"
}

# ------------------------------------------------------------------ versiones
$gradleProps = Get-Content $gradlePropsPath
$codigoActual = ($gradleProps | Select-String -Pattern '^VERSION_CODE=(\d+)')
$nombreActual = ($gradleProps | Select-String -Pattern '^VERSION_NAME=(.+)')
if (-not $codigoActual) { throw "gradle.properties no declara VERSION_CODE." }
if (-not $nombreActual) { throw "gradle.properties no declara VERSION_NAME." }

$currentCode = [int]$codigoActual.Matches.Groups[1].Value
$currentName = $nombreActual.Matches.Groups[1].Value.Trim()
$targetCode = $currentCode
$targetName = $currentName
if ($VersionCode -gt 0) { $targetCode = $VersionCode } elseif ($BumpVersionCode) { $targetCode = $currentCode + 1 }
if ($VersionName -ne "") { $targetName = $VersionName }

if ($targetCode -ne $currentCode -or $targetName -ne $currentName) {
  Write-Host "Version: $currentCode/$currentName -> $targetCode/$targetName (recuerda hacer commit de gradle.properties)" -ForegroundColor Cyan
  $gradleProps -replace '^VERSION_CODE=\d+', "VERSION_CODE=$targetCode" `
               -replace '^VERSION_NAME=.+', "VERSION_NAME=$targetName" |
    Set-Content -Path $gradlePropsPath -Encoding ASCII
}

Write-Host ""
Write-Host "Compilando versionCode=$targetCode versionName=$targetName" -ForegroundColor White
Write-Host "Play rechaza un versionCode ya SUBIDO (aunque se descartara). Revisa el mayor en Play Console." -ForegroundColor Yellow

if (Test-Path $aabPath) { Remove-Item $aabPath -Force }

Push-Location $androidDir
try {
  $tareas = @("testExperiencebtDebugUnitTest", "bundleExperiencebtRelease")
  if ($Clean) { $tareas = @("clean") + $tareas }
  & .\gradlew.bat --no-daemon --no-configuration-cache @tareas
  if ($LASTEXITCODE -ne 0) { throw "bundleExperiencebtRelease fallo (codigo $LASTEXITCODE)" }
}
finally { Pop-Location }

if (-not (Test-Path $aabPath)) { throw "No se genero el AAB en $aabPath" }

# El codigo DEMO (orden de muestra de las capturas) no debe llegar a Play.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($aabPath)
try {
  foreach ($e in $zip.Entries | Where-Object { $_.FullName -like 'base/dex/*.dex' }) {
    $r = New-Object IO.StreamReader($e.Open(), [Text.Encoding]::GetEncoding('ISO-8859-1'))
    try { $txt = $r.ReadToEnd() } finally { $r.Dispose() }
    if ($txt.Contains('demo-llave-solo-capturas')) {
      throw "El AAB contiene datos DEMO ($($e.FullName)). Revisa los BuildConfig.DEMO antes de subirlo."
    }
  }
}
finally { $zip.Dispose() }

# mapping.txt: Play lo recibe dentro del AAB, pero la copia local permite desofuscar a mano.
if (Test-Path $mappingPath) {
  New-Item -ItemType Directory -Force -Path $releaseArchive | Out-Null
  $ign = Join-Path $releaseArchive ".gitignore"
  if (-not (Test-Path $ign)) { Set-Content -Path $ign -Value @("*", "!.gitignore") -Encoding ASCII }
  Copy-Item $mappingPath (Join-Path $releaseArchive "mapping-v$targetCode-$targetName.txt") -Force
}

$listado = & keytool -list -v -keystore ($props['storeFile'] -replace '/', '\') -storepass $props['storePassword'] -alias $props['keyAlias']
$sha = ($listado | Select-String -Pattern 'SHA256:\s*([0-9A-F:]{95})' | Select-Object -First 1).Matches.Groups[1].Value

$item = Get-Item $aabPath
Write-Host ""
Write-Host "AAB listo: $($item.FullName)" -ForegroundColor Green
Write-Host "  versionCode $targetCode   versionName $targetName   $([math]::Round($item.Length / 1MB, 2)) MB"
Write-Host "  SHA-256 de la llave de SUBIDA: $sha"
Write-Host ""
Write-Host "Siguiente paso (apps\mobile-public\TIENDAS.md, seccion Google Play):"
Write-Host "  Play Console > ExperienceBT Boletos > Pruebas > Prueba interna > Crear version > subir este .aab"
Write-Host "  Luego Integridad de la app > copiar la SHA-256 de la llave de FIRMA DE APPS a APP_ANDROID_SHA256."
