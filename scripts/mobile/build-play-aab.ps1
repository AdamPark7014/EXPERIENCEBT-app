<#
.SINOPSIS
    Compila el Android App Bundle (.aab) firmado de ExperienceBT para Google Play.

.DESCRIPCION
    Uso:
        pwsh -File "scripts\mobile\build-play-aab.ps1" -CreateKeystore   # la primera vez
        pwsh -File "scripts\mobile\build-play-aab.ps1" -BumpVersionCode  # publicacion normal
        pwsh -File "scripts\mobile\build-play-aab.ps1" -VersionCode 9 -VersionName 1.1.0
        pnpm mobile:android:play-aab

    Resultado:
        apps\mobile-native\android\app\build\outputs\bundle\release\app-release.aab

    Tres decisiones que no son obvias:

      - El AAB anterior se BORRA antes de compilar. Si la compilacion falla, no
        queda en disco un bundle viejo al que subir por equivocacion.
      - Play NUNCA reutiliza un versionCode, ni siquiera de un bundle que se
        descarto sin publicar. Por eso el guion insiste en subirlo.
      - El mapping.txt se archiva junto al AAB con su versionCode. El bundle ya
        lo lleva dentro (AGP lo empaqueta y Play desofusca solo los informes de
        Android Vitals), pero la copia local es lo unico que permite desofuscar
        a mano un stack trace que llegue por soporte meses despues.

    No hay Firebase ni Google Maps en esta app: no se comprueba
    `google-services.json` ni ninguna clave de API, porque no existe ninguna.
#>
[CmdletBinding()]
param(
  [switch]$CreateKeystore,
  [switch]$Clean,
  [switch]$BumpVersionCode,
  [int]$VersionCode = 0,
  [string]$VersionName = "",
  [string]$KeyAlias = "experiencebt",
  [string]$StoreFileName = "experiencebt-upload.jks",
  # Datos del certificado de firma. Solo lo que se sabe con certeza: nombre y
  # pais. keytool acepta un dname parcial; inventar ciudad o razon social solo
  # sirve para tener que corregirlo despues.
  [string]$Dname = "CN=ExperienceBT, O=ExperienceBT, C=MX"
)

$ErrorActionPreference = "Stop"

# El guion vive en scripts\mobile, dos niveles por debajo de la raiz del repo.
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$androidDir = Join-Path $repoRoot "apps\mobile-native\android"
$keystorePath = Join-Path $androidDir $StoreFileName
$keyPropsPath = Join-Path $androidDir "key.properties"
$gradlePropsPath = Join-Path $androidDir "gradle.properties"
$aabPath = Join-Path $androidDir "app\build\outputs\bundle\release\app-release.aab"
$mappingPath = Join-Path $androidDir "app\build\outputs\mapping\release\mapping.txt"
$releaseArchive = Join-Path $repoRoot "apps\mobile-native\play-releases"

function New-ClaveFuerte([int]$Longitud = 28) {
  $caracteres = (48..57 + 65..90 + 97..122) | ForEach-Object { [char]$_ }
  -join (1..$Longitud | ForEach-Object { $caracteres | Get-Random })
}

if (-not (Test-Path $androidDir)) {
  throw "No existe $androidDir. Comprueba que ejecutas el guion desde este repositorio."
}

