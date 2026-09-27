<#
.SINOPSIS
    Levanta un emulador de Android, instala la app nativa de ExperienceBT y la abre.

.DESCRIPCION
    Uso:
        pwsh -File "scripts\mobile\preview-android-emulator.ps1"
        pnpm mobile:android:preview

    Lo que hace, en orden:
        1. Localiza el SDK de Android (ANDROID_HOME, ANDROID_SDK_ROOT o la ruta
           por omision de Android Studio).
        2. Crea el AVD si no existe, descargando la imagen de sistema.
        3. Arranca el emulador si no hay ninguno conectado y espera al arranque.
        4. `gradlew installDebug` y lanza la actividad principal.

    NO hace falta ninguna clave de API. La app no usa Google Maps ni Firebase:
    el mapa no existe y las notificaciones todavia no estan cableadas, asi que
    no hay `google-services.json` ni `GOOGLE_MAPS_API_KEY` que configurar. Si
    algun dia se anaden, este guion tendra que comprobarlas; hoy exigirlas seria
    inventarse un requisito.

.PARAMETER ApiProd
    Compila el APK de depuracion apuntando a la API de produccion
    (`-PDEV_API=prod`) en vez de a `http://10.0.2.2:4000`, que es la maquina
    anfitriona vista desde el emulador. Util para capturas de pantalla.

.EJEMPLO
    pwsh -File "scripts\mobile\preview-android-emulator.ps1" -ApiProd
    pwsh -File "scripts\mobile\preview-android-emulator.ps1" -SkipBuild
#>
[CmdletBinding()]
param(
  [string]$AvdName = "experiencebt_phone",
  # API 34 con Google APIs: muy por encima del minSdk 26 de la app y la imagen
  # que mas maquinas tienen ya en cache. Para probar contra el targetSdk real
  # (36), pasa -SystemImage "system-images;android-36;google_apis;x86_64".
  [string]$SystemImage = "system-images;android-34;google_apis;x86_64",
  [string]$DeviceProfile = "pixel_6",
  [switch]$ApiProd,
  [switch]$SkipBuild,
  [switch]$NoLaunch
)

$ErrorActionPreference = "Stop"

# El guion vive en scripts\mobile, dos niveles por debajo de la raiz del repo.
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$androidDir = Join-Path $repoRoot "apps\mobile-native\android"

if (-not (Test-Path $androidDir)) {
  throw "No existe $androidDir. Comprueba que ejecutas el guion desde este repositorio."
}

$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME }
           elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT }
           else { Join-Path $env:LOCALAPPDATA "Android\Sdk" }

if (-not (Test-Path $sdkRoot)) {
  throw "Android SDK no encontrado en $sdkRoot. Instala Android Studio (o el SDK suelto) y vuelve a intentarlo."
}

$emulatorDir = Join-Path $sdkRoot "emulator"
$platformTools = Join-Path $sdkRoot "platform-tools"
$cmdlineBin = Join-Path $sdkRoot "cmdline-tools\latest\bin"
$emulatorExe = Join-Path $emulatorDir "emulator.exe"
$adbExe = Join-Path $platformTools "adb.exe"
$sdkmanager = Join-Path $cmdlineBin "sdkmanager.bat"
$avdmanager = Join-Path $cmdlineBin "avdmanager.bat"

foreach ($requerido in @($emulatorExe, $adbExe, $sdkmanager, $avdmanager)) {
  if (-not (Test-Path $requerido)) {
    throw "Falta una herramienta del SDK: $requerido`nEn Android Studio: Settings > Languages & Frameworks > Android SDK > SDK Tools, y marca 'Android SDK Command-line Tools' y 'Android Emulator'."
  }
}

# Que las herramientas del SDK ganen a cualquier otra cosa del PATH en esta sesion.
$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
$env:Path = "$emulatorDir;$platformTools;$cmdlineBin;$env:Path"

