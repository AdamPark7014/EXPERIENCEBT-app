package mx.experiencebt.boletos.ui.wallet

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.EventRepeat
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.ui.graphics.vector.ImageVector
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Situacion
import mx.experiencebt.boletos.ui.components.Tono
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Pastilla de la tarjeta de la cartera para cada estado de la orden (ronda 8 §4.3 y §4.4). */
internal fun pastillaDe(o: OrdenGuardada, ahora: Long): Triple<String, ImageVector?, Tono> {
    val usados = o.pases?.pases?.count { it.usado } ?: 0
    return when (o.situacion(ahora)) {
        Situacion.CONFIRMANDO -> Triple(Situacion.CONFIRMANDO.pastilla, Icons.Outlined.HourglassTop, Tono.Aviso)
        Situacion.PAGO_PENDIENTE -> Triple(Situacion.PAGO_PENDIENTE.pastilla, Icons.Outlined.Schedule, Tono.Aviso)
        Situacion.NO_COMPLETADA -> Triple(Situacion.NO_COMPLETADA.pastilla, Icons.Outlined.Block, Tono.Neutro)
        Situacion.REQUIERE_ATENCION -> Triple(Situacion.REQUIERE_ATENCION.pastilla, Icons.Outlined.ErrorOutline, Tono.Error)
        Situacion.REEMBOLSADA -> Triple(Situacion.REEMBOLSADA.pastilla, Icons.Outlined.CurrencyExchange, Tono.Neutro)
        Situacion.EVENTO_CANCELADO -> Triple(Situacion.EVENTO_CANCELADO.pastilla, Icons.Outlined.EventBusy, Tono.Error)
        Situacion.REEMBOLSO_PARCIAL, Situacion.PAGADA -> when {
            o.qrListo && usados == o.accesos -> Triple("Usado", null, Tono.Neutro)
            // El QR guardado sigue entrando, pero ya no se actualiza: se avisa sin alarmar.
            o.enlaceVencido -> Triple("Enlace vencido", Icons.Outlined.LinkOff, Tono.Aviso)
            o.situacion(ahora) == Situacion.REEMBOLSO_PARCIAL -> Triple(Situacion.REEMBOLSO_PARCIAL.pastilla, Icons.Outlined.CurrencyExchange, Tono.Neutro)
            o.cambioDeFecha -> Triple("Nueva fecha", Icons.Outlined.EventRepeat, Tono.Aviso)
            o.qrListo -> Triple("QR dinámico listo", Icons.Outlined.QrCode2, Tono.Exito)
            else -> Triple("Sin descargar", Icons.Outlined.CloudOff, Tono.Neutro)
        }
    }
}

private val zonaEvento: ZoneId = ZoneId.of("America/Mexico_City")
private val formatoRecibo: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.forLanguageTag("es-MX"))

/** «15 ene 2027, 10:03» en la hora de Puebla (sin el punto de la abreviatura). */
internal fun fechaRecibo(i: Instant): String = i.atZone(zonaEvento).format(formatoRecibo).replace(".", "")

/** «hace un momento», «hace 12 min», «hace 3 h», «hace 2 días». */
internal fun haceTiempo(ms: Long, ahora: Long = System.currentTimeMillis()): String {
    val min = ((ahora - ms) / 60_000L).coerceAtLeast(0)
    return when {
        min < 1 -> "hace un momento"
        min < 60 -> "hace $min min"
        min < 24 * 60 -> "hace ${min / 60} h"
        min < 48 * 60 -> "hace 1 día"
        else -> "hace ${min / (24 * 60)} días"
    }
}
