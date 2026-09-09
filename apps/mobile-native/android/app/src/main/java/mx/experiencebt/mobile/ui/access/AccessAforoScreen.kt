package mx.experiencebt.mobile.ui.access

import android.app.Application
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.scan.AccessRepository
import mx.experiencebt.mobile.core.scan.AforoSnapshot
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtKpi
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.util.formatTime

private const val AFORO_REFRESH_MS = 30_000L

data class AforoUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val error: String? = null,
    val data: AforoSnapshot? = null,
    val updatedAtMs: Long? = null,
)

class AforoViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = AccessRepository()
    private val _state = MutableStateFlow(AforoUiState())
    val state: StateFlow<AforoUiState> = _state

    private var eventId: String = ""
    private var organizationId: String? = null
    private var bound = false

    fun bind(eventId: String, organizationId: String?) {
        if (bound && this.eventId == eventId) return
        bound = true
        this.eventId = eventId
        this.organizationId = organizationId
        load(silent = false)
    }

    fun load(silent: Boolean) {
        if (!bound) return
        if (_state.value.refreshing) return
        _state.update { it.copy(refreshing = true, loading = it.data == null && !silent) }
        viewModelScope.launch {
            try {
                val snapshot = repo.live(organizationId, eventId)
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        forbidden = false,
                        offline = false,
                        error = null,
                        data = snapshot,
                        updatedAtMs = System.currentTimeMillis(),
                    )
                }
            } catch (e: Exception) {
                _state.update { current ->
                    when {
                        e.isForbidden() -> current.copy(loading = false, refreshing = false, forbidden = true)
                        e.isOffline() -> current.copy(loading = false, refreshing = false, offline = true)
                        else -> current.copy(
                            loading = false,
                            refreshing = false,
                            error = e.toUserMessage("No se pudo leer el aforo."),
                        )
                    }
                }
            }
        }
    }
}

/**
 * Aforo en vivo del evento.
 *
 * Exige rol de reportes: un escaner puro no lo tiene y recibe 403. Eso no es un
 * fallo de la app, asi que la pantalla lo explica en vez de ensenar un error.
 */
@Composable
fun AccessAforoScreen(
    eventId: String,
    organizationId: String?,
    canReadReports: Boolean,
    modifier: Modifier = Modifier,
) {
    if (!canReadReports) {
        EbtScreen(modifier) {
            EbtForbidden("el aforo en vivo, que requiere permiso de reportes")
        }
        return
    }

    val vm: AforoViewModel = viewModel()
    val state by vm.state.collectAsState()
    val pending by OfflineQueue.pendingCount.collectAsState()

    LaunchedEffect(eventId, organizationId) { vm.bind(eventId, organizationId) }
    LaunchedEffect(eventId) {
        while (true) {
            delay(AFORO_REFRESH_MS)
            vm.load(silent = true)
        }
    }

    val data = state.data
    val error = state.error

    EbtScreen(modifier, isRefreshing = state.refreshing && data != null, onRefresh = { vm.load(silent = false) }) {
        when {
            state.forbidden -> EbtForbidden("el aforo en vivo, que requiere permiso de reportes")
            state.loading && data == null -> EbtLoading("Leyendo el aforo…")
            state.offline && data == null -> EbtOffline(pending = pending, onRetry = { vm.load(silent = false) })
            error != null && data == null -> EbtError(error, onRetry = { vm.load(silent = false) })
            data == null || data.isEmpty -> EbtEmpty(
                "Sin movimiento todavía",
                "En cuanto se registre la primera entrada verás aquí el aforo del recinto.",
                "Actualizar",
                { vm.load(silent = false) },
            )
            else -> AforoContent(data = data, state = state, onRetry = { vm.load(silent = false) })
        }
    }
}

