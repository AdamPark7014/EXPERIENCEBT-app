package mx.experiencebt.boletos.ui.components

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.MailOutline
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Contacto
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.ui.util.Acciones

/**
 * Filas de ayuda dentro de un [Grupo] (ronda 8 §4.8): WhatsApp y correo de soporte solo si el cliente o [Contacto]
 * tienen los datos oficiales (hoy null: no salen), y siempre «Centro de ayuda». [folio] va en el mensaje; nunca el token.
 * [divisorInicial] dibuja la línea de arriba de la primera fila (cuando el grupo ya tiene filas antes).
 */
@Composable
fun FilasContacto(catalogo: EventoCatalogo, folio: String?, divisorInicial: Boolean = false) {
    val ctx = LocalContext.current
    var divisor = divisorInicial
    Contacto.whatsapp?.let { numero ->
        Fila(
            "Escríbenos por WhatsApp", icono = Icons.AutoMirrored.Outlined.Chat, subtitulo = Contacto.horario,
            chevron = true, divisor = divisor,
            onClick = { Acciones.whatsapp(ctx, numero, Contacto.textoWhatsapp(folio)) },
        )
        divisor = true
    }
    // El correo de soporte del cliente (`theme.supportEmail`, ronda 9 §1.7) manda; si no, el de ExperienceBT.
    (catalogo.correoSoporte ?: Contacto.correo)?.let { correo ->
        Fila(
            "Correo de soporte", icono = Icons.Outlined.MailOutline, subtitulo = correo, chevron = true, divisor = divisor,
            onClick = {
                val sistema = "Android ${Build.VERSION.RELEASE} · ${Build.MANUFACTURER} ${Build.MODEL}"
                Acciones.escribirCorreo(ctx, correo, Contacto.asuntoCorreo(folio), Contacto.cuerpoCorreo(folio, BuildConfig.VERSION_NAME, sistema))
            },
        )
        divisor = true
    }
    Fila(
        "Centro de ayuda", icono = Icons.AutoMirrored.Outlined.HelpOutline, subtitulo = "Preguntas y soporte en la web",
        chevron = true, divisor = divisor, onClick = { Acciones.abrirWeb(ctx, catalogo.web + "/ayuda") },
    )
}

/** Hápticos del sistema (ronda 8 §4.10): éxito al confirmar la compra o el turno, y un tic al cambiar la cantidad. */
object Hapticos {
    fun exito(v: View) {
        v.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS)
    }

    fun seleccion(v: View) {
        v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
    }

    /** Aviso que pide atención (quedan 2 minutos del apartado). */
    fun aviso(v: View) {
        v.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS)
    }
}
