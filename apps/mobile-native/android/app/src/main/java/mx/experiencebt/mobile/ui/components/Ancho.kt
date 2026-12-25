package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.compositionLocalOf

/**
 * Cuanto espacio hay. Los mismos cortes que la app del publico y que el iPad.
 * `Tableta` (vertical): menu lateral de iconos. `Escritorio` (tableta en
 * horizontal): menu con nombres y tableros a dos columnas, como el panel web.
 */
enum class Ancho {
    Telefono, Tableta, Escritorio;

    val grande: Boolean get() = this != Telefono
    val doble: Boolean get() = this == Escritorio
}

val LocalAncho = staticCompositionLocalOf { Ancho.Telefono }

/** La pantalla actual es un destino del menu lateral: sobra la flecha de volver. */
val LocalEnMenu = compositionLocalOf { false }

@Composable
fun ConAncho(content: @Composable () -> Unit) {
    val c = LocalConfiguration.current
    val ancho = when {
        // Un telefono acostado es ancho pero bajito: sigue siendo telefono.
        c.screenWidthDp < 600 || c.screenHeightDp < 480 -> Ancho.Telefono
        c.screenWidthDp < 960 -> Ancho.Tableta
        else -> Ancho.Escritorio
    }
    CompositionLocalProvider(LocalAncho provides ancho, content = content)
}

/** Centra y limita: un formulario de orilla a orilla en tableta no se puede leer. */
fun Modifier.columna(maximo: Dp = 720.dp): Modifier =
    fillMaxWidth().wrapContentWidth(Alignment.CenterHorizontally).widthIn(max = maximo).fillMaxWidth()
