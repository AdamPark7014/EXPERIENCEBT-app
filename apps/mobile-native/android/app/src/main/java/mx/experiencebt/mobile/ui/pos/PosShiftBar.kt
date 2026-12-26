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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatMoneyCorto

/** Aviso de ventas por enviar o falta de red. Si todo va bien no ocupa lugar. */
@Composable
fun PosShiftBar(state: PosShiftUiState, onRetrySync: () -> Unit) {
    val (text, tone) = when {
        state.syncing && state.pending > 0 -> "Enviando ventas guardadas…" to EbtTone.Info
        !state.online && state.pending > 0 -> "Sin conexión · ${state.pending} ventas guardadas en el equipo" to EbtTone.Warning
        !state.online -> "Sin conexión · las ventas se guardan y se envían al volver la red" to EbtTone.Warning
        state.pending > 0 -> "${state.pending} ventas por enviar · toca para reintentar" to EbtTone.Warning
        state.syncError != null -> state.syncError to EbtTone.Danger
        else -> return
    }
    EbtSyncBar(text = text, tone = tone, onClick = if (state.pending > 0 && !state.syncing) onRetrySync else null)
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
