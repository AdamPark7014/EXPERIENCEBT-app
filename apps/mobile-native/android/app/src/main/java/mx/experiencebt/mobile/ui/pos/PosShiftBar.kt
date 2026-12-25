package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.ui.components.EbtStatusDot
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatTime

/**
 * Cinta de turno: siempre visible bajo el titulo, en las cuatro pestanas.
 *
 * Responde de un vistazo las tres preguntas del cajero: si lo que cobra esta
 * llegando al servidor, quien tiene la caja abierta y cuanto lleva vendido.
 */
@Composable
fun PosShiftBar(
    state: PosShiftUiState,
    onRetrySync: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tone = when {
        state.syncing -> EbtTone.Info
        !state.online -> EbtTone.Warning
        state.pending > 0 -> EbtTone.Warning
        state.syncError != null -> EbtTone.Danger
        else -> EbtTone.Success
    }
    val text = when {
        state.syncing -> "Sincronizando ventas guardadas…"
        !state.online && state.pending > 0 -> "Sin conexión · ${state.pending} ventas guardadas en el equipo"
        !state.online -> "Sin conexión · las ventas se guardan y se envían al volver la red"
        state.pending > 0 -> "${state.pending} ventas por sincronizar · toca para reintentar"
        state.syncError != null -> state.syncError
        else -> "En línea"
    }

    Column(modifier.fillMaxWidth()) {
        // Todo bien es lo normal: basta un punto verde. La franja sale cuando hay algo que atender.
        if (tone != EbtTone.Success) EbtSyncBar(
            text = text,
            tone = tone,
            onClick = if (state.pending > 0 && !state.syncing) onRetrySync else null,
        )
        Row(
            Modifier
                .fillMaxWidth()
                .background(EbtColors.Ink)
                .padding(horizontal = EbtDimens.Gutter, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (tone == EbtTone.Success) EbtStatusDot(tone)
            Text(
                shiftLine(state),
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.labelMedium,
                color = EbtColors.Muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                salesLine(state),
                style = MaterialTheme.typography.labelMedium,
                color = EbtColors.Paper,
                maxLines = 1,
            )
        }
    }
}

private fun shiftLine(state: PosShiftUiState): String {
    val cashier = state.cashierName.ifBlank { "Cajero" }
    val opened = formatTime(state.shift?.startedAt ?: state.summary?.startedAt)
    val terminal = state.terminal?.name.orEmpty()
    return listOfNotNull(
        cashier,
        opened?.let { "abrió $it" },
        terminal.takeIf { it.isNotBlank() },
    ).joinToString(" · ")
}

private fun salesLine(state: PosShiftUiState): String {
    val summary = state.summary ?: return "Turno abierto"
    return "${summary.transactions} ventas · ${formatMoney(summary.revenue)}"
}
