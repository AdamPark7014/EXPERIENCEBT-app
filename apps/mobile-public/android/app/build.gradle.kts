import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/*
 * Firma de subida a Google Play. Dos fuentes, la primera que exista gana; ninguna entra a Git:
 *  1. Variables de entorno (GitHub Actions, `.github/workflows/mobile-public-play.yml`):
 *     BOLETOS_KEYSTORE_FILE, BOLETOS_KEYSTORE_PASSWORD, BOLETOS_KEY_ALIAS, BOLETOS_KEY_PASSWORD.
 *  2. `android/key.properties` (ignorado en .gitignore), que escribe `scripts/mobile/build-play-aab-boletos.ps1`
 *     con `storeFile` ABSOLUTO fuera del repo (C:\dev\secrets\experiencebt\boletos-upload.jks).
 * Sin ninguna, `bundleRelease`/`assembleRelease` abortan (ver el final del archivo): nunca un release firmado en debug.
 */
val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.exists()) {
    FileInputStream(keystorePropertiesFile).use { keystoreProperties.load(it) }
}

fun firma(env: String, prop: String): String? =
    System.getenv(env)?.takeIf { it.isNotBlank() } ?: (keystoreProperties[prop] as String?)?.takeIf { it.isNotBlank() }

val firmaStoreFile: String? = firma("BOLETOS_KEYSTORE_FILE", "storeFile")
val firmaStorePassword: String? = firma("BOLETOS_KEYSTORE_PASSWORD", "storePassword")
val firmaKeyAlias: String? = firma("BOLETOS_KEY_ALIAS", "keyAlias")
val firmaKeyPassword: String? = firma("BOLETOS_KEY_PASSWORD", "keyPassword") ?: firmaStorePassword
val hayFirmaRelease: Boolean =
    firmaStoreFile != null && firmaStorePassword != null && firmaKeyAlias != null && firmaKeyPassword != null

/**
 * Firebase (avisos push, ola 3): datos de la app de Firebase por variable de entorno (secretos de GitHub Actions) o
 * propiedad de Gradle (`~/.gradle/gradle.properties`), nunca en el repo. Vacíos: la build sale sin push.
 */
fun datoFirebase(nombre: String): String =
    (System.getenv(nombre)?.takeIf { it.isNotBlank() } ?: (project.findProperty(nombre) as String?)?.takeIf { it.isNotBlank() })
        .orEmpty().replace("\"", "")

val declaredVersionCode: Int? = (project.findProperty("VERSION_CODE") as String?)?.toIntOrNull()
val declaredVersionName: String? = project.findProperty("VERSION_NAME") as String?

/**
 * App publica (comprador). La API vive en el host de cada cliente
 * (`https://{slug}.experiencebt.com.mx/api/v1/`): Traefik resuelve el tenant por el Host.
 *
 * Ronda 9 §4.5: un flavor por cliente (dimension "cliente"). Alta de un cliente nuevo = un flavor aqui +
 * `src/<cliente>/res` (icono, nombre, splash) + su copia `assets/clientes/<host>.json`, sin tocar Kotlin.
 *  - experiencebt (por omision): la app de las tiendas, `mx.experiencebt.boletos`. Modo "marketplace": los eventos de
 *    todos los clientes, con la marca de ExperienceBT; el color de cada cliente solo sale dentro de su evento.
 *  - feria: marca blanca de la Feria de Puebla (`mx.experiencebt.boletos.feria`), con su host y su rosa fijos. No se publica.
 */