Push-Location $androidDir
try {
  # ---------------------------------------------------------------- keystore
  if ($CreateKeystore -or (-not (Test-Path $keystorePath))) {
    if ((Test-Path $keystorePath) -and -not $CreateKeystore) {
      Write-Host "El keystore ya existe: $keystorePath"
    } else {
      if (Test-Path $keystorePath) {
        throw "Ya existe $keystorePath. Borrarlo significa perder la firma de subida a Play: hazlo solo a mano y sabiendo lo que implica."
      }

      $storePassword = New-ClaveFuerte 28
      $keyPassword = $storePassword

      Write-Host "Generando el keystore de subida..." -ForegroundColor Cyan
      & keytool -genkeypair `
        -v `
        -keystore $StoreFileName `
        -alias $KeyAlias `
        -keyalg RSA `
        -keysize 2048 `
        -validity 10000 `
        -storepass $storePassword `
        -keypass $keyPassword `
        -dname $Dname

      if ($LASTEXITCODE -ne 0) {
        throw "keytool fallo (codigo $LASTEXITCODE). Comprueba que hay un JDK 17 en el PATH: 'java -version'."
      }

      # key.properties esta en el .gitignore del modulo de Android: contiene
      # contrasenas en claro y no debe entrar nunca al repositorio.
      @"
storePassword=$storePassword
keyPassword=$keyPassword
keyAlias=$KeyAlias
storeFile=$StoreFileName
"@ | Set-Content -Path $keyPropsPath -Encoding ASCII

      Write-Host ""
      Write-Host "IMPORTANTE: respalda estos dos archivos fuera de la maquina." -ForegroundColor Yellow
      Write-Host "Sin ellos NO se puede volver a actualizar la app en Play:" -ForegroundColor Yellow
      Write-Host "  - $keystorePath"
      Write-Host "  - $keyPropsPath"
      Write-Host ""
    }
  }

  if (-not (Test-Path $keyPropsPath)) {
    throw "Falta key.properties. Ejecuta el guion con -CreateKeystore, o copia el keystore respaldado y escribe key.properties a mano."
  }

  # ---------------------------------------------------------------- versiones
  if (-not (Test-Path $gradlePropsPath)) {
    throw "No existe $gradlePropsPath"
  }

  $gradleProps = Get-Content $gradlePropsPath
  $codigoActual = ($gradleProps | Select-String -Pattern '^VERSION_CODE=(\d+)')
  $nombreActual = ($gradleProps | Select-String -Pattern '^VERSION_NAME=(.+)')

  if (-not $codigoActual) { throw "gradle.properties no declara VERSION_CODE." }
  if (-not $nombreActual) { throw "gradle.properties no declara VERSION_NAME." }

  $currentCode = [int]$codigoActual.Matches.Groups[1].Value
  $currentName = $nombreActual.Matches.Groups[1].Value.Trim()

  $targetCode = $currentCode
  $targetName = $currentName

  if ($VersionCode -gt 0) { $targetCode = $VersionCode }
  elseif ($BumpVersionCode) { $targetCode = $currentCode + 1 }

  if ($VersionName -ne "") { $targetName = $VersionName }

  if ($targetCode -ne $currentCode -or $targetName -ne $currentName) {
    Write-Host "Actualizando version: $currentCode/$currentName -> $targetCode/$targetName" -ForegroundColor Cyan
    $actualizado = $gradleProps `
      -replace '^VERSION_CODE=\d+', "VERSION_CODE=$targetCode" `
      -replace '^VERSION_NAME=.+', "VERSION_NAME=$targetName"
    Set-Content -Path $gradlePropsPath -Value $actualizado -Encoding ASCII
  }

  Write-Host ""
  Write-Host "Compilando versionCode=$targetCode versionName=$targetName" -ForegroundColor White
  Write-Host "RECUERDA: Play rechaza un versionCode ya SUBIDO, aunque el bundle se" -ForegroundColor Yellow
  Write-Host "descartara y nunca se publicara. Comprueba el mayor subido en Play" -ForegroundColor Yellow
  Write-Host "Console > Versiones > Panel de la app antes de subir este AAB." -ForegroundColor Yellow
  Write-Host ""

  # ------------------------------------------------- borrar el bundle anterior
  if (Test-Path $aabPath) {
    $fecha = (Get-Item $aabPath).LastWriteTime
    Write-Host "Borrando el AAB anterior (del $fecha)..." -ForegroundColor DarkGray
    Remove-Item $aabPath -Force
  }

  Write-Host "Compilando bundleRelease..." -ForegroundColor Cyan
  # El preflight de app/build.gradle.kts aborta aqui mismo si falta
  # key.properties o alguna de las dos versiones: mas vale fallar en dos
  # segundos que producir un AAB firmado en debug que Play rechaza despues de
  # media hora de subida.
  $tarea = if ($Clean) { @("clean", "bundleRelease") } else { @("bundleRelease") }
  & .\gradlew.bat --no-daemon @tarea
  if ($LASTEXITCODE -ne 0) {
    throw "bundleRelease fallo (codigo $LASTEXITCODE)"
  }

  if (-not (Test-Path $aabPath)) {
    throw "No se genero el AAB en $aabPath"
  }

  # ------------------------------------------------------ archivar mapping.txt
  if (Test-Path $mappingPath) {
    if (-not (Test-Path $releaseArchive)) {
      New-Item -ItemType Directory -Path $releaseArchive | Out-Null
    }
    # El mapping puede pasar de 100 MB: que la carpeta se ignore sola en vez de
    # depender de que alguien se acuerde de tocar el .gitignore de la raiz.
    $archiveIgnore = Join-Path $releaseArchive ".gitignore"
    if (-not (Test-Path $archiveIgnore)) {
      Set-Content -Path $archiveIgnore -Value @("*", "!.gitignore") -Encoding ASCII
    }
    $copiaMapping = Join-Path $releaseArchive "mapping-v$targetCode-$targetName.txt"
    Copy-Item $mappingPath $copiaMapping -Force
    $mb = [math]::Round((Get-Item $copiaMapping).Length / 1MB, 1)
    Write-Host "mapping.txt archivado ($mb MB): $copiaMapping" -ForegroundColor DarkGray
  }
  else {
    Write-Host "AVISO: no se encontro mapping.txt en $mappingPath" -ForegroundColor Yellow
    Write-Host "Sin el, un stack trace ofuscado de esta version no se puede leer nunca mas." -ForegroundColor Yellow
  }

  $item = Get-Item $aabPath
  Write-Host ""
  Write-Host "AAB listo:" -ForegroundColor Green
  Write-Host "  $($item.FullName)"
  Write-Host "  versionCode: $targetCode   versionName: $targetName"
  Write-Host "  Tamano: $([math]::Round($item.Length / 1MB, 2)) MB"
  Write-Host ""
  Write-Host "Siguiente paso en Play Console:"
  Write-Host "  1) https://play.google.com/console"
  Write-Host "  2) Crear la app si no existe, con el paquete mx.experiencebt.mobile"
  Write-Host "  3) Prueba interna o Produccion > Crear version > subir este .aab"
  Write-Host "  4) Completar ficha, clasificacion de contenido, privacidad y paises"
  Write-Host ""
  Write-Host "ANTES de promover a Produccion: prueba el AAB MINIFICADO en un telefono" -ForegroundColor Yellow
  Write-Host "real (bundletool build-apks --local-testing). El APK de depuracion no" -ForegroundColor Yellow
  Write-Host "pasa por R8, asi que no prueba las reglas de ProGuard ni el recorte de" -ForegroundColor Yellow
  Write-Host "recursos: los modelos de Moshi y las respuestas de la API son justo lo" -ForegroundColor Yellow
  Write-Host "que se rompe ahi y en debug no se nota." -ForegroundColor Yellow
}
finally {
  Pop-Location
}
