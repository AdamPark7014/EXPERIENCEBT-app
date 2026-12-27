package mx.experiencebt.mobile.ui.platform

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone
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
        loadedScope = organizationId
        _state.update { it.copy(loading = it.data == null, refreshing = it.data != null, error = null) }
        viewModelScope.launch {
            val result = attempt { repo.payouts(organizationId) }
            _state.value = PlatformPayoutsUiState(
                loading = false,
                refreshing = false,
                data = result.getOrNull(),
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
    ) { padding ->
        when {
            data == null && state.loading -> EbtLoading("Cargando liquidaciones…", Modifier.padding(padding))
            data == null && failure != null -> Column(Modifier.padding(padding)) {
                if (orgs.isNotEmpty()) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                }
                PlatformFailure(failure, "las liquidaciones", { vm.refresh() })
                if (needsClient(failure)) {
                    Text(
                        "Las liquidaciones se calculan por cliente. Elige uno arriba.",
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
                    if (orgs.isNotEmpty()) {
                        item(ancho = true) {
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        }
                    }
                    item(ancho = true) {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Ventas por canal", "Órdenes completadas históricas")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            if (data.byChannel.isEmpty()) {
                                PlatformCardEmpty("Todavía no hay ventas completadas.")
                            } else {
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                    HeaderCell("Canal", 1.3f)
                                    HeaderCell("Órdenes", 1.25f)
                                    HeaderCell("Bruto", 1.65f)
                                    HeaderCell("Comisión", 1.3f)
                                }
                                EbtDivider()
                                data.byChannel.forEach { row ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        BodyCell(channelLabel(row.channel), 1.3f, EbtColors.Paper)
                                        BodyCell(formatInt(row.orders), 1.25f, EbtColors.Muted)
                                        BodyCell(formatMoneyCorto(row.gross, row.currency), 1.65f, EbtColors.Paper)
                                        BodyCell(formatMoneyCorto(row.commission, row.currency), 1.3f, EbtColors.Muted)
                                    }
                                }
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
                            EbtRow(
                                title = listOfNotNull(formatDayShort(payout.periodStart), formatDay(payout.periodEnd))
                                    .joinToString(" al ")
                                    .ifBlank { "Periodo sin fecha" },
                                subtitle = listOfNotNull(
                                    listOfNotNull(payout.cliente, payout.method).joinToString(" · ").ifEmpty { null },
                                    "Venta ${formatMoneyCorto(payout.gross)}, comisión ${formatMoneyCorto(payout.commission)}",
                                ).joinToString("\n"),
                                meta = listOfNotNull(formatDay(payout.processedAt)?.let { "Procesada el $it" }, payout.referenceId).joinToString(" · ").ifEmpty { null },
                                trailing = {
                                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(formatMoneyCorto(payout.net), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                                        EbtChip(statusLabel(payout.status), statusTone(payout.status))
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RowScope.HeaderCell(text: String, weight: Float) {
    Text(
        text,
        style = MaterialTheme.typography.labelSmall,
        color = EbtColors.Faint,
        modifier = Modifier.weight(weight),
    )
}

@Composable
private fun RowScope.BodyCell(text: String, weight: Float, color: Color) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = color, modifier = Modifier.weight(weight))
}