@Composable
private fun AforoContent(data: AforoSnapshot, state: AforoUiState, onRetry: () -> Unit) {
    LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 24.dp)) {
        item {
            Column(Modifier.padding(EbtDimens.Gutter)) {
                Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    EbtKpi("Dentro ahora", formatInt(data.insideNow), Modifier.weight(1f), tone = EbtTone.Success)
                    EbtKpi(
                        "Rechazos hoy",
                        formatInt(data.deniesToday),
                        Modifier.weight(1f),
                        hint = data.denyRatePercent?.let { "${formatPercent(it / 100.0)} de las decisiones" },
                        tone = EbtTone.Danger,
                    )
                }
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    EbtKpi("Entradas hoy", formatInt(data.entriesToday), Modifier.weight(1f))
                    EbtKpi("Salidas hoy", formatInt(data.exitsToday), Modifier.weight(1f))
                }
                if (data.reentriesToday != null) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtKpi(
                        "Reingresos hoy",
                        formatInt(data.reentriesToday),
                        Modifier.fillMaxWidth(),
                        hint = "Boletos que salieron y volvieron a entrar",
                    )
                }
            }
        }

        if (state.offline || state.error != null) {
            item {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Text(
                        if (state.offline) "Sin conexión: estos números son los últimos que se leyeron." else "No se pudo actualizar.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "Última lectura ${state.updatedAtMs?.let { formatTime(it) } ?: "—"}",
                        style = MaterialTheme.typography.labelSmall,
                        color = EbtColors.Faint,
                    )
                }
                Spacer(Modifier.height(EbtDimens.Gap))
            }
        }

        if (data.zones.isNotEmpty()) {
            item { EbtEyebrow("Por zona", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            items(data.zones, key = { it.id ?: it.name }) { zone ->
                val inside = zone.inside
                val capacity = zone.capacity
                EbtRow(
                    title = zone.name,
                    subtitle = when {
                        inside != null && capacity != null -> "${formatInt(inside)} de ${formatInt(capacity)} de aforo"
                        inside != null -> "${formatInt(inside)} dentro"
                        else -> "Sin lecturas todavía"
                    },
                    meta = listOfNotNull(
                        zone.entries?.let { "Entradas ${formatInt(it)}" },
                        zone.exits?.let { "Salidas ${formatInt(it)}" },
                        zone.denies?.takeIf { it > 0 }?.let { "Rechazos ${formatInt(it)}" },
                    ).joinToString(" · ").takeIf { it.isNotBlank() },
                    trailing = {
                        if (inside != null && capacity != null && capacity > 0) {
                            val ratio = inside.toDouble() / capacity.toDouble()
                            EbtChip(
                                formatPercent(ratio),
                                when {
                                    ratio >= 1.0 -> EbtTone.Danger
                                    ratio >= 0.85 -> EbtTone.Warning
                                    else -> EbtTone.Success
                                },
                            )
                        }
                    },
                )
                EbtDivider()
            }
        }

        if (data.latencySamples != null && data.latencySamples > 0) {
            item {
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Text("Latencia de escaneo", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Promedio ${data.latencyAvgMs?.let { "${it.toInt()} ms" } ?: "—"} · " +
                            "p95 ${data.latencyP95Ms?.let { "${it.toInt()} ms" } ?: "—"} · " +
                            "${formatInt(data.latencySamples)} muestras hoy",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
            }
        }

        if (data.recent.isNotEmpty()) {
            item { EbtEyebrow("Últimos escaneos", Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp)) }
            items(data.recent, key = { it.id }) { scan ->
                EbtRow(
                    title = scan.ticketCode ?: "Boleto sin código",
                    subtitle = scan.reason ?: if (scan.direction == DIRECTION_EXIT) "Salida registrada" else "Entrada registrada",
                    meta = listOfNotNull(formatTime(scan.scannedAt), scan.zoneName).joinToString(" · ").takeIf { it.isNotBlank() },
                    trailing = {
                        EbtChip(
                            if (scan.success) directionLabel(scan.direction) else "Rechazado",
                            if (scan.success) EbtTone.Success else EbtTone.Danger,
                        )
                    },
                )
                EbtDivider()
            }
        }

        item {
            Row(
                Modifier.fillMaxWidth().padding(EbtDimens.Gutter),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "Actualizado ${state.updatedAtMs?.let { formatTime(it) } ?: "—"} · se refresca solo cada 30 s",
                    style = MaterialTheme.typography.labelSmall,
                    color = EbtColors.Faint,
                    modifier = Modifier.weight(1f),
                )
                EbtTextButton("Actualizar", onClick = onRetry)
            }
        }
    }
}