# `applicationIdSuffix = ".debug"` en app/build.gradle.kts: el APK de
# depuracion se instala como mx.experiencebt.mobile.debug y convive con el de
# produccion en el mismo telefono. La clase de la actividad NO lleva el sufijo:
# el paquete de codigo sigue siendo mx.experiencebt.mobile. Lanzarla con el
# identificador equivocado da "Activity class does not exist".
$applicationId = "mx.experiencebt.mobile"
$debugApplicationId = "$applicationId.debug"
$mainActivity = "$applicationId.MainActivity"

function Write-Paso([string]$Mensaje) {
  Write-Host ""
  Write-Host "==> $Mensaje" -ForegroundColor Cyan
}

function Install-SdkPackage([string]$Paquete) {
  $instalados = & $sdkmanager --list_installed 2>$null | Out-String
  if ($instalados -match [regex]::Escape($Paquete)) {
    Write-Host "Ya instalado: $Paquete"
    return
  }

  Write-Host "Instalando paquete del SDK: $Paquete"
  # sdkmanager pide aceptar licencias de forma interactiva; se responde que si.
  $sies = "y`n" * 80
  $sies | & $sdkmanager --install $Paquete --channel=0
  if ($LASTEXITCODE -ne 0) {
    throw "Fallo 'sdkmanager --install $Paquete' (codigo $LASTEXITCODE)"
  }
}

function Initialize-Avd {
  $existentes = & $emulatorExe -list-avds 2>$null
  if ($existentes -contains $AvdName) {
    Write-Host "AVD existente: $AvdName"
    return
  }

  Write-Paso "Creando AVD '$AvdName' ($SystemImage)"
  Install-SdkPackage "platforms;android-34"
  Install-SdkPackage $SystemImage

  $argumentos = @(
    "create", "avd",
    "--force",
    "--name", $AvdName,
    "--package", $SystemImage,
    "--device", $DeviceProfile
  )

  # "no" = no crear un perfil de hardware a medida de forma interactiva.
  $respuesta = "no`n"
  $respuesta | & $avdmanager @argumentos
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Reintentando sin --device..." -ForegroundColor Yellow
    $respuesta | & $avdmanager create avd --force --name $AvdName --package $SystemImage
    if ($LASTEXITCODE -ne 0) {
      throw "No se pudo crear el AVD $AvdName"
    }
  }

  # GPU del anfitrion: sin esto el emulador va a tirones en Windows y Compose
  # se vuelve inusable.
  $configuracion = Join-Path $env:USERPROFILE ".android\avd\$AvdName.avd\config.ini"
  if (Test-Path $configuracion) {
    $texto = Get-Content $configuracion -Raw
    if ($texto -notmatch "(?m)^hw\.gpu\.enabled=") {
      Add-Content -Path $configuracion -Value "hw.gpu.enabled=yes"
    } else {
      $texto = $texto -replace "(?m)^hw\.gpu\.enabled=.*$", "hw.gpu.enabled=yes"
      Set-Content -Path $configuracion -Value $texto -NoNewline
    }
    if ($texto -notmatch "(?m)^hw\.gpu\.mode=") {
      Add-Content -Path $configuracion -Value "hw.gpu.mode=auto"
    }
  }

  Write-Host "AVD creado: $AvdName"
}

function Wait-ForDevice([int]$TimeoutSec = 240) {
  Write-Host "Esperando a que el emulador termine de arrancar (maximo ${TimeoutSec}s)..."
  $limite = (Get-Date).AddSeconds($TimeoutSec)
  do {
    & $adbExe wait-for-device 2>$null | Out-Null
    $arranque = (& $adbExe shell getprop sys.boot_completed 2>$null | Out-String).Trim()
    if ($arranque -eq "1") {
      Write-Host "Emulador listo."
      return
    }
    Start-Sleep -Seconds 3
  } while ((Get-Date) -lt $limite)

  throw "Se agoto la espera del arranque del emulador. Abrelo a mano desde Android Studio (Device Manager) y vuelve a ejecutar con -SkipBuild si ya estaba compilado."
}

