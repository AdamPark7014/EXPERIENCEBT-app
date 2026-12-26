package mx.experiencebt.boletos.ui.tickets

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/**
 * Una pantalla completa encima de la compra (Lugares, Pagar). No es un diálogo del sistema: va en la misma ventana,
 * así llega hasta los bordes en cualquier Android (con cámara o muesca incluida), hereda el ancho de lectura de la
 * pantalla de Comprar y «Atrás» llama a [cerrar]. Tapa y bloquea lo que queda debajo, y mientras está arriba los
 * íconos de la barra de estado siguen el tema, o van claros si arriba hay una foto ([sobreFoto]).
 */
@Composable
internal fun PantallaCompleta(cerrar: () -> Unit, sobreFoto: Boolean = false, content: @Composable () -> Unit) {
    val p = LocalPaleta.current
    BackHandler(onBack = cerrar)
    IconosSistema(sobreFoto)
    Box(
        Modifier.fillMaxSize().background(p.fondo)
            // Sin esto un toque en un hueco de la pantalla de arriba llegaría a la de abajo.
            .pointerInput(Unit) { detectTapGestures { } },
    ) { content() }
}
