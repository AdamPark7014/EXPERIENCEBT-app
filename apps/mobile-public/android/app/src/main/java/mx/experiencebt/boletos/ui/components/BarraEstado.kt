package mx.experiencebt.boletos.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.view.Window
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.view.WindowCompat
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/**
 * Color de los íconos del sistema (hora, batería y barra de navegación). Las pantallas se apilan, así que cada una
 * dice cómo es su fondo y manda la última que abrió; al cerrarse vuelve a mandar la de abajo. Guardar y reponer «el
 * valor de antes» dejaba la hora blanca sobre blanco cuando dos pantallas entraban juntas.
 */
internal class PilaBarras {
    class Pedido(var estadoOscuro: Boolean = false, var navegacionOscura: Boolean = false)

    private val pedidos = mutableListOf<Pedido>()

    /** El tema de la app: manda cuando ninguna pantalla pidió otra cosa. */
    var temaOscuro = false

    fun entra(p: Pedido) { pedidos += p }
    fun sale(p: Pedido) { pedidos -= p }

    /** (fondo oscuro arriba, fondo oscuro abajo); sin pedidos manda el tema. */
    fun vigente(): Pair<Boolean, Boolean> =
        pedidos.lastOrNull()?.let { it.estadoOscuro to it.navegacionOscura } ?: (temaOscuro to temaOscuro)
}

private val pila = PilaBarras()

/** El tema de la app cambió: los íconos lo siguen, salvo donde una pantalla abierta pida otra cosa. */
internal fun barrasDelTema(ventana: Window, oscuro: Boolean) {
    pila.temaOscuro = oscuro
    aplicarBarras(ventana)
}

private fun aplicarBarras(ventana: Window) {
    val (estado, navegacion) = pila.vigente()
    WindowCompat.getInsetsController(ventana, ventana.decorView).apply {
        isAppearanceLightStatusBars = !estado
        isAppearanceLightNavigationBars = !navegacion
    }
}

private tailrec fun Context.ventana(): Window? = when (this) {
    is Activity -> window
    is ContextWrapper -> baseContext.ventana()
    else -> null
}

/** Mientras esta pantalla esté arriba. [sobreFoto]: detrás de la hora hay una foto; [todoOscuro]: también abajo. */
@Composable
internal fun IconosSistema(sobreFoto: Boolean = false, todoOscuro: Boolean = false) {
    val tema = LocalPaleta.current.oscuro
    val ventana = LocalContext.current.ventana()
    val pedido = remember { PilaBarras.Pedido() }
    DisposableEffect(ventana) {
        pila.entra(pedido)
        onDispose {
            pila.sale(pedido)
            ventana?.let { aplicarBarras(it) }
        }
    }
    SideEffect {
        pedido.estadoOscuro = tema || sobreFoto || todoOscuro
        pedido.navegacionOscura = tema || todoOscuro
        ventana?.let { aplicarBarras(it) }
    }
}
