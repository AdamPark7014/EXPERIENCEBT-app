package mx.experiencebt.mobile.ui.platform

import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Icon
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.modulos.altoFicha
import mx.experiencebt.mobile.ui.modulos.CartelEvento
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.LazyRow
import mx.experiencebt.mobile.catalog.ModuleCatalog
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtIconos
import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.components.LocalCuenta
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.theme.bg
import mx.experiencebt.mobile.ui.theme.fg
import mx.experiencebt.mobile.ui.util.formatMes
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.httpCode
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.components.LocalAncho

data class PlatformHomeUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val overview: PlatformOverview? = null,
    val overviewError: Throwable? = null,
    val executive: ExecutiveMetrics? = null,
    val executiveError: Throwable? = null,
    val alerts: List<PlatformAlert> = emptyList(),
    /** Lo cobrado por dia, del dia 1 a hoy. */
    val dias: List<EbtPunto> = emptyList(),
    val compras: ResumenCompras? = null,
    val porDevolver: List<PorDevolver> = emptyList(),
) {
    val anyData: Boolean get() = overview != null || executive != null || alerts.isNotEmpty()
}

/**
 * Tablero de entrada. Fuentes independientes (resumen, venta del mes,
 * alertas y compras) que se piden a la vez y fallan por separado: que la API
 * niegue una no puede dejar la pantalla en blanco.
 */
class PlatformHomeViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformHomeUiState())
    val state: StateFlow<PlatformHomeUiState> = _state

    private var loadedScope: String? = null
    private var started = false

    fun load(organizationId: String?, force: Boolean = false) {
        if (started && loadedScope == organizationId && !force) return
        started = true
        loadedScope = organizationId
        _state.update { it.copy(loading = !it.anyData, refreshing = it.anyData) }
        viewModelScope.launch {
            val desde = PlatformRepository.inicioDeMes()
            // A la vez: en fila, la portada esperaba cinco vueltas al servidor.
            coroutineScope {
                val overview = async { attempt { repo.overview(organizationId) } }
                val executive = async { attempt { repo.executive(organizationId) } }
                val alerts = async { attempt { repo.alerts(organizationId) } }
                val dias = async { attempt { repo.ventaPorDia(organizationId, desde) } }
                val compras = async { attempt { repo.compras(organizationId, desde) } }
                // Es de todos los clientes: con uno elegido no se sabe cual es suyo.
                val porDevolver = async { if (organizationId == null) attempt { repo.porDevolver() }.getOrNull().orEmpty() else emptyList() }
                val nuevo = PlatformHomeUiState(
                    loading = false,
                    refreshing = false,
                    overview = overview.await().getOrNull(),
                    overviewError = overview.await().exceptionOrNull(),
                    executive = executive.await().getOrNull(),
                    executiveError = executive.await().exceptionOrNull(),
                    alerts = alerts.await().getOrNull().orEmpty(),
                    dias = dias.await().getOrNull().orEmpty(),
                    compras = compras.await().getOrNull(),
                    porDevolver = porDevolver.await(),
                )
                // Si mientras tanto se eligio otro cliente, estas cifras ya no son las suyas.
                if (loadedScope == organizationId) _state.value = nuevo
            }
        }
    }

    fun refresh() {
        load(loadedScope, force = true)
    }
}

@Composable
fun PlatformHomeScreen(
    vm: PlatformHomeViewModel,
    onOpenEvent: (String) -> Unit,
    onOpenOrder: (String) -> Unit,
    onOpenClients: () -> Unit,
    /** Un modulo por su clave. */
    onOpenModule: (String) -> Unit,
    onNewEvent: () -> Unit,
    onExit: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val state by vm.state.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()

    LaunchedEffect(orgId) { vm.load(orgId) }

    val eventos = boot?.events.orEmpty()
    val hitos = remember(eventos, orgId) { proximosHitos(eventos, orgId) }
    val pendientes = porAtender(state, eventos, orgId, onOpenEvent, onOpenOrder, onOpenModule)
    val sigue = hitos.firstOrNull()

    val aviso: @Composable () -> Unit = {
        if (!online) EbtSyncBar("Sin conexión. Estás viendo la última carga.", EbtTone.Warning, onClick = { vm.refresh() })
    }
    val accesos: @Composable () -> Unit = { Accesos(onOpenModule, onNewEvent) }
    val venta: @Composable () -> Unit = { VentaDelMes(state, { vm.refresh() }, onOpenClients) { onOpenModule("reports") } }

    if (LocalAncho.current.grande) {
        EbtModuleScaffold(title = "Inicio", showBack = false, actions = { PildoraCliente() }, topExtra = aviso) { padding ->
            EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
                EbtTablero(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp), espacio = 18.dp) {
                    item {
                        Box(Modifier.padding(horizontal = EbtDimens.Gutter).clip(RoundedCornerShape(26.dp))) {
                            if (sigue != null) PortadaHito(sigue, { onOpenEvent(sigue.evento.id) }, arriba = 60.dp, pie = 20.dp)
                            else SinEventos(eventos.isEmpty(), onNewEvent)
                        }
                    }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
                            accesos()
                            venta()
                            PorAtender(pendientes)
                            LoQueSigue(hitos, onOpenEvent)
                        }
                    }
                }
            }
        }
        return
    }

    val lista = rememberLazyListState()
    // Antes de que la cuenta regresiva llegue a los botones.
    val limite = with(LocalDensity.current) { 56.dp.toPx() }
    val sinFoto by remember { derivedStateOf { lista.firstVisibleItemIndex > 0 || lista.firstVisibleItemScrollOffset > limite } }
    if (!sinFoto) EbtBarraDeEstadoClara()
    // El cliente y la cuenta van sobre la foto del evento que sigue.
    EbtModuleScaffold(title = "Inicio", showBack = false, sinEncabezado = true) { padding ->
        EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
            LazyColumn(state = lista, contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 32.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
                item(key = "portada") {
                    Box {
                        if (sigue != null) PortadaHito(sigue, { onOpenEvent(sigue.evento.id) }) else SinEventos(eventos.isEmpty(), onNewEvent)
                        // La hoja blanca se monta sobre la foto.
                        Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().height(24.dp).background(EbtColors.Ink, RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)))
                    }
                }
                if (!online) item(key = "aviso") { aviso() }
                item(key = "accesos") { accesos() }
                item(key = "venta") { venta() }
                item(key = "pendientes") { PorAtender(pendientes) }
                item(key = "sigue") { LoQueSigue(hitos, onOpenEvent) }
            }
            Controles(sinFoto, onExit)
        }
    }
}

