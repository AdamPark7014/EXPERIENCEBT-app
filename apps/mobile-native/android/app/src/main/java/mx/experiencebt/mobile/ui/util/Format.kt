package mx.experiencebt.mobile.ui.util

import androidx.compose.ui.graphics.vector.ImageVector
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtIconos
import mx.experiencebt.mobile.ui.theme.EbtTone
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private val mx = Locale("es", "MX")
private val zone: ZoneId = ZoneId.of("America/Mexico_City")
private val dateFmt = DateTimeFormatter.ofPattern("EEE d MMM · HH:mm", mx)
private val dayFmt = DateTimeFormatter.ofPattern("d MMM yyyy", mx)
private val dayShortFmt = DateTimeFormatter.ofPattern("d MMM", mx)
private val timeFmt = DateTimeFormatter.ofPattern("HH:mm", mx)

private val largaFmt = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM, HH:mm", mx)
private val diaLargoFmt = DateTimeFormatter.ofPattern("EEEE d MMM", mx)
private val mesFmt = DateTimeFormatter.ofPattern("LLLL", mx)

/** La zona del evento (`timezone`); vacia o desconocida, centro de Mexico. */
private fun zonaDe(id: String?): ZoneId = if (id.isNullOrBlank() || id == zone.id) zone else runCatching { ZoneId.of(id) }.getOrDefault(zone)

fun diaEnMexico(i: Instant): LocalDate = i.atZone(zone).toLocalDate()
fun inicioDelDia(dia: LocalDate): Instant = dia.atStartOfDay(zone).toInstant()
fun formatDiaCorto(dia: LocalDate): String = dayShortFmt.format(dia)

/** Dias de calendario que faltan: mañana es 1 aunque falten dos horas. */
fun diasHasta(fecha: Instant, ahora: Instant = Instant.now(), zona: String? = null): Int =
    zonaDe(zona).let { ChronoUnit.DAYS.between(ahora.atZone(it).toLocalDate(), fecha.atZone(it).toLocalDate()).toInt() }

/** «Viernes 1 de enero, 20:00» */
fun formatFechaLarga(fecha: Instant, zona: String? = null): String = largaFmt.format(fecha.atZone(zonaDe(zona))).replaceFirstChar { it.uppercase() }

/** «Hoy», «Ayer» o «Viernes 18 dic» */
fun diaRelativo(fecha: Instant, ahora: Instant = Instant.now()): String = when (diasHasta(fecha, ahora)) {
    0 -> "Hoy"
    -1 -> "Ayer"
    else -> diaLargoFmt.format(fecha.atZone(zone)).replaceFirstChar { it.uppercase() }
}

/** «diciembre» */
fun formatMes(fecha: Instant = Instant.now()): String = mesFmt.format(fecha.atZone(zone))

fun formatEventDate(iso: String?, zona: String? = null): String? {
    val i = parseInstant(iso) ?: return null
    return dateFmt.format(i.atZone(zonaDe(zona))).replaceFirstChar { it.uppercase() }
}

fun formatDay(iso: String?): String? = parseInstant(iso)?.let { dayFmt.format(it.atZone(zone)) }
fun formatDayShort(iso: String?, zona: String? = null): String? = parseInstant(iso)?.let { dayShortFmt.format(it.atZone(zonaDe(zona))) }
fun formatTime(iso: String?, zona: String? = null): String? = parseInstant(iso)?.let { timeFmt.format(it.atZone(zonaDe(zona))) }
fun formatTime(epochMs: Long): String = timeFmt.format(Instant.ofEpochMilli(epochMs).atZone(zone))

fun parseInstant(iso: String?): Instant? {
    if (iso.isNullOrBlank()) return null
    return runCatching { Instant.parse(iso) }.getOrNull()
        ?: runCatching { java.time.OffsetDateTime.parse(iso).toInstant() }.getOrNull()
        ?: runCatching { java.time.LocalDateTime.parse(iso).atZone(zone).toInstant() }.getOrNull()
}

fun formatMoney(amount: Double?, currency: String? = "MXN"): String {
    if (amount == null) return "—"
    val nf = NumberFormat.getCurrencyInstance(mx)
    runCatching { nf.currency = java.util.Currency.getInstance(currency ?: "MXN") }
    return nf.format(amount)
}

fun formatInt(n: Int?): String = n?.let { NumberFormat.getIntegerInstance(mx).format(it) } ?: "—"

fun formatPercent(ratio: Double?): String = ratio?.let { String.format(mx, "%.0f %%", it * 100) } ?: "—"

fun statusTone(status: String?): EbtTone = when (status?.uppercase()) {
    "PUBLISHED", "ON_SALE", "LIVE", "ACTIVE", "SOLD", "COMPLETED", "PAID" -> EbtTone.Success
    "DRAFT", "SCHEDULED", "PENDING", "HOLD" -> EbtTone.Info
    "PAUSED", "SOLD_OUT", "PARTIAL" -> EbtTone.Warning
    "CANCELLED", "CANCELED", "REFUNDED", "FAILED", "VOID" -> EbtTone.Danger
    else -> EbtTone.Neutral
}

