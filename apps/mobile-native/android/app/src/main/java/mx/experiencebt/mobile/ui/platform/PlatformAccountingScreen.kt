package mx.experiencebt.mobile.ui.platform

import android.app.Application
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.core.api.EventsApi
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.LocalEnMenu
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.paymentMethodLabel
import java.time.Instant
import java.time.temporal.ChronoUnit
import mx.experiencebt.mobile.core.session.AuthRepository

// --------------------------------------------------------------------- datos

/** Un evento dentro de la cuenta de su cliente. Sin saldo: los pagos se registran por cliente. */
data class LedgerEvent(
    val id: String,
    val title: String,
    val image: String?,
    val startsAt: String?,
    val orders: Int,
    val total: Double,
    val margin: Double,
)

data class LedgerClient(
    val id: String,
    val name: String,
    val total: Double,
    val margin: Double,
    val paid: Double,
    val inFlight: Double,
    val balance: Double,
    val events: List<LedgerEvent>,
)

data class LedgerMove(
    val id: String,
    val buyer: String,
    val event: String?,
    val client: String?,
    val method: String?,
    val refunded: Boolean,
    val total: Double,
    val margin: Double,
    val createdAt: String?,
)

data class LedgerView(
    val orders: Int,
    val collected: Double,
    val serviceFees: Double,
    val commission: Double,
    val margin: Double,
    val net: Double,
    val owed: Double,
    val refunds: Double,
    val clients: List<LedgerClient>,
    val moves: List<LedgerMove>,
)

private fun monto(m: Map<String, Any?>, key: String): Double = JsonMaps.num(m, key) ?: 0.0

internal fun parseLedger(m: Map<String, Any?>): LedgerView {
    val t = JsonMaps.map(m, "totals")
    return LedgerView(
        orders = JsonMaps.int(t, "orders") ?: 0,
        collected = monto(t, "collected"),
        serviceFees = monto(t, "serviceFees"),
        commission = monto(t, "commission"),
        margin = monto(t, "margin"),
        net = monto(t, "net"),
        owed = monto(t, "owedToClients"),
        refunds = monto(t, "refunds"),
        clients = JsonMaps.list(m, "clients").mapNotNull { c ->
            LedgerClient(
                id = text(c, "organizationId") ?: return@mapNotNull null,
                name = text(c, "name") ?: "Cliente",
                total = monto(c, "total"),
                margin = monto(c, "margin"),
                paid = monto(c, "paid"),
                inFlight = monto(c, "inFlight"),
                balance = monto(c, "balance"),
                events = JsonMaps.list(c, "events").mapNotNull { e ->
                    LedgerEvent(
                        id = text(e, "eventId") ?: return@mapNotNull null,
                        title = text(e, "title") ?: "Evento",
                        image = text(e, "image"),
                        startsAt = text(e, "startsAt"),
                        orders = JsonMaps.int(e, "orders") ?: 0,
                        total = monto(e, "total"),
                        margin = monto(e, "margin"),
                    )
                },
            )
        },
        moves = JsonMaps.list(m, "movements").mapNotNull { v ->
            LedgerMove(
                id = text(v, "id") ?: return@mapNotNull null,
                buyer = text(v, "buyerName") ?: "Sin nombre",
                event = text(JsonMaps.map(v, "event"), "title"),
                client = text(JsonMaps.map(v, "organization"), "name"),
                method = text(v, "paymentMethod"),
                refunded = text(v, "status") == "REFUNDED",
                total = monto(v, "total"),
                margin = monto(v, "serviceFees") + monto(v, "commission"),
                createdAt = text(v, "createdAt"),
            )
        },
    )
}

/** Qué cuenta se está viendo: todas, la de un cliente o la de uno de sus eventos. `dias` 0 = desde siempre. */
data class LedgerScope(val clientId: String?, val eventId: String?, val dias: Int)

data class PlatformAccountingUiState(
    val scope: LedgerScope? = null,
    val loading: Boolean = true,
    val data: LedgerView? = null,
    val error: Throwable? = null,
)

class PlatformAccountingViewModel(app: Application) : AndroidViewModel(app) {

    private val api: EventsApi = ApiClient.service()
    private val _state = MutableStateFlow(PlatformAccountingUiState())
    val state: StateFlow<PlatformAccountingUiState> = _state
    private var job: Job? = null

    fun load(scope: LedgerScope, force: Boolean = false) {
        if (!force && _state.value.scope == scope && _state.value.data != null) return
        // Otra cuenta u otro periodo: no se dejan a la vista las cifras de la anterior.
        _state.update { PlatformAccountingUiState(scope, loading = true, data = it.data.takeIf { _ -> it.scope == scope } ?: Memoria.leer("cuentas:$scope")) }
        job?.cancel()
        job = viewModelScope.launch {
            val from = if (scope.dias == 0) DESDE_SIEMPRE else Instant.now().minus(scope.dias.toLong(), ChronoUnit.DAYS).toString()
            val result = attempt {
                withContext(Dispatchers.IO) { parseLedger(JsonMaps.toMap(api.ledger(from, scope.clientId, scope.eventId))) }
            }
            result.getOrNull()?.let { Memoria.guardar("cuentas:$scope", it) }
            _state.update { it.copy(loading = false, data = result.getOrNull() ?: it.data, error = result.exceptionOrNull()) }
        }
    }

