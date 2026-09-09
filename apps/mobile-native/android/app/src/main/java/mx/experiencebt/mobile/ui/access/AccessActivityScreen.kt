package mx.experiencebt.mobile.ui.access

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.scan.ScanQueueSync
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtKpi
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatTime

/**
 * El turno, contado. Lo que el operador ensena cuando alguien pregunta "¿ya
 * pasó?" y lo que el supervisor revisa al cerrar la puerta.
 *
 * Solo la sesion en curso: el historial largo vive en los reportes del panel,
 * no en el telefono.
 */
@Composable
fun AccessActivityScreen(vm: AccessViewModel, modifier: Modifier = Modifier) {
    val state by vm.state.collectAsState()
    val pending by OfflineQueue.pendingCount.collectAsState()
    val replaying by ScanQueueSync.isReplaying.collectAsState()
    val discarded by ScanQueueSync.discarded.collectAsState()

    EbtScreen(modifier) {
        LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 24.dp)) {
            item {
                Column(Modifier.padding(EbtDimens.Gutter)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                        EbtKpi("Admitidos", state.counters.admitted.toString(), Modifier.weight(1f), tone = EbtTone.Success)
                        EbtKpi("Denegados", state.counters.denied.toString(), Modifier.weight(1f), tone = EbtTone.Danger)
                    }
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                        EbtKpi(
                            "Duplicados",
                            state.counters.duplicates.toString(),
                            Modifier.weight(1f),
                            hint = "Lecturas repetidas del mismo código",
                        )
                        EbtKpi(
                            "En cola",
                            state.counters.queued.toString(),
                            Modifier.weight(1f),
                            hint = if (pending > 0) "$pending sin enviar" else "Todo enviado",
                            tone = if (pending > 0) EbtTone.Warning else EbtTone.Neutral,
                        )
                    }
                }
            }

            if (pending > 0) {
                item {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        Text(
                            if (replaying) "Enviando lo guardado…" else "Hay $pending escaneos sin enviar",
                            style = MaterialTheme.typography.titleMedium,
                            color = EbtColors.Paper,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Se reenvían solos con la misma clave en cuanto vuelva la red. El servidor no admite dos veces el mismo boleto.",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Muted,
                        )
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtSecondaryButton(
                            "Reenviar ahora",
                            onClick = { ScanQueueSync.requestSync() },
                            enabled = !replaying,
                        )
                    }
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
            }

            if (discarded.isNotEmpty()) {
                item { EbtEyebrow("Descartados al sincronizar", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
                items(discarded, key = { it.opId }) { row ->
                    EbtRow(
                        title = row.label,
                        subtitle = row.reason,
                        meta = formatTime(row.atEpochMs),
                        trailing = { EbtChip("Rechazado", EbtTone.Danger) },
                    )
                    EbtDivider()
                }
            }

            item { EbtEyebrow("Lecturas del turno", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }

            if (state.history.isEmpty()) {
                item {
                    EbtEmpty(
                        "Sin lecturas todavía",
                        "Aquí queda cada boleto que escanees en este turno, con su hora y su veredicto.",
                    )
                }
            } else {
                items(state.history, key = { it.id }) { entry ->
                    EbtRow(
                        title = entry.label,
                        subtitle = entry.message,
                        meta = "${formatTime(entry.atEpochMs)} · ${directionLabel(entry.direction)}",
                        trailing = { EbtChip(entry.verdict.chip(), entry.verdict.tone()) },
                    )
                    EbtDivider()
                }
            }

            if (state.history.isNotEmpty()) {
                item {
                    Text(
                        "Se guardan las últimas 200 lecturas de esta sesión. El historial completo está en los reportes del evento.",
                        style = MaterialTheme.typography.labelSmall,
                        color = EbtColors.Faint,
                        modifier = Modifier.padding(EbtDimens.Gutter),
                    )
                }
            }
        }
    }
}
