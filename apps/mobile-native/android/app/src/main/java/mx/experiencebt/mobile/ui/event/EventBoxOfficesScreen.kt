package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.theme.EbtColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Column
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import androidx.compose.foundation.layout.widthIn
import android.app.Application
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Taquillas: turnos cerrados y sus cortes.
 *
 * `GET /taquilla/z-reports` archiva los cortes por organizacion, no por evento
 * (el corte de un cajero cubre todo lo que vendio en su turno, de cualquier
 * evento). La pantalla lo dice en vez de fingir un filtro que la API no tiene.
 */

private const val ZPageSize = 20

data class BoxOfficesUiState(
    val load: LoadState = LoadState(),
    val rows: List<Map<String, Any?>> = emptyList(),
    val endReached: Boolean = false,
    val loadingMore: Boolean = false,
    val moreError: String? = null,
)

class EventBoxOfficesViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(BoxOfficesUiState())
    val state: StateFlow<BoxOfficesUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(organizationId: String) {
        if (bound == organizationId) return
        bound = organizationId
        load(organizationId, initial = true)
    }

    fun refresh(organizationId: String) = load(organizationId, initial = false)

    private fun load(organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial), moreError = null) }
        viewModelScope.launch {
            try {
                val rows = repo.zReports(organizationId, ZPageSize, 0)
                _state.update {
                    it.copy(
                        load = LoadState.Idle,
                        rows = rows,
                        endReached = rows.size < ZPageSize,
                        loadingMore = false,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState(), loadingMore = false) }
            }
        }
    }

    fun loadMore(organizationId: String) {
        val s = _state.value
        if (s.loadingMore || s.endReached) return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        viewModelScope.launch {
            try {
                val next = repo.zReports(organizationId, ZPageSize, _state.value.rows.size)
                _state.update {
                    it.copy(
                        rows = it.rows + next,
                        endReached = next.size < ZPageSize,
                        loadingMore = false,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(loadingMore = false, moreError = e.toUserMessage()) }
            }
        }
    }
}

