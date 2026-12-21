package mx.experiencebt.mobile.ui.util

import mx.experiencebt.mobile.ui.theme.EbtTone
import java.text.NumberFormat
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val mx = Locale("es", "MX")
private val zone: ZoneId = ZoneId.of("America/Mexico_City")
private val dateFmt = DateTimeFormatter.ofPattern("EEE d MMM · HH:mm", mx)
private val dayFmt = DateTimeFormatter.ofPattern("d MMM yyyy", mx)
private val timeFmt = DateTimeFormatter.ofPattern("HH:mm", mx)

fun formatEventDate(iso: String?): String? {
    val i = parseInstant(iso) ?: return null
    return dateFmt.format(i.atZone(zone)).replaceFirstChar { it.uppercase() }
}

fun formatDay(iso: String?): String? = parseInstant(iso)?.let { dayFmt.format(it.atZone(zone)) }
fun formatTime(iso: String?): String? = parseInstant(iso)?.let { timeFmt.format(it.atZone(zone)) }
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

fun roleName(role: String?): String = when (role?.uppercase()) {
    "SUPER_ADMIN" -> "Operación de plataforma"; "ADMIN" -> "Administración"; "VENUE_MANAGER" -> "Gerencia"
    "PROMOTER" -> "Organizador"; "TAQUILLA" -> "Taquilla"; "SCANNER" -> "Control de acceso"
    "CUSTOMER" -> "Cliente"; "ARTIST" -> "Artista"
    null, "" -> "—"
    else -> role.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}