    private companion object {
        const val DESDE_SIEMPRE = "2020-01-01T00:00:00.000Z"
    }
}

// ------------------------------------------------------------------- pantalla

private val PERIODOS = listOf(7 to "7 días", 30 to "30 días", 90 to "90 días", 0 to "Todo")
private const val EVENTOS_A_LA_VISTA = 4
private const val COBROS_A_LA_VISTA = 10

private fun pesos(n: Double): String = formatMoneyCorto(Math.round(n).toDouble())
private fun compras(n: Int): String = "${formatInt(n)}\u00A0${if (n == 1) "compra" else "compras"}"

/**
 * Contabilidad en tres niveles, igual que el panel: todos los clientes con sus
 * eventos, un cliente, o uno de sus eventos. El paso entre niveles vive aquí.
 */
@Composable
fun PlatformAccountingScreen(onBack: (() -> Unit)? = null) {
    val vm: PlatformAccountingViewModel = viewModel()
    val state by vm.state.collectAsState()
    var clientId by rememberSaveable { mutableStateOf<String?>(null) }
    var clientName by rememberSaveable { mutableStateOf<String?>(null) }
    var eventId by rememberSaveable { mutableStateOf<String?>(null) }
    var eventName by rememberSaveable { mutableStateOf<String?>(null) }
    var dias by rememberSaveable { mutableStateOf(30) }
    val scope = LedgerScope(clientId, eventId, dias)

    LaunchedEffect(scope) { vm.load(scope) }

    fun subir() {
        if (eventId != null) eventId = null else clientId = null
    }

    fun abrir(client: LedgerClient, event: LedgerEvent? = null) {
        clientId = client.id
        clientName = client.name
        eventId = event?.id
        eventName = event?.title
    }

    BackHandler(enabled = clientId != null) { subir() }

    // En tableta el menu lateral quita la flecha; dentro de un cliente si hace falta para volver.
    CompositionLocalProvider(LocalEnMenu provides (LocalEnMenu.current && clientId == null)) { EbtModuleScaffold(
        title = when {
            eventId != null -> eventName ?: "Evento"
            clientId != null -> clientName ?: "Cliente"
            else -> "Contabilidad"
        },
        showBack = clientId != null || onBack != null,
        onBack = { if (clientId != null) subir() else onBack?.invoke() },
    ) { padding ->
        val data = state.data.takeIf { state.scope == scope }
        val failure = state.error.takeIf { state.scope == scope }
        Column(Modifier.padding(padding)) {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
            ) {
                PERIODOS.forEach { (valor, nombre) -> EbtFilterChip(nombre, dias == valor, { dias = valor }) }
            }
            Spacer(Modifier.height(EbtDimens.Gap))
            when {
                data == null && failure != null -> PlatformFailure(failure, "las cuentas", { vm.load(scope, force = true) })
                data == null -> EbtLoading("Cargando cuentas…")
                else -> EbtScreen(isRefreshing = state.loading, onRefresh = { vm.load(scope, force = true) }) {
                    Cuentas(data, scope, ::abrir)
                }
            }
        }
    } }
}

