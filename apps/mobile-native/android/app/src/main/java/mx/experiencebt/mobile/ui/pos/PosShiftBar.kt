package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.ui.components.EbtStatusDot
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import mx.experiencebt.mobile.ui.util.formatInt
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatMoneyCorto

/** Aviso de ventas por resolver o falta de red; se toca y abre la lista. Si todo va bien no ocupa lugar. */
@Composable
fun PosShiftBar(state: PosShiftUiState, shift: PosShiftViewModel) {
    var abierta by rememberSaveable { mutableStateOf(false) }
    if (abierta) HojaVentasGuardadas(state, shift) { abierta = false }
    val guardadas = if (state.pending == 1) "1 venta guardada" else "${state.pending} ventas guardadas"
    val (text, tone) = when {
        state.rechazadas == 1 -> "Una venta cobrada no quedó registrada · toca para resolverla" to EbtTone.Danger
        state.rechazadas > 1 -> "${state.rechazadas} ventas cobradas no quedaron registradas · toca para resolverlas" to EbtTone.Danger
        !state.online && state.pending > 0 -> "Sin conexión · $guardadas en este teléfono" to EbtTone.Warning
        !state.online -> "Sin conexión · las ventas se guardan y se envían al volver la red" to EbtTone.Warning
        state.pending > 0 -> "$guardadas · ${if (state.pending == 1) "se envía sola" else "se envían solas"}" to EbtTone.Warning
        state.registradas.isNotEmpty() -> "Lo guardado ya quedó registrado · toca para imprimir" to EbtTone.Success
        else -> return
    }
    EbtSyncBar(text = text, tone = tone, onClick = if (state.pending > 0 || state.registradas.isNotEmpty()) ({ abierta = true }) else null)
}

/** Lo vendido en el turno, a la derecha del encabezado. */
@Composable
fun PosVendido(state: PosShiftUiState) {
    val summary = state.summary ?: return
    val ventas = if (summary.transactions == 1) "1 venta" else "${formatInt(summary.transactions)} ventas"
    Row(Modifier.padding(end = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        EbtStatusDot(if (state.online) EbtTone.Success else EbtTone.Warning)
        Text(
            // Con letra grande va en dos renglones completos, no partido donde caiga.
            ventas + (if (LocalDensity.current.fontScale > 1.15f) "\n" else " · ") + formatMoneyCorto(summary.revenue),
            style = MaterialTheme.typography.labelMedium, color = EbtColors.Paper, textAlign = TextAlign.End, maxLines = 2,
            modifier = Modifier.widthIn(max = 150.dp),
        )
    }
}
