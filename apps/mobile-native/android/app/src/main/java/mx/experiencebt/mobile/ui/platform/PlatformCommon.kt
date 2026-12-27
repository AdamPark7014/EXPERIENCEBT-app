package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtKpi
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.widthIn

/*
 * Piezas que repiten las siete pantallas de la consola de plataforma. Nada de
 * esto declara color propio: todo sale de EbtColors / EbtTone.
 */

data class Kpi(val label: String, val value: String, val hint: String? = null, val tone: EbtTone = EbtTone.Neutral)

/** Rejilla de cifras: dos por renglon en telefono, hasta cuatro en tableta. */
@Composable
internal fun KpiGrid(items: List<Kpi>, modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        // Tantas por renglon como quepan sin apretar la cifra.
        val columnas = when {
            maxWidth < 560.dp -> 2
            items.size == 3 || items.size in 5..6 -> 3
            else -> minOf(4, items.size.coerceAtLeast(2))
        }
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
            items.chunked(columnas).forEach { renglon ->
                // Todas del mismo alto, y el ultimo renglon siempre llena el ancho.
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    renglon.forEach { k -> EbtKpi(k.label, k.value, Modifier.weight(1f).fillMaxHeight(), k.hint, k.tone) }
                }
            }
        }
    }
}

/** Estado de fallo a pantalla completa: 403, sin red, o el mensaje del servidor. */
@Composable
internal fun PlatformFailure(error: Throwable, what: String, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    when {
        error.isForbidden() -> EbtForbidden(what, modifier)
        error.isOffline() -> EbtOffline(onRetry = onRetry, modifier = modifier)
        else -> EbtError(error.toUserMessage(), onRetry, modifier)
    }
}

/**
 * El mismo fallo, pero dentro de una tarjeta: una tarjeta rota no puede tumbar
 * el resto del tablero, asi que se explica en su sitio y ofrece reintentar.
 */
@Composable
internal fun PlatformCardFailure(error: Throwable, what: String, onRetry: (() -> Unit)? = null) {
    val message = when {
        error.isForbidden() -> "Tu cuenta no puede ver $what."
        error.isOffline() -> "Sin conexión. No se pudo traer $what."
        else -> error.toUserMessage()
    }
    Text(message, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
    if (onRetry != null && !error.isForbidden()) {
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtSecondaryButton("Reintentar", onRetry)
    }
}

/** Aviso de tarjeta sin datos, sin salir del tablero. */
@Composable
internal fun PlatformCardEmpty(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, textAlign = TextAlign.Start)
}

/**
 * Selector de cliente. Todas las cifras de esta consola las calcula la API por
 * cliente; "Todos" solo funciona si el token ya trae organizacion, y cuando no,
 * la propia tarjeta lo dice y este selector es la salida.
 */
@Composable
internal fun PlatformScopeBar(
    orgs: List<ScopeOrg>,
    selected: String?,
    onSelect: (String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier.fillMaxWidth()) {
        EbtEyebrow("Cliente", Modifier.padding(horizontal = EbtDimens.Gutter))
        Spacer(Modifier.height(6.dp))
        Row(
            Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = EbtDimens.Gutter),
            horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ScopeChip("Todos", selected == null) { onSelect(null) }
            orgs.forEach { org ->
                ScopeChip(org.name, selected == org.id) { onSelect(org.id) }
            }
        }
    }
}

@Composable
private fun ScopeChip(text: String, selected: Boolean, onClick: () -> Unit) {
    EbtFilterChip(text, selected, onClick)
}

/** Fila etiqueta / valor de las pantallas de detalle. */
@Composable
internal fun PlatformField(label: String, value: String?, modifier: Modifier = Modifier) {
    // Un dato que no existe se omite: una lista de guiones no dice nada.
    if (value.isNullOrBlank() || value == "—") return
    Row(modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.Top) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint, modifier = Modifier.widthIn(max = 150.dp))
        Spacer(Modifier.width(EbtDimens.GapSmall))
        Text(
            value,
            style = MaterialTheme.typography.bodyMedium,
            color = EbtColors.Paper,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1f),
        )
    }
}

/**
 * `runCatching` en una corrutina se traga la cancelacion y deja viva una carga
 * que ya no interesa. Esto atrapa el fallo real y deja pasar la cancelacion.
 */
internal suspend fun <T> attempt(block: suspend () -> T): Result<T> = try {
    Result.success(block())
} catch (e: kotlinx.coroutines.CancellationException) {
    throw e
} catch (e: Exception) {
    Result.failure(e)
}

/**
 * Tras `parseExecutiveMetrics`, los KPIs llegan planos desde `kpis.*.value`.
 * Si aun asi no hay numeros, la pantalla lo dice en vez de pintar guiones.
 */
internal fun ExecutiveMetrics.hasNumbers(): Boolean =
    revenue != null || netRevenue != null || refunds != null || avgTicket != null ||
        occupancyRate != null || ordersCount != null || ticketsSold != null || capacity != null

internal fun severityTone(severity: String?): EbtTone = when (severity?.lowercase()) {
    "critical" -> EbtTone.Danger
    "warning" -> EbtTone.Warning
    "info" -> EbtTone.Info
    else -> EbtTone.Neutral
}

internal fun severityLabel(severity: String?): String = when (severity?.lowercase()) {
    "critical" -> "Crítica"
    "warning" -> "Atención"
    "info" -> "Informativa"
    else -> "—"
}

internal fun riskTone(risk: String?): EbtTone = when (risk?.lowercase()) {
    "critical" -> EbtTone.Danger
    "at_risk" -> EbtTone.Warning
    "watch" -> EbtTone.Info
    "on_track" -> EbtTone.Success
    else -> EbtTone.Neutral
}

internal fun riskLabel(risk: String?): String = when (risk?.lowercase()) {
    "critical" -> "Crítico"
    "at_risk" -> "En riesgo"
    "watch" -> "Vigilar"
    "on_track" -> "En ritmo"
    else -> "—"
}

/** Canal de venta tal y como lo guarda la API, en palabras. */
internal fun channelLabel(channel: String?): String {
    val raw = channel?.trim().orEmpty()
    if (raw.isEmpty()) return "—"
    return when (raw.uppercase()) {
        "WEB", "ONLINE" -> "Web"
        "TAQUILLA", "BOXOFFICE", "POS" -> "Taquilla"
        "PHONE" -> "Teléfono"
        "ADMIN" -> "Administración"
        "PARTNER" -> "Socio"
        "COMP", "CORTESIA" -> "Cortesía"
        else -> raw.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
    }
}
