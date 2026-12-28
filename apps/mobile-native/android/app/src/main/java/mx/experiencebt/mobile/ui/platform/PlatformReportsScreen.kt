package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtLeyenda
import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import mx.experiencebt.mobile.ui.util.formatMes
import java.time.Instant
import java.time.temporal.ChronoUnit
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.components.EbtTablero

/** Rangos que ofrece la pantalla. `0` = el periodo que la API toma por defecto. */
internal val REPORT_RANGES: List<Pair<Int, String>> = listOf(
    0 to "Mes",
    7 to "7 días",
    30 to "30 días",
    90 to "90 días",
)

data class PlatformReportsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val days: Int = 0,
    val executive: ExecutiveMetrics? = null,
    val executiveError: Throwable? = null,
    val pace: List<SalesPaceRow> = emptyList(),
    val paceError: Throwable? = null,
    val dias: List<EbtPunto> = emptyList(),
    val compras: ResumenCompras? = null,
)

class PlatformReportsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformReportsUiState())
    val state: StateFlow<PlatformReportsUiState> = _state
    private var loadedScope: String? = null
    private var started = false

    fun load(organizationId: String?, days: Int = _state.value.days, force: Boolean = false) {
        if (started && loadedScope == organizationId && days == _state.value.days && !force) return
        started = true
        loadedScope = organizationId
        // Cada cliente y periodo recuerda lo suyo; lo de otro no se deja a la vista.
        val clave = "reportes:$organizationId:$days"
        val previo = if (force) _state.value else Memoria.leer<PlatformReportsUiState>(clave) ?: PlatformReportsUiState()
        val hadData = previo.executive != null || previo.pace.isNotEmpty()
        _state.value = previo.copy(days = days, loading = !hadData, refreshing = force && hadData)
        viewModelScope.launch {
            val range = if (days > 0) PlatformRepository.rangeFrom(days) else null
            val desde = if (days > 0) Instant.now().minus(days - 1L, ChronoUnit.DAYS) else PlatformRepository.inicioDeMes()
            coroutineScope {
                val executive = async { attempt { repo.executive(organizationId, range?.first, range?.second) } }
                val pace = async { attempt { repo.salesPace(organizationId, range?.first, range?.second) } }
                val dias = async { attempt { repo.ventaPorDia(organizationId, desde) } }
                val compras = async { attempt { repo.compras(organizationId, desde) } }
                val nuevo = PlatformReportsUiState(
                    loading = false,
                    refreshing = false,
                    days = days,
                    executive = executive.await().getOrNull(),
                    executiveError = executive.await().exceptionOrNull(),
                    pace = pace.await().getOrNull().orEmpty(),
                    paceError = pace.await().exceptionOrNull(),
                    dias = dias.await().getOrNull().orEmpty(),
                    compras = compras.await().getOrNull(),
                )
                // Gana lo ultimo que se eligio, no lo ultimo que contesto.
                if (nuevo.executive != null) Memoria.guardar(clave, nuevo)
                if (loadedScope == organizationId && _state.value.days == days) _state.value = nuevo
            }
        }
    }

    fun refresh() {
        load(loadedScope, _state.value.days, force = true)
    }
}

