import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

val declaredVersionCode: Int? = (project.findProperty("VERSION_CODE") as String?)?.toIntOrNull()
val declaredVersionName: String? = project.findProperty("VERSION_NAME") as String?

/**
 * La API no tiene host propio: Traefik la enruta por `PathPrefix(/api)` dentro de
 * cada dominio del producto, y Nest anade el prefijo global `api/v1`. De ahi que
 * la base sea `https://admin.experiencebt.com.mx/api/v1/` y no `api.experiencebt…`.
 * Si algun dia se levanta un host dedicado, se cambia solo aqui.
 */
val prodApiBase = "https://admin.experiencebt.com.mx/api/v1/"

android {
    namespace = "mx.experiencebt.mobile"
    compileSdk = 36

    defaultConfig {
        applicationId = "mx.experiencebt.mobile"
        minSdk = 26 // Keystore con StrongBox y BLE estable; por debajo no compensa.
        targetSdk = 36
        versionCode = declaredVersionCode ?: 1
        versionName = declaredVersionName ?: "0.1.0"
        vectorDrawables.useSupportLibrary = true
    }

    signingConfigs {
        create("release") {
            if (keystorePropertiesFile.exists()) {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                storeFile = rootProject.file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isMinifyEnabled = false
            // 10.0.2.2 es el host de la maquina vista desde el emulador.
            // -PDEV_API=prod apunta el debug a produccion (util para capturas).
            val useProd = project.findProperty("DEV_API") == "prod"
            buildConfigField(
                "String",
                "API_BASE_URL",
                if (useProd) "\"$prodApiBase\"" else "\"http://10.0.2.2:4000/api/v1/\"",
            )
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            buildConfigField("String", "API_BASE_URL", "\"$prodApiBase\"")
            // Sin key.properties degrada a la firma de debug para que la
            // CONFIGURACION no reviente en maquinas sin keystore. El preflight
            // del final aborta antes de producir un AAB firmado en debug.
            signingConfig = if (keystorePropertiesFile.exists()) {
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
            buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:4000/api/v1/\"")
        }
    }

    // El recinto en 3D: el mismo archivo que lleva la app del publico.
    sourceSets["main"].assets.srcDir("../../../mobile-public/recinto")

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

    packaging {
        resources.excludes += setOf(
            "/META-INF/{AL2.0,LGPL2.1}",
            "/META-INF/DEPENDENCIES",
        )
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)
    androidTestImplementation(composeBom)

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
    implementation("io.coil-kt:coil-compose:2.7.0")

    implementation("androidx.navigation:navigation-compose:2.9.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-moshi:2.11.0")
    implementation("com.squareup.retrofit2:converter-scalars:2.11.0")
    implementation("com.squareup.moshi:moshi-kotlin:1.15.2")

    implementation("androidx.datastore:datastore-preferences:1.1.7")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("androidx.biometric:biometric:1.1.0")
    // QR de los enlaces que se comparten.
    implementation("com.google.zxing:core:3.5.3")
    implementation("androidx.fragment:fragment-ktx:1.8.6")

    // Control de acceso: camara + lectura de QR en el dispositivo (sin red).
    val cameraX = "1.4.2"
    implementation("androidx.camera:camera-core:$cameraX")
    implementation("androidx.camera:camera-camera2:$cameraX")
    implementation("androidx.camera:camera-lifecycle:$cameraX")
    implementation("androidx.camera:camera-view:$cameraX")
    implementation("com.google.mlkit:barcode-scanning:17.3.0")

    // Pagina publica del evento embebida, con la barra del sistema.
    implementation("androidx.browser:browser:1.8.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.8.1")
}

/**
 * Preflight de release: sin `key.properties` o sin `VERSION_CODE` declarado, un
 * `bundleRelease` produciria un AAB firmado en debug que Play rechaza despues de
 * media hora de subida. Mejor fallar en 2 segundos.
 */
gradle.taskGraph.whenReady {
    val releaseTask = allTasks.any {
        it.name.contains("Release") && (it.name.startsWith("bundle") || it.name.startsWith("assemble"))
    }
    if (releaseTask) {
        check(keystorePropertiesFile.exists()) {
            "Falta key.properties: el release quedaria firmado en debug. Ver README."
        }
        check(declaredVersionCode != null) {
            "Falta VERSION_CODE en gradle.properties."
        }
        check(declaredVersionName != null) {
            "Falta VERSION_NAME en gradle.properties."
        }
    }
}
