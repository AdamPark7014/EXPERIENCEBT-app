package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.setValue
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.util.formatDayShort

data class PlatformPayoutsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val data: PayoutsView? = null,
    val error: Throwable? = null,
)

class PlatformPayoutsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformPayoutsUiState())
    val state: StateFlow<PlatformPayoutsUiState> = _state
    private var loadedScope: String? = null
    private var started = false

    fun load(organizationId: String?, force: Boolean = false) {
        if (started && loadedScope == organizationId && !force) return
        started = true
        // De otro cliente no se deja nada a la vista mientras llega lo suyo.
        val previo = if (force) _state.value.data else Memoria.leer<PayoutsView>("liquidaciones:$organizationId")
        loadedScope = organizationId
        _state.value = PlatformPayoutsUiState(loading = previo == null, refreshing = force && previo != null, data = previo)
        viewModelScope.launch {
            val result = attempt { repo.payouts(organizationId) }
            result.getOrNull()?.let { Memoria.guardar("liquidaciones:$organizationId", it) }
            if (loadedScope != organizationId) return@launch
            _state.value = PlatformPayoutsUiState(
                loading = false,
                refreshing = false,
                data = result.getOrNull() ?: previo,
                error = result.exceptionOrNull(),
            )
        }
    }

    fun refresh() {
        load(loadedScope, force = true)
    }
}

/**
 * Liquidaciones a promotores y totales por canal. La app solo lee: marcar una
 * liquidacion como procesada o completada exige endpoints que el cliente movil
 * no expone, y un boton que no llega a ningun sitio no es una funcion.
 */
@Composable
fun PlatformPayoutsScreen(onBack: () -> Unit) {
    val vm: PlatformPayoutsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    LaunchedEffect(orgId) { vm.load(orgId) }

    val clientName = orgs.firstOrNull { it.id == orgId }?.name
    val data = state.data
    val failure = state.error

    EbtModuleScaffold(
        title = "Liquidaciones",
        showBack = true,
        onBack = onBack,
        actions = { PildoraCliente() },
    ) { padding ->
        when {
            data == null && state.loading -> EbtLoading("Cargando liquidaciones…", Modifier.padding(padding))
            data == null && failure != null -> Column(Modifier.padding(padding)) {
                PlatformFailure(failure, "las liquidaciones", { vm.refresh() })
                if (needsClient(failure)) {
                    Text(
                        "Las liquidaciones se calculan por cliente. Elige uno arriba a la derecha.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Faint,
                        modifier = Modifier.padding(horizontal = 32.dp),
                    )
                }
            }
            data == null -> EbtEmpty("Sin datos", "Todavía no hay liquidaciones para mostrar.", "Reintentar", { vm.refresh() }, Modifier.padding(padding))
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
                EbtTablero(
                    Modifier.padding(padding),
                    contentPadding = PaddingValues(bottom = 32.dp),
                    espacio = EbtDimens.Gap,
                ) {
                    if (data.payouts.isNotEmpty()) item { Saldo(data.payouts, Modifier.padding(horizontal = EbtDimens.Gutter)) }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            val total = data.byChannel.sumOf { it.gross ?: 0.0 }
                            EbtSectionHeader("Ventas por canal", if (total > 0) "${formatMoneyCorto(total)} en total" else null)
                            if (data.byChannel.isEmpty()) PlatformCardEmpty("Todavía no hay ventas completadas.")
                            data.byChannel.forEach { row ->
                                EbtBarra(
                                    nombre = channelLabel(row.channel),
                                    valor = formatMoneyCorto(row.gross, row.currency),
                                    ratio = if (total > 0) (row.gross ?: 0.0) / total else 0.0,
                                    detalle = "${formatInt(row.orders)} ${if (row.orders == 1) "orden" else "órdenes"} · comisión ${formatMoneyCorto(row.commission, row.currency)}",
                                )
                            }
                        }
                    }
                    item(ancho = true) {
                        EbtEyebrow(
                            if (data.payouts.size == 1) "1 liquidación" else "${data.payouts.size} liquidaciones",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    if (data.payouts.isEmpty()) {
                        item(ancho = true) {
                            EbtEmpty(
                                "Sin liquidaciones",
                                "Este cliente no tiene liquidaciones registradas.",
                            )
                        }
                    } else {
                        items(data.payouts, key = { it.id }) { payout ->
                            Liquidacion(payout)
                        }
                    }
                }
            }
        }
    }
}

/** Una transferencia que fallo se sigue debiendo; una cancelada, no. */
@Composable
private fun Saldo(payouts: List<PayoutRow>, modifier: Modifier) {
    val vigentes = payouts.filter { it.status?.uppercase() !in setOf("CANCELLED", "CANCELED") }
    val (pagadas, debidas) = vigentes.partition { it.pagada() }
    val pendiente = debidas.sumOf { it.net ?: 0.0 }
    EbtCifraPrincipal(
        label = "Por pagar",
        value = if (pendiente > 0) formatMoneyCorto(pendiente) else "Todo pagado",
        modifier = modifier,
        oscura = true,
        datos = listOf("Pagado" to formatMoneyCorto(pagadas.sumOf { it.net ?: 0.0 }), "Comisiones" to formatMoneyCorto(vigentes.sumOf { it.commission ?: 0.0 })),
    )
}

private fun PayoutRow.pagada() = status?.uppercase() in setOf("PAID", "COMPLETED")

@Composable
private fun Liquidacion(payout: PayoutRow) {
    Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter), verticalAlignment = Alignment.CenterVertically) {
        SelloCierre(if (payout.pagada()) CierreCompra.Pagada else CierreCompra.de(payout.status), lado = 36.dp)
        Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
            Text(
                listOfNotNull(formatDayShort(payout.periodStart), formatDay(payout.periodEnd)).joinToString(" al ").ifBlank { "Periodo sin fecha" },
                style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper,
            )
            listOfNotNull(
                listOfNotNull(payout.cliente, payout.method).joinToString(" · ").ifEmpty { null },
                "Venta ${formatMoneyCorto(payout.gross)}, comisión ${formatMoneyCorto(payout.commission)}",
                listOfNotNull(formatDay(payout.processedAt)?.let { "Procesada el $it" }, payout.referenceId).joinToString(" · ").ifEmpty { null },
            ).forEach { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted) }
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(formatMoneyCorto(payout.net), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            Text(statusLabel(payout.status), style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
    }
}
