package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Cuánto lugar hay en la ventana (no en el aparato: en pantalla dividida una tableta puede ser [Telefono]).
 * Los mismos cortes en Android y iPad: 600 y 960 puntos.
 */
enum class Ancho {
    /** Una columna y barra abajo. */
    Telefono,

    /** Tableta en vertical: menú a la izquierda con ícono y nombre, y dos tarjetas por renglón. */
    Tableta,

    /** Tableta en horizontal o ventana grande: menú con la marca, como el panel, y dos columnas. */
    Escritorio;

    val grande: Boolean get() = this != Telefono
    val doble: Boolean get() = this == Escritorio

    /** Ancho del menú lateral. */
    val riel: Dp get() = when (this) { Telefono -> 0.dp; Tableta -> 96.dp; Escritorio -> 240.dp }
}

val LocalAncho = staticCompositionLocalOf { Ancho.Telefono }

/** Un teléfono acostado es ancho pero muy bajo: sigue siendo teléfono. */
fun anchoDe(ancho: Dp, alto: Dp): Ancho = when {
    ancho < 600.dp || alto < 480.dp -> Ancho.Telefono
    ancho < 960.dp -> Ancho.Tableta
    else -> Ancho.Escritorio
}

@Composable
fun ConAncho(contenido: @Composable () -> Unit) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        CompositionLocalProvider(LocalAncho provides anchoDe(maxWidth, maxHeight), content = contenido)
    }
}