fun statusLabel(status: String?): String = when (status?.uppercase()) {
    "PUBLISHED" -> "Publicado"; "ON_SALE" -> "En venta"; "DRAFT" -> "Borrador"; "SCHEDULED" -> "Programado"
    "SOLD_OUT" -> "Agotado"; "CANCELLED", "CANCELED" -> "Cancelado"; "COMPLETED" -> "Completada"; "PAUSED" -> "Pausado"
    "PAID" -> "Pagada"; "PENDING" -> "Pendiente"; "REFUNDED" -> "Reembolsada"; "FAILED" -> "Fallida"; "VOID" -> "Anulada"
    "PARTIALLY_REFUNDED" -> "Reembolso parcial"; "PROCESSING" -> "En proceso"; "DISPUTED", "DISPUTE" -> "En disputa"
    "AVAILABLE" -> "Disponible"; "HELD" -> "Apartado"; "SOLD" -> "Vendido"; "USED" -> "Usado"; "TRANSFERRED" -> "Transferido"
    "RESOLD" -> "Revendido"; "EXPIRED" -> "Vencido"; "ACTIVE" -> "Activo"; "RELEASED" -> "Liberado"; "CONVERTED" -> "Convertido"
    null, "" -> "—"
    else -> status.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

/** Estado de un EVENTO: comparte códigos con las órdenes, pero no las palabras. */
fun eventStatusLabel(status: String?): String = when (status?.uppercase()) {
    "LIVE" -> "A la venta"; "COMPLETED" -> "Terminado"; "RESCHEDULED" -> "Reprogramado"
    else -> statusLabel(status)
}

/** Lo que se dice de un evento en las listas: publicado no es lo mismo que a la venta. */
fun eventStatusLabel(event: EventCard, status: String? = event.status): String {
    val sale = event.sale
    if (status?.uppercase() != "LIVE" || sale == null) return eventStatusLabel(status)
    return when (sale.state.uppercase()) {
        "ANNOUNCED" -> formatDayShort(event.salesStartAt, event.timezone)?.let { "Venta el $it" } ?: "Anunciado"
        "PRESALE" -> "Preventa"; "CLOSED" -> "Venta cerrada"; "PAST" -> "Terminado"; "PAUSED" -> "Venta en pausa"
        else -> if (sale.canPurchase) "A la venta" else "Sin venta en línea"
    }
}

/** Verde solo cuando de verdad se puede comprar. */
fun eventTone(event: EventCard, status: String? = event.status): EbtTone =
    if (status?.uppercase() == "LIVE" && event.sale?.canPurchase == false) EbtTone.Neutral else statusTone(status)

/** Folio como se dice en voz alta: los largos se quedan en sus primeros ocho caracteres, igual que en el panel. */
fun folio(publicId: String): String = if (publicId.length > 14) publicId.take(8).uppercase() else publicId

fun roleName(role: String?): String = when (role?.uppercase()) {
    "SUPER_ADMIN" -> "Administración de ExperienceBT"; "ADMIN" -> "Administrador del cliente"
    "VENUE_MANAGER" -> "Encargado del recinto"
    "PROMOTER" -> "Organizador"; "TAQUILLA" -> "Taquilla"; "SCANNER" -> "Acceso"
    "CUSTOMER" -> "Comprador"; "ARTIST" -> "Artista"
    null, "" -> "—"
    else -> role.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

fun paymentMethodLabel(method: String?): String = when (method?.uppercase()) {
    "CARD" -> "Tarjeta"; "CASH" -> "Efectivo"; "BANK_TRANSFER" -> "Transferencia"; "SPEI" -> "SPEI"; "OXXO" -> "OXXO"
    "PAYPAL" -> "PayPal"; "APPLE_PAY" -> "Apple Pay"; "GOOGLE_PAY" -> "Google Pay"; "CLIP" -> "Clip"; "LOCAL_PAYMENT" -> "Pago local"
    "CRYPTO" -> "Criptomoneda"; null, "" -> "—"
    else -> method
}

/** «MX» → «México». */
fun paisLabel(codigo: String?): String? =
    codigo?.takeIf { it.length == 2 }?.let { Locale("", it).getDisplayCountry(mx) } ?: codigo

fun timeZoneLabel(id: String?): String = when (id) {
    null, "" -> "Sin definir"
    "America/Mexico_City" -> "Centro de México"; "America/Cancun" -> "Quintana Roo"; "America/Tijuana" -> "Baja California"
    "America/Hermosillo" -> "Sonora"; "America/Mazatlan" -> "Pacífico"
    else -> id.substringAfterLast('/').replace('_', ' ')
}

private val auditNouns = mapOf(
    "order" to "Orden", "event" to "Evento", "user" to "Usuario", "role" to "Rol", "ticket" to "Boleto",
    "payment" to "Pago", "pos" to "Taquilla", "session" to "Turno", "terminal" to "Terminal", "domains" to "Dominio",
    "domain" to "Dominio", "access" to "Acceso", "zone" to "Zona", "layout" to "Plano", "venue" to "Recinto",
    "inventory" to "Inventario", "hold" to "Apartado", "pricing" to "Precios", "fraud" to "Fraude", "flag" to "Señal",
    "platform" to "Plataforma", "client" to "Cliente", "organization" to "Cliente", "organizer" to "Organizador", "refund" to "Reembolso",
    "payout" to "Liquidación", "gateway" to "Pasarela", "offer" to "Tipo de boleto", "venuelayout" to "Plano", "eventlayout" to "Plano",
    "accesszone" to "Zona", "possession" to "Turno", "posterminal" to "Terminal",
)

private val auditVerbs = mapOf(
    "create" to "alta", "created" to "alta", "update" to "cambio", "updated" to "cambio", "delete" to "baja",
    "remove" to "baja", "removed" to "baja", "deleted" to "baja", "publish" to "publicación", "published" to "publicación",
    "login" to "entrada", "logout" to "salida", "refund" to "reembolso", "cancel" to "cancelación", "cancelled" to "cancelación",
    "completed" to "completado", "failed" to "falló", "reversed" to "reversa", "start" to "inicio", "end" to "cierre",
    "init" to "alta", "save" to "guardado", "saved" to "guardado", "released" to "liberado", "checkout" to "venta",
    "void" to "anulación", "exchange" to "cambio de boleto", "approved" to "aprobado", "rejected" to "rechazado", "register" to "alta",
    "resolved" to "resuelto", "sync" to "sincronización", "set" to "asignado", "requested" to "solicitado", "applied" to "aplicado",
    "generated" to "generado", "handoff" to "relevo", "fulfill" to "entrega",
)

/** «order.refund» → «Orden: reembolso». Lo que no conoce se enseña tal cual, sin esconderlo. */
fun auditActionLabel(action: String): String {
    val partes = action.lowercase().split('.', '_', ' ').filter { it.isNotBlank() }
    if (partes.isEmpty()) return "Acción"
    val verbo = auditVerbs[partes.last()]
    val sujetos = if (verbo != null && partes.size > 1) partes.dropLast(1) else partes
    val que = sujetos.map { auditNouns[it] ?: it }.let { n -> n.first().replaceFirstChar { c -> c.uppercase() } + n.drop(1).joinToString("") { s -> " · " + s.lowercase() } }
    return if (verbo != null && partes.size > 1) "$que: $verbo" else que
}

fun auditEntityLabel(type: String?): String? = type?.takeIf { it.isNotBlank() }?.let { auditNouns[it.lowercase().replace("_", "")] ?: it }

/** Icono de la entidad auditada, el mismo de su modulo. */
fun auditIcon(type: String?): ImageVector = when (type?.lowercase()?.replace("_", "")) {
    "order", "payment", "refund" -> EbtIconos.Ordenes
    "event", "offer" -> EbtIconos.Eventos
    "user" -> EbtIconos.Equipo
    "role" -> EbtIconos.Auditoria
    "ticket", "hold", "inventory" -> EbtIconos.Boletos
    "payout", "gateway" -> EbtIconos.Pago
    "pos", "session", "possession", "terminal", "posterminal" -> EbtIconos.Taquilla
    "access" -> EbtIconos.Escanear
    "zone", "accesszone", "venue", "layout", "venuelayout", "eventlayout" -> EbtIconos.Lugar
    "client", "organization", "organizer", "platform" -> EbtIconos.Clientes
    "domain", "domains" -> EbtIconos.Pagina
    else -> EbtIconos.Historial
}

/** 300 → «5 horas»; 95 → «1 h 35 min». */
fun duracion(minutos: Int): String {
    val h = minutos / 60
    val m = minutos % 60
    return when {
        h == 0 -> "$m minutos"
        m == 0 -> if (h == 1) "1 hora" else "$h horas"
        else -> "$h h $m min"
    }
}

/** Para ejes y espacios chicos: 41000 → «41 mil», 1630200 → «1.6 M». */
fun formatCorto(n: Double): String = when {
    n >= 999_500 -> String.format(mx, "%.1f M", n / 1_000_000)
    n >= 10_000 -> String.format(mx, "%.0f mil", n / 1_000)
    else -> NumberFormat.getIntegerInstance(mx).format(n)
}

/** Cifra grande sin centavos cuando son ceros: «$858,050». */
fun formatMoneyCorto(amount: Double?, currency: String? = "MXN"): String =
    formatMoney(amount, currency).removeSuffix(".00")