@Composable
private fun Controles(sinFoto: Boolean, onExit: () -> Unit) {
    val fondo = if (sinFoto) EbtColors.SurfaceHigh else Color.Black.copy(alpha = 0.5f)
    val tinta = if (sinFoto) EbtColors.Paper else Color.White
    Row(
        Modifier.fillMaxWidth().then(if (sinFoto) Modifier.background(EbtColors.Ink).lineaAbajo() else Modifier)
            .statusBarsPadding().padding(horizontal = EbtDimens.Gutter, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PildoraCliente(sobreFoto = !sinFoto)
        Spacer(Modifier.weight(1f))
        Redondo("Mis eventos", fondo, onExit) { Icon(EbtIconos.Boletos, contentDescription = null, tint = tinta, modifier = Modifier.size(22.dp)) }
        LocalCuenta.current?.let { cuenta ->
            Spacer(Modifier.width(4.dp))
            Redondo("Tu cuenta", fondo, cuenta.abrir) { Text(cuenta.iniciales, style = MaterialTheme.typography.labelLarge, color = tinta) }
        }
    }
}

@Composable
private fun Redondo(nombre: String, fondo: Color, onClick: () -> Unit, contenido: @Composable () -> Unit) {
    Box(
        Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = nombre },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(42.dp).background(fondo, CircleShape), contentAlignment = Alignment.Center) { contenido() }
    }
}

@Composable
private fun SinEventos(primero: Boolean, onNewEvent: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().heightIn(min = 340.dp).background(EbtColors.Cta).padding(start = 20.dp, end = 20.dp, top = 120.dp, bottom = 46.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.Bottom),
    ) {
        Text(if (primero) "Tu primer evento\nempieza aquí" else "Nada en puerta", style = MaterialTheme.typography.headlineMedium, color = Color.White)
        Text("Sube el cartel y la IA llena los datos.", style = MaterialTheme.typography.bodyMedium, color = Color.White)
        Box(
            Modifier.padding(top = 6.dp).heightIn(min = 48.dp).clip(CircleShape).background(Color.White).clickable(role = Role.Button, onClick = onNewEvent).padding(horizontal = 22.dp, vertical = 13.dp),
            contentAlignment = Alignment.Center,
        ) { Text("Nuevo evento", style = MaterialTheme.typography.titleSmall, color = Color.Black) }
    }
}

@Composable
private fun Accesos(onOpenModule: (String) -> Unit, onNewEvent: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.GapSmall)) {
        listOf("orders" to "Ventas", "reports" to "Reportes", "accounting" to "Contabilidad", "events" to "Nuevo evento").forEach { (clave, nombre) ->
            EbtLanzador(nombre, if (clave == "events") R.drawable.mod_calendario else ModuleCatalog.platformModule(clave)?.art, { if (clave == "events") onNewEvent() else onOpenModule(clave) }, Modifier.weight(1f))
        }
    }
}