/** Lo cobrado dia por dia, cuantas compras si se pagan y como va cada evento. */
@Composable
fun PlatformReportsScreen(onOpenEvent: (String) -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val vm: PlatformReportsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    LaunchedEffect(orgId) { vm.load(orgId) }

    val executive = state.executive
    val executiveError = state.executiveError
    val paceError = state.paceError
    val compras = state.compras
    val eventos = remember(boot) { boot?.events.orEmpty().associateBy { it.id } }
    val lado = Modifier.padding(horizontal = EbtDimens.Gutter)

    EbtModuleScaffold(title = "Reportes", showBack = true, onBack = onBack, actions = { PildoraCliente() }) { padding ->
        EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
            EbtTablero(Modifier.padding(padding), contentPadding = PaddingValues(top = 8.dp, bottom = 32.dp), espacio = 18.dp) {
                item(ancho = true) {
                    EbtSegmentos(REPORT_RANGES.map { it.first.toString() to it.second }, state.days.toString(), { vm.load(orgId, it.toInt()) }, lado)
                }
                item {
                    when {
                        executive != null -> {
                            val mejor = state.dias.maxByOrNull { it.valor }?.takeIf { it.valor > 0 }
                            TarjetaVenta(
                                titulo = if (state.days == 0) "Cobrado en ${formatMes()}" else "Cobrado en ${state.days} días",
                                cifra = formatMoneyCorto(executive.revenue),
                                puntos = state.dias,
                                modifier = lado,
                                fuerte = mejor?.eje,
                                suave = mejor?.let { "el mejor día" },
                                alto = 96.dp,
                                conEjes = true,
                                datos = listOfNotNull(
                                    executive.netRevenue?.let { "netos" to formatMoneyCorto(it) },
                                    executive.ticketsSold?.let { (if (it == 1) "boleto" else "boletos") to formatInt(it) },
                                    executive.avgTicket?.let { "promedio" to formatMoneyCorto(it) },
                                ),
                            )
                        }
                        executiveError != null -> Column(lado) { PlatformCardFailure(executiveError, "la venta", { vm.refresh() }) }
                        else -> Box(lado.fillMaxWidth().height(270.dp).background(EbtColors.SurfaceHigh, RoundedCornerShape(22.dp)))
                    }
                }
                if (compras != null && compras.total > 0) item {
                    Column(lado.fillMaxWidth()) {
                        val pagadas = compras.cuenta(CierreCompra.Pagada)
                        Text(
                            if (pagadas == compras.total) "Todas las compras se pagaron" else "Se pagó ${formatInt(pagadas)} de cada ${formatInt(compras.total)}",
                            style = MaterialTheme.typography.headlineSmall.copy(fontSize = 20.sp),
                            color = EbtColors.Paper,
                        )
                        BarraCompras(compras, Modifier.padding(vertical = 10.dp), 14.dp)
                        compras.presentes.forEach { EbtLeyenda(it.filtro, formatInt(compras.cuenta(it)), it.color) }
                    }
                }
                if (state.pace.isNotEmpty()) {
                    item(ancho = true) { TituloSeccion("Tus eventos") }
                    items(state.pace, key = { it.eventId }) { row -> EventoEnReporte(row, eventos[row.eventId]) { onOpenEvent(row.eventId) } }
                } else if (paceError != null) {
                    item { Column(lado) { PlatformCardFailure(paceError, "los eventos", { vm.refresh() }) } }
                }
            }
        }
    }
}

/** Sin ventas no hay ritmo que medir: se dice cuanto falta. El servidor manda «en ritmo» tambien cuando la venta no abre. */
@Composable
private fun EventoEnReporte(row: SalesPaceRow, evento: EventCard?, onClick: () -> Unit) {
    val hito = remember(evento) { evento?.let { hitoDe(it) } }
    val vendidos = row.sold ?: 0
    val riesgo = row.riskLevel == "critical" || row.riskLevel == "at_risk"
    val aforo = row.capacity?.let { formatInt(it) }
    if (vendidos > 0) {
        RenglonHito(
            foto = evento?.image,
            titulo = row.title,
            linea = listOfNotNull(aforo?.let { "${formatInt(vendidos)} de $it boletos" }, "va lento".takeIf { riesgo }).joinToString(" · "),
            cifra = formatMoneyCorto(row.grossRevenue),
            pie = "${formatPercent(row.occupancyPercent?.div(100.0))} vendido",
            onClick = onClick,
            color = if (riesgo) EbtColors.Warning else EbtColors.Success,
        )
    } else {
        RenglonHito(
            foto = evento?.image,
            titulo = row.title,
            linea = listOfNotNull(formatEventDate(row.startsAt), aforo?.let { "$it boletos" }).joinToString(" · "),
            cifra = hito?.faltan ?: row.daysUntilEvent?.let { if (it == 1) "1 día" else "$it días" } ?: "—",
            pie = if (hito?.abreVenta == true) "para la venta" else "para el evento",
            onClick = onClick,
        )
    }
}
