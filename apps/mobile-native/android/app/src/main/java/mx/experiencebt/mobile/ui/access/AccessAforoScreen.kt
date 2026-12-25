package mx.experiencebt.mobile.ui.access

import mx.experiencebt.mobile.ui.theme.fg
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.tonoDeAforo
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import android.app.Application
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
import mx.experiencebt.mobile.ui.components.EbtRowDivider
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.scan.AccessRepository
import mx.experiencebt.mobile.core.scan.AforoSnapshot
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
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
            EbtForbidden("el aforo en vivo")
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
            state.forbidden -> EbtForbidden("el aforo en vivo")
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
            val lugares = data.zones.sumOf { it.capacity ?: 0 }
            EbtCifraPrincipal(
                label = "Dentro ahora",
                value = formatInt(data.insideNow),
                modifier = Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = EbtDimens.Gap),
                detalle = if (lugares > 0) "de ${formatInt(lugares)} lugares" else null,
                datos = listOfNotNull(
                    "Entradas" to formatInt(data.entriesToday),
                    "Salidas" to formatInt(data.exitsToday),
                    data.reentriesToday?.let { "Reingresos" to formatInt(it) },
                ),
            )
            Spacer(Modifier.height(EbtDimens.Gap))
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
            item {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    EbtSectionHeader("Por zona", "Qué tan llena va cada una")
                    data.zones.forEach { zone ->
                        val inside = zone.inside
                        val capacity = zone.capacity?.takeIf { it > 0 }
                        val ratio = if (inside != null && capacity != null) inside.toDouble() / capacity else null
                        EbtBarra(
                            nombre = zone.name,
                            valor = ratio?.let { formatPercent(it) } ?: inside?.let { formatInt(it) } ?: "Sin lecturas",
                            ratio = ratio ?: 0.0,
                            detalle = listOfNotNull(
                                if (inside != null && capacity != null) "${formatInt(inside)} de ${formatInt(capacity)} lugares" else null,
                                zone.denies?.takeIf { it > 0 }?.let { "$it rechazos" },
                            ).joinToString(" · "),
                            color = tonoDeAforo(ratio ?: 0.0).fg(),
                        )
                    }
                }
                Spacer(Modifier.height(EbtDimens.Gap))
            }
        }

        data.deniesToday?.let { rechazos ->
            item {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Rechazos de hoy", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                            data.denyRatePercent?.let {
                                Text("${formatPercent(it / 100.0)} de los escaneos", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                            }
                        }
                        Text(formatInt(rechazos), style = MaterialTheme.typography.headlineSmall, color = if (rechazos > 0) EbtColors.Danger else EbtColors.Paper)
                    }
                }
            }
        }

        if (data.recent.isNotEmpty()) {
            item { EbtSectionHeader("Últimos escaneos", modifier = Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = 20.dp, bottom = 4.dp)) }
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
                EbtRowDivider()
            }
        }

        item {
            Row(
                Modifier.fillMaxWidth().padding(EbtDimens.Gutter),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "Actualizado ${state.updatedAtMs?.let { formatTime(it) } ?: "—"}",
                    style = MaterialTheme.typography.labelSmall,
                    color = EbtColors.Faint,
                    modifier = Modifier.weight(1f),
                )
                EbtTextButton("Actualizar", onClick = onRetry)
            }
        }
    }
}