@Composable
private fun VentaDelMes(state: PlatformHomeUiState, onRetry: () -> Unit, onOpenClients: () -> Unit, onClick: () -> Unit) {
    val mes = state.executive
    val cobrado = mes?.revenue
    val error = state.executiveError
    val lado = Modifier.padding(horizontal = EbtDimens.Gutter)
    when {
        mes != null && cobrado != null -> TarjetaVenta(
            titulo = "Cobrado en ${formatMes()}",
            cifra = formatMoneyCorto(cobrado),
            puntos = state.dias,
            modifier = lado,
            fuerte = mes.ticketsSold?.let { if (it == 1) "1 boleto" else "${formatInt(it)} boletos" },
            suave = (state.overview?.revenueToday ?: state.dias.lastOrNull()?.valor)?.let { "Hoy ${formatMoneyCorto(it)}" },
            onClick = onClick,
        )
        state.loading -> Box(lado.fillMaxWidth().height(146.dp).background(EbtColors.SurfaceHigh, RoundedCornerShape(22.dp)))
        error != null -> Column(lado) {
            PlatformCardFailure(error, "la venta del mes", onRetry)
            if (needsClient(error)) EbtTextButton("Elegir cliente", onOpenClients)
        }
    }
}

private class Pendiente(val icono: ImageVector, val tono: EbtTone, val titulo: String, val linea: String?, val onClick: (() -> Unit)?)

private fun porAtender(
    state: PlatformHomeUiState,
    eventos: List<EventCard>,
    orgId: String?,
    onOpenEvent: (String) -> Unit,
    onOpenOrder: (String) -> Unit,
    onOpenModule: (String) -> Unit,
): List<Pendiente> = buildList {
    state.porDevolver.forEach { d ->
        add(
            Pendiente(Icons.Outlined.CurrencyExchange, if (d.urgente) EbtTone.Danger else EbtTone.Warning, d.titulo, d.linea) {
                when {
                    d.orden != null -> onOpenOrder(d.orden)
                    d.evento != null -> onOpenEvent(d.evento)
                    else -> onOpenModule("orders")
                }
            },
        )
    }
    state.alerts.take(3).forEach { a ->
        // La alerta trae el nombre del evento (con su cliente o su zona), no su id: se abre solo si no hay duda de cual es.
        val evento = a.entityLabel?.let { e -> eventos.filter { it.title.isNotBlank() && it.title in e }.singleOrNull() }
        add(Pendiente(Icons.Outlined.WarningAmber, severityTone(a.severity), a.title, listOfNotNull(a.entityLabel, a.suggestedAction ?: a.explanation).joinToString(" · "), evento?.let { e -> { onOpenEvent(e.id) } }))
    }
    val fraude = state.overview?.fraudFlags ?: 0
    if (fraude > 0) add(Pendiente(EbtIconos.Auditoria, EbtTone.Danger, if (fraude == 1) "1 compra sospechosa" else "$fraude compras sospechosas", "Revísalas en Ventas") { onOpenModule("orders") })
    val sin = state.compras?.cuenta(CierreCompra.SinTerminar) ?: 0
    if (sin > 0) add(Pendiente(Icons.Outlined.AccessTime, EbtTone.Warning, if (sin == 1) "1 compra sin terminar" else "${formatInt(sin)} compras sin terminar", "Este mes") { onOpenModule("orders") })
    val borradores = eventos.filter { it.status.equals("DRAFT", ignoreCase = true) && (orgId == null || it.organization.id == orgId) }
    borradores.firstOrNull()?.let { b ->
        add(
            Pendiente(Icons.Outlined.Edit, EbtTone.Info, if (borradores.size == 1) "1 evento en borrador" else "${borradores.size} eventos en borrador", b.title) {
                if (borradores.size == 1) onOpenEvent(b.id) else onOpenModule("events")
            },
        )
    }
}

@Composable
private fun PorAtender(lista: List<Pendiente>) {
    if (lista.isEmpty()) return
    Column {
        TituloSeccion("Por atender", Modifier.padding(bottom = 4.dp))
        lista.forEach { p ->
            Row(
                Modifier.fillMaxWidth().then(p.onClick?.let { Modifier.clickable(role = Role.Button, onClick = it) } ?: Modifier)
                    .padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.size(44.dp).background(p.tono.bg(), RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                    Icon(p.icono, contentDescription = null, tint = p.tono.fg(), modifier = Modifier.size(22.dp))
                }
                Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
                    Text(p.titulo, style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
                    if (!p.linea.isNullOrBlank()) Text(p.linea, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                if (p.onClick != null) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
            }
        }
    }
}

/** Los demas eventos por fecha, cada uno con su cartel y el color de su cliente. */
@Composable
private fun LoQueSigue(hitos: List<HitoEvento>, onOpenEvent: (String) -> Unit) {
    val otros = hitos.drop(1).take(8)
    if (otros.isEmpty()) return
    Column {
        TituloSeccion("Lo que sigue", Modifier.padding(bottom = 10.dp))
        LazyRow(contentPadding = PaddingValues(horizontal = EbtDimens.Gutter), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            items(otros, key = { it.evento.id }) { h ->
                CartelEvento(h, { onOpenEvent(h.evento.id) }, Modifier.width(if (otros.size == 1) 300.dp else 196.dp).height(altoFicha() * 2))
            }
        }
    }
}

/**
 * La API responde 400 cuando una cuenta que opera varios clientes no nombra
 * ninguno. No es un fallo del usuario: es la senal de que hay que elegir cliente.
 */
internal fun needsClient(error: Throwable): Boolean = error.httpCode() == 400