android {
    namespace = "mx.experiencebt.boletos"
    compileSdk = 36

    defaultConfig {
        applicationId = "mx.experiencebt.boletos"
        buildConfigField("String", "FCM_PROJECT_ID", "\"${datoFirebase("FCM_PROJECT_ID")}\"")
        buildConfigField("String", "FCM_SENDER_ID", "\"${datoFirebase("FCM_SENDER_ID")}\"")
        buildConfigField("String", "FCM_API_KEY", "\"${datoFirebase("FCM_API_KEY")}\"")
        minSdk = 26
        targetSdk = 36
        versionCode = declaredVersionCode ?: 1
        versionName = declaredVersionName ?: "1.0.0"
        vectorDrawables.useSupportLibrary = true
    }

    signingConfigs {
        create("release") {
            if (hayFirmaRelease) {
                keyAlias = firmaKeyAlias
                keyPassword = firmaKeyPassword
                // rootProject.file acepta ruta absoluta (la recomendada) o relativa a android/.
                storeFile = rootProject.file(firmaStoreFile!!)
                storePassword = firmaStorePassword
            }
        }
    }

    flavorDimensions += "cliente"
    productFlavors {
        create("experiencebt") {
            dimension = "cliente"
            isDefault = true
            applicationId = "mx.experiencebt.boletos"
            buildConfigField("String", "MODO", "\"marketplace\"")
            buildConfigField("String", "HOST_FIJO", "\"admin.experiencebt.com.mx\"")
            buildConfigField("String", "HOSTS_EXTRA", "\"\"")
            buildConfigField("boolean", "MARCA_FIJA", "false")
            // El secreto conserva su nombre: Firebase lo dio para este mismo applicationId.
            buildConfigField("String", "FCM_APP_ID", "\"${datoFirebase("FCM_APP_ID_FERIA")}\"")
            manifestPlaceholders["hostEnlaces"] = "feriapuebla.experiencebt.com.mx"
        }
        create("feria") {
            dimension = "cliente"
            applicationId = "mx.experiencebt.boletos.feria"
            buildConfigField("String", "MODO", "\"cliente\"")
            buildConfigField("String", "HOST_FIJO", "\"feriapuebla.experiencebt.com.mx\"")
            buildConfigField("String", "HOSTS_EXTRA", "\"\"")
            buildConfigField("boolean", "MARCA_FIJA", "true")
            buildConfigField("String", "FCM_APP_ID", "\"\"")
            manifestPlaceholders["hostEnlaces"] = "feriapuebla.experiencebt.com.mx"
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isMinifyEnabled = false
            // -PDEMO=1 llena "Mis boletos" con un boleto de muestra y abre pantallas de muestra (solo capturas del capataz).
            buildConfigField("boolean", "DEMO", if (project.findProperty("DEMO") == "1") "true" else "false")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            // DEMO siempre false en release, aunque se pase -PDEMO=1: R8 elimina el código de muestra.
            buildConfigField("boolean", "DEMO", "false")
            isDebuggable = false
            signingConfig = if (hayFirmaRelease) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        // La misma version que se publica (R8 y sin depuracion), firmada con la llave de pruebas para medirla en el
        // emulador de CI (mobile-rendimiento.yml). Nunca se sube a una tienda.
        create("medicion") {
            initWith(getByName("release"))
            matchingFallbacks += "release"
            applicationIdSuffix = ".medicion"
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    // El recinto 3D es el mismo archivo en Android e iPhone (se hace con packages/venue-stage/embed/construir.mjs).
    sourceSets["main"].assets.srcDir("../../recinto")

    packaging {
        resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}", "/META-INF/DEPENDENCIES")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlin {
        compilerOptions {
            jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
        }
    }
}

dependencies {
    implementation(project(":equipo"))

    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)

    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("com.google.android.material:material:1.12.0")

    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("androidx.compose.material3:material3:1.3.2")
    implementation("androidx.compose.material:material-icons-extended")

    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    // Avisos push (ola 3): solo mensajería, sin Analytics ni el plugin de google-services.
    implementation(platform("com.google.firebase:firebase-bom:34.0.0"))
    implementation("com.google.firebase:firebase-messaging")
    // Cobro de la pasarela en pestaña del sistema (Custom Tabs), nunca WebView.
    implementation("androidx.browser:browser:1.8.0")
    // QR del boleto generado en el telefono: funciona sin señal.
    implementation("com.google.zxing:core:3.5.3")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}

gradle.taskGraph.whenReady {
    val releaseTask = allTasks.any {
        it.name.contains("Release") && (it.name.startsWith("bundle") || it.name.startsWith("assemble"))
    }
    if (releaseTask) {
        check(hayFirmaRelease) {
            "Falta la firma de subida (key.properties o BOLETOS_KEYSTORE_*): el release quedaria firmado en debug."
        }
        check(rootProject.file(firmaStoreFile!!).exists()) { "No existe el keystore: $firmaStoreFile" }
        check(project.findProperty("DEMO") != "1") { "-PDEMO=1 es solo para capturas de depuracion, nunca para release." }
        check(declaredVersionCode != null) { "Falta VERSION_CODE en gradle.properties." }
        check(declaredVersionName != null) { "Falta VERSION_NAME en gradle.properties." }
    }
}
