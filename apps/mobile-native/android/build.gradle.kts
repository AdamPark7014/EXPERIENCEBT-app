// Mismo toolchain que la app nativa de NEXARA (Gradle 9, AGP 8.13, Kotlin 2.1.10):
// esta maquina ya lo tiene en cache, asi que el primer build no baja medio internet.
//
// Firebase NO esta declarado a proposito. El plugin `google-services` aborta el
// build si falta `google-services.json`, y ExperienceBT todavia no tiene proyecto
// de Firebase. Cuando exista, se anaden aqui los plugins y en `app/` las deps.
plugins {
    id("com.android.application") version "8.13.0" apply false
    id("org.jetbrains.kotlin.android") version "2.1.10" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.10" apply false
}