@Composable
private fun Cuentas(data: LedgerView, scope: LedgerScope, abrir: (LedgerClient, LedgerEvent?) -> Unit) {
    val esEvento = scope.eventId != null
    val client = data.clients.firstOrNull().takeIf { scope.clientId != null }
    var todosLosCobros by rememberSaveable(scope.clientId, scope.eventId) { mutableStateOf(false) }
    val lado = Modifier.padding(horizontal = EbtDimens.Gutter)

    EbtTablero(contentPadding = PaddingValues(bottom = 32.dp), espacio = EbtDimens.Gap) {
        item(ancho = true) {
            EbtCifraPrincipal(
                label = "Cobrado",
                value = pesos(data.collected),
                modifier = lado,
                detalle = compras(data.orders),
                datos = listOf(
                    "Nuestro margen" to pesos(data.margin),
                    if (esEvento) "Para el cliente" to pesos(data.net) else "Por liquidar" to pesos(data.owed),
                    "Reembolsos" to pesos(data.refunds),
                ),
            )
        }
        if (scope.clientId == null) {
            item(ancho = true) { EbtEyebrow("Por cliente y evento", lado) }
            if (data.clients.isEmpty()) {
                item(ancho = true) { EbtEmpty("Sin ventas todavía", "Aquí verás a cada cliente con sus eventos.") }
            }
            items(data.clients, key = { it.id }) { c ->
                EbtCard(lado, padding = 0.dp) {
                    EbtRow(
                        title = c.name,
                        subtitle = if (c.balance > 0) "Por liquidar ${pesos(c.balance)}" else "Sin saldo pendiente",
                        trailing = { Montos(c.total, c.margin) },
                        onClick = { abrir(c, null) },
                    )
                    c.events.take(EVENTOS_A_LA_VISTA).forEach { e ->
                        EbtDivider()
                        FilaEvento(e) { abrir(c, e) }
                    }
                    if (c.events.size > EVENTOS_A_LA_VISTA) {
                        EbtDivider()
                        EbtTextButton("Ver sus ${c.events.size} eventos", { abrir(c, null) })
                    }
                }
            }
        }
        if (client != null && !esEvento) {
            item {
                EbtCard(lado, padding = 0.dp) {
                    EbtSectionHeader("Por evento", modifier = Modifier.padding(vertical = EbtDimens.Gutter))
                    if (client.events.isEmpty()) {
                        Column(Modifier.padding(bottom = EbtDimens.Gutter)) {
                            PlatformCardEmpty("Este cliente todavía no tiene eventos.")
                        }
                    }
                    client.events.forEach { e ->
                        EbtDivider()
                        FilaEvento(e) { abrir(client, e) }
                    }
                }
            }
            item {
                EbtCard(lado) {
                    EbtSectionHeader("Lo que se le debe", "Con todas sus ventas, no solo el periodo")
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    PlatformField("Por liquidar", pesos(client.balance))
                    PlatformField("Ya pagado", pesos(client.paid))
                    if (client.inFlight > 0) PlatformField("En proceso", pesos(client.inFlight))
                }
            }
        }
        if (data.collected > 0) {
            item {
                EbtCard(lado) {
                    EbtSectionHeader("A dónde va cada peso")
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtBarra(if (scope.clientId == null) "Para los clientes" else "Para el cliente", pesos(data.net), data.net / data.collected)
                    EbtBarra("Comisión", pesos(data.commission), data.commission / data.collected)
                    EbtBarra("Cargo por servicio", pesos(data.serviceFees), data.serviceFees / data.collected)
                }
            }
        }
        item {
            EbtCard(lado, padding = 0.dp) {
                EbtSectionHeader("Cobros", "Los más recientes", Modifier.padding(vertical = EbtDimens.Gutter))
                if (data.moves.isEmpty()) {
                    Column(Modifier.padding(bottom = EbtDimens.Gutter)) {
                        PlatformCardEmpty("No hubo cobros en este periodo.")
                    }
                }
                val visibles = if (todosLosCobros) data.moves else data.moves.take(COBROS_A_LA_VISTA)
                visibles.forEach { m ->
                    EbtDivider()
                    FilaCobro(m, scope)
                }
                if (visibles.size < data.moves.size) {
                    EbtDivider()
                    EbtTextButton("Ver los ${data.moves.size} cobros", { todosLosCobros = true })
                }
            }
        }
    }
}

@Composable
private fun FilaEvento(e: LedgerEvent, onClick: () -> Unit) {
    // El reporte solo trae el cartel propio; la foto heredada del cliente ya la tiene la lista de eventos.
    val auth = AuthRepository.get(LocalContext.current)
    val foto = e.image ?: remember(e) { auth.bootstrap.value?.events?.firstOrNull { it.id == e.id }?.image }
    EbtRow(
        title = e.title,
        subtitle = listOfNotNull(formatDay(e.startsAt), if (e.orders > 0) compras(e.orders) else "Sin ventas").joinToString(" · "),
        foto = foto.orEmpty(),
        trailing = { Montos(e.total, e.margin) },
        onClick = onClick,
    )
}

@Composable
private fun FilaCobro(m: LedgerMove, scope: LedgerScope) {
    EbtRow(
        title = if (scope.eventId != null) m.buyer else m.event ?: "Evento",
        subtitle = listOfNotNull(
            m.client.takeIf { scope.clientId == null },
            m.buyer.takeIf { scope.eventId == null },
            paymentMethodLabel(m.method),
        ).joinToString(" · "),
        meta = listOfNotNull(formatDay(m.createdAt), formatTime(m.createdAt)).joinToString(", "),
        trailing = {
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    if (m.refunded && m.total > 0) "−${formatMoney(m.total)}" else formatMoney(m.total),
                    style = MaterialTheme.typography.titleSmall,
                    color = if (m.refunded) EbtColors.Danger else EbtColors.Paper,
                )
                Text(
                    if (m.refunded) "Reembolsado" else "margen ${formatMoney(m.margin)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
            }
        },
    )
}

@Composable
private fun Montos(total: Double, margin: Double) {
    Column(horizontalAlignment = Alignment.End) {
        Text(pesos(total), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
        Text("margen ${pesos(margin)}", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
    }
}
