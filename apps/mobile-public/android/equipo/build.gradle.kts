/*
 * Los módulos del equipo (plataforma, evento, taquilla, acceso) dentro de la app de boletos. El código es el MISMO de
 * apps/mobile-native: aquí solo se compila como biblioteca. La puerta de entrada es `EquipoVista`.
 */
plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val equipo = "../../../mobile-native/android/app"
val prodApiBase = "https://admin.experiencebt.com.mx/api/v1/"

android {
    namespace = "mx.experiencebt.mobile"
    compileSdk = 36

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("$equipo/proguard-rules.pro")
        buildConfigField("String", "VERSION_NAME", "\"${(project.findProperty("VERSION_NAME") as String?) ?: "1.0.0"}\"")
    }

    buildTypes {
        debug {
            // Solo las capturas (-PDEMO=1) hablan con la API de prueba; 10.0.2.2 es la máquina vista desde el emulador.
            val demo = project.findProperty("DEMO") == "1"
            buildConfigField("String", "API_BASE_URL", if (demo) "\"http://10.0.2.2:4000/api/v1/\"" else "\"$prodApiBase\"")
        }
        release {
            buildConfigField("String", "API_BASE_URL", "\"$prodApiBase\"")
        }
        // La misma version que se publica (R8 y sin depuracion), firmada con la llave de pruebas para medirla en el
        // emulador de CI (mobile-rendimiento.yml). Nunca se sube a una tienda.
        create("medicion") {
            initWith(getByName("release"))
            matchingFallbacks += "release"
            buildConfigField("String", "API_BASE_URL", "\"$prodApiBase\"")
        }
    }

    sourceSets["main"].java.srcDir("$equipo/src/main/java")
    sourceSets["main"].res.srcDir("$equipo/src/main/res")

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

// Las mismas versiones que apps/mobile-native/android/app/build.gradle.kts.
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.02.00"))
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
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
    val cameraX = "1.4.2"
    implementation("androidx.camera:camera-core:$cameraX")
    implementation("androidx.camera:camera-camera2:$cameraX")
    implementation("androidx.camera:camera-lifecycle:$cameraX")
    implementation("androidx.camera:camera-view:$cameraX")
    implementation("com.google.mlkit:barcode-scanning:17.3.0")
    implementation("androidx.browser:browser:1.8.0")
}
