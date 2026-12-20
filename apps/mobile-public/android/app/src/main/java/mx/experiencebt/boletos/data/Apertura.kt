package mx.experiencebt.boletos.data

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Un aviso local de la apertura de la venta (ronda 8 §4.7). [id] distingue la alarma. */
data class AvisoApertura(val id: Int, val cuando: Instant, val titulo: String, val texto: String)

/**
 * Horas de los avisos de apertura: T−24 h, T−10 min y T, en la hora de Puebla (`America/Mexico_City`) para el texto.
 * Sin dependencias de Android: se prueba en la JVM.
 */
object Apertura {
    val zona: ZoneId = ZoneId.of("America/Mexico_City")
    private val hora: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm", Locale.forLanguageTag("es-MX"))
    private val corta: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM, HH:mm", Locale.forLanguageTag("es-MX"))

    /** Avisos que aún no pasan, del más próximo al más lejano. */
    fun avisos(apertura: Instant, evento: String, ahora: Instant): List<AvisoApertura> = listOf(
        AvisoApertura(
            1, apertura.minus(Duration.ofHours(24)), "Mañana abre la venta",
            "La $evento sale a la venta mañana a las ${apertura.atZone(zona).format(hora)}.",
        ),
        AvisoApertura(2, apertura.minus(Duration.ofMinutes(10)), "La venta abre en 10 minutos", "Ten listo tu método de pago."),
        AvisoApertura(3, apertura, "¡Ya está a la venta!", "Compra tus boletos de la $evento."),
    ).filter { it.cuando.isAfter(ahora) }

    /** «15 ene, 10:00» para el botón «Te avisaremos». Quita el punto de la abreviatura del mes («ene.»). */
    fun textoCorto(apertura: Instant): String = apertura.atZone(zona).format(corta).replace(".", "")
}