@Composable
fun EventBoxOfficesScreen(
    event: EventCard,
    padding: PaddingValues,
    canSell: Boolean,
    onOpenPos: () -> Unit,
    onOpenSession: (String) -> Unit,
) {
    val vm: EventBoxOfficesViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    LaunchedEffect(orgId) { vm.bind(orgId) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.rows.isNotEmpty(),
        what = "los cortes de taquilla",
        onRetry = { vm.refresh(orgId) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(orgId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.GapSmall,
            ) {
                item(key = "vender", ancho = true) {
                    if (canSell) {
                        EbtPrimaryButton(
                            "Vender aquí",
                            onOpenPos,
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall)
                                .widthIn(max = 420.dp).fillMaxWidth(),
                        )
                    } else {
                        ConsoleNote(
                            "Tu cuenta no puede vender en taquilla. Pídele acceso a quien administra el evento.",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                }

                if (ui.rows.isNotEmpty()) {
                    item(key = "resumen", ancho = true) {
                        val cortes = ui.rows.map { JsonMaps.map(it, "report") }
                        val cuadrados = cortes.count { JsonMaps.num(it, "variance") == 0.0 }
                        val diferencia = cortes.sumOf { JsonMaps.num(it, "variance") ?: 0.0 }
                        EbtCifraPrincipal(
                            label = if (cortes.size == 1) "Vendido en el último turno" else "Vendido en los últimos ${formatInt(cortes.size)} turnos",
                            value = formatMoneyCorto(cortes.sumOf { JsonMaps.num(it, "totalRevenue") ?: 0.0 }),
                            oscura = true,
                            datos = listOf(
                                "Cuadrados" to "${formatInt(cuadrados)} de ${formatInt(cortes.size)}",
                                (if (diferencia < 0) "Falta en caja" else if (diferencia > 0) "Sobra en caja" else "Diferencia") to formatMoneyCorto(kotlin.math.abs(diferencia)),
                            ),
                            modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                }

                item(key = "aviso", ancho = true) {
                    ConsoleNote(
                        "Los cortes son de ${event.organization.name}: un turno de caja cubre todo lo que el cajero vendió, no solo este evento.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                item(key = "header", ancho = true) {
                    EbtSectionHeader(
                        "Turnos cerrados",
                        null,
                        Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
                    )
                }

                if (ui.rows.isEmpty()) {
                    item(key = "vacio", ancho = true) {
                        EbtEmpty(
                            "Sin cortes archivados",
                            "Todavía no se ha cerrado ningún turno de caja en esta organización.",
                            "Reintentar",
                            onAction = { vm.refresh(orgId) },
                        )
                    }
                } else {
                    items(ui.rows, ancho = true) { row ->
                        val report = JsonMaps.map(row, "report")
                        val sessionId = JsonMaps.str(row, "sessionId")
                        val variance = JsonMaps.num(report, "variance")
                        EbtRow(
                            avatar = JsonMaps.str(row, "cashierName").ifBlank { JsonMaps.str(row, "terminalName") },
                            title = JsonMaps.str(row, "terminalName").ifBlank { "Terminal sin nombre" },
                            subtitle = JsonMaps.str(row, "cashierName"),
                            meta = formatEventDate(JsonMaps.str(row, "endedAt")) ?: "Sin fecha de cierre",
                            trailing = {
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(formatMoneyCorto(JsonMaps.num(report, "totalRevenue")), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                                    Spacer(Modifier.height(4.dp))
                                    when {
                                        variance == null -> Unit
                                        variance < 0 -> EbtChip("Faltan ${formatMoneyCorto(-variance)}", EbtTone.Danger)
                                        variance > 0 -> EbtChip("Sobran ${formatMoneyCorto(variance)}", EbtTone.Info)
                                        else -> EbtChip("Cuadrado", EbtTone.Success)
                                    }
                                }
                            },
                            onClick = if (sessionId.isNotBlank()) ({ onOpenSession(sessionId) }) else null,
                        )
                    }
                }

                if (ui.moreError != null) {
                    item(key = "more-error", ancho = true) {
                        ConsoleNote(
                            ui.moreError.orEmpty(),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            EbtTone.Danger,
                        )
                    }
                }

                if (!ui.endReached && ui.rows.isNotEmpty()) {
                    item(key = "mas", ancho = true) {
                        EbtSecondaryButton(
                            if (ui.loadingMore) "Cargando…" else "Cargar más",
                            { vm.loadMore(orgId) },
                            Modifier.padding(EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.loadingMore,
                        )
                    }
                }
            }
        }
    }
}

// --------------------------------------------------------------- detalle del corte

data class ZReportUiState(
    val load: LoadState = LoadState(),
    val summary: Map<String, Any?>? = null,
)

class EventZReportViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(ZReportUiState())
    val state: StateFlow<ZReportUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(sessionId: String) {
        if (bound == sessionId) return
        bound = sessionId
        load(sessionId, initial = true)
    }

    fun refresh(sessionId: String) = load(sessionId, initial = false)

    private fun load(sessionId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val summary = repo.sessionSummary(sessionId)
                _state.update { it.copy(load = LoadState.Idle, summary = summary) }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }
}

@Composable
fun EventZReportDetailScreen(sessionId: String, padding: PaddingValues) {
    val vm: EventZReportViewModel = viewModel()
    val ui by vm.state.collectAsState()

    LaunchedEffect(sessionId) { vm.bind(sessionId) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.summary != null,
        what = "este corte de turno",
        onRetry = { vm.refresh(sessionId) },
        modifier = Modifier.padding(padding),
    ) {
        val s = ui.summary.orEmpty()
        val drops = JsonMaps.list(s, "cashDrops")
        val byMethod = JsonMaps.map(s, "byMethod")

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(sessionId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                item(key = "kpis", ancho = true) {
                    EbtCifraPrincipal(
                        label = "Venta del turno",
                        value = formatMoneyCorto(JsonMaps.num(s, "totalRevenue")),
                        oscura = true,
                        datos = listOf(
                            "Ventas" to formatInt(JsonMaps.int(s, "totalTransactions")),
                            "Efectivo" to formatMoneyCorto(JsonMaps.num(s, "cashSales")),
                            "Tarjeta" to formatMoneyCorto(JsonMaps.num(s, "cardSales")),
                        ),
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                item(key = "caja") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Caja", "Cuadre del turno")
                        DataRow("Fondo inicial", formatMoney(JsonMaps.num(s, "openingCash"), "MXN"))
                        DataRow("Retiros", formatMoney(JsonMaps.num(s, "dropsTotal"), "MXN"))
                        DataRow("Efectivo esperado", formatMoney(JsonMaps.num(s, "expectedCash"), "MXN"))
                        val counted = JsonMaps.num(s, "closingCashCounted")
                        if (counted != null) DataRow("Efectivo contado", formatMoney(counted, "MXN"))
                        val variance = JsonMaps.num(s, "variance")
                        if (variance != null) DataRow("Diferencia", formatMoney(variance, "MXN"))
                        val comps = JsonMaps.int(s, "compCount")
                        if (comps != null) DataRow("Cortesías", formatInt(comps))
                    }
                }

                if (byMethod.isNotEmpty()) {
                    item(key = "metodos") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Por método de pago")
                            byMethod.keys.sorted().forEach { method ->
                                DataRow(
                                    paymentMethodLabel(method),
                                    formatMoney(JsonMaps.num(byMethod, method), "MXN"),
                                )
                            }
                        }
                    }
                }

                if (drops.isNotEmpty()) {
                    item(key = "retiros-header", ancho = true) {
                        EbtSectionHeader(
                            "Retiros de efectivo",
                            "${drops.size} en el turno",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    items(drops) { drop ->
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            DataRow("Importe", formatMoney(JsonMaps.num(drop, "amount"), "MXN"))
                            DataRow("Momento", formatEventDate(JsonMaps.str(drop, "at")) ?: "—")
                            val note = JsonMaps.str(drop, "note")
                            if (note.isNotBlank()) DataRow("Nota", note)
                        }
                    }
                }

                item(key = "nota") {
                    ConsoleNote(
                        "Suma de lo que vendió el cajero desde que abrió el turno.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }
}

private fun paymentMethodLabel(raw: String): String = when (raw.uppercase()) {
    "CASH" -> "Efectivo"
    "CARD" -> "Tarjeta"
    "TRANSFER" -> "Transferencia"
    "COMP" -> "Cortesía"
    "MIXED" -> "Mixto"
    else -> raw.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}