function Start-EmulatorIfNeeded {
  $dispositivos = & $adbExe devices | Select-Object -Skip 1 | Where-Object { $_ -match "device$" }
  $emuladores = $dispositivos | Where-Object { $_ -match "^emulator-" }

  if ($emuladores) {
    Write-Host "Ya hay un emulador conectado: $($emuladores -join ', ')"
    return
  }

  if ($dispositivos) {
    # Un telefono real conectado por USB vale igual: installDebug lo usa.
    Write-Host "Hay un dispositivo fisico conectado; se instalara ahi." -ForegroundColor Yellow
    return
  }

  Write-Paso "Arrancando el emulador $AvdName"
  Start-Process -FilePath $emulatorExe -ArgumentList @(
    "-avd", $AvdName,
    "-netdelay", "none",
    "-netspeed", "full"
  ) | Out-Null

  Wait-ForDevice
}

# ---------------------------------------------------------------- principal
Write-Host "ExperienceBT - vista previa de Android"
Write-Host "SDK  : $sdkRoot"
Write-Host "Repo : $repoRoot"

Initialize-Avd
Start-EmulatorIfNeeded

if (-not $SkipBuild) {
  Write-Paso "Compilando e instalando el APK de depuracion"
  Push-Location $androidDir
  try {
    $tareas = @("installDebug", "--no-daemon")
    if ($ApiProd) {
      # La misma bandera que lee app/build.gradle.kts para apuntar el debug a
      # https://admin.experiencebt.com.mx/api/v1/ en vez de a 10.0.2.2:4000.
      $tareas += "-PDEV_API=prod"
      Write-Host "API: produccion (admin.experiencebt.com.mx)" -ForegroundColor Yellow
    } else {
      Write-Host "API: http://10.0.2.2:4000/api/v1/ (tu maquina, vista desde el emulador)" -ForegroundColor DarkGray
    }

    & .\gradlew.bat @tareas
    if ($LASTEXITCODE -ne 0) {
      throw "Fallo 'gradlew installDebug' (codigo $LASTEXITCODE)"
    }
  }
  finally {
    Pop-Location
  }
}

if (-not $NoLaunch) {
  Write-Paso "Abriendo $debugApplicationId/$mainActivity"
  # `am start` devuelve 0 aunque la actividad no exista: el fallo solo aparece
  # como "Error type 3" en la salida. Por eso se mira el texto, no el codigo.
  $salida = (& $adbExe shell am start -n "$debugApplicationId/$mainActivity" 2>&1 | Out-String)
  if ($LASTEXITCODE -ne 0 -or $salida -match "Error") {
    Write-Host $salida.Trim() -ForegroundColor DarkGray
    Write-Host "Reintentando por el lanzador..." -ForegroundColor Yellow
    $salida = (& $adbExe shell monkey -p $debugApplicationId -c android.intent.category.LAUNCHER 1 2>&1 | Out-String)
    if ($LASTEXITCODE -ne 0 -or $salida -match "No activities found") {
      Write-Host $salida.Trim() -ForegroundColor DarkGray
      throw "No se pudo abrir la app. Comprueba que esta instalada con: adb shell pm list packages | findstr experiencebt"
    }
  }
}

Write-Host ""
Write-Host "Vista previa lista en el emulador." -ForegroundColor Green
Write-Host ""
Write-Host "Para iterar la interfaz sin reinstalar: abre Android Studio en"
Write-Host "  $androidDir"
Write-Host "y usa Run sobre el mismo emulador (Live Edit / Apply Changes)."
Write-Host ""
Write-Host "Enlaces profundos, para probar sin navegar a mano:"
Write-Host "  adb shell am start -a android.intent.action.VIEW -d ""experiencebt://taquilla"""
Write-Host ""
Write-Host "iOS no compila en Windows. Lo compila CI en macOS: ver apps/mobile-native/README.md."
