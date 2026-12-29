package mx.experiencebt.mobile.ui.event

import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.platform.LocalContext
import mx.experiencebt.mobile.core.session.Favoritos
import mx.experiencebt.mobile.ui.components.LocalBarra
import mx.experiencebt.mobile.ui.modulos.AnilloFicha
import mx.experiencebt.mobile.ui.modulos.EsquinaFicha
import mx.experiencebt.mobile.ui.modulos.Ficha
import mx.experiencebt.mobile.ui.modulos.Fondo
import mx.experiencebt.mobile.ui.modulos.Hoja
import mx.experiencebt.mobile.ui.modulos.HojaFavoritos
import mx.experiencebt.mobile.ui.modulos.MosaicoFavoritos
import mx.experiencebt.mobile.ui.modulos.RejillaModulos
import mx.experiencebt.mobile.ui.modulos.TituloConAccion
import mx.experiencebt.mobile.ui.modulos.altoFicha
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.util.formatDayShort
import mx.experiencebt.mobile.ui.util.formatFechaLarga
import mx.experiencebt.mobile.ui.platform.PortadaEvento
import mx.experiencebt.mobile.ui.platform.TarjetaVenta
import mx.experiencebt.mobile.ui.platform.hitoDe
import androidx.compose.foundation.layout.height
import androidx.compose.ui.Alignment
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtLeyenda
import mx.experiencebt.mobile.ui.components.EbtAnillo
import mx.experiencebt.mobile.ui.components.EbtPortada
import android.app.Application
import androidx.compose.runtime.derivedStateOf
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.remember
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import mx.experiencebt.mobile.catalog.ModuleGroup
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.components.EbtBotonRedondo
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.lineaArriba
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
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
import mx.experiencebt.mobile.core.model.AccessLive
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.eventTone
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * El evento en una sola pantalla: lo que lleva vendido, que tan lleno va, vender, escanear y el resto de sus modulos.
 *
 * Los datos de `events/manage/{id}/hub` SI vienen por evento: inventario y ventas agrupadas por canal. La tendencia
 * (`metrics/timeseries`), la puerta (`metrics/access/live`) y el mes (`metrics/executive`) van aparte y su bloque no
 * sale si la cuenta no puede verlos. Sin permiso para el hub, la pantalla sigue abriendo sus modulos.
 */

data class OverviewUiState(
    val load: LoadState = LoadState(),
    val hub: EventHub? = null,
    /** Venta por dia, para la grafica de su tarjeta. */
    val ventas: List<EbtPunto> = emptyList(),
    val live: AccessLive? = null,
    val executive: ExecutiveMetrics? = null,
)

class EventOverviewViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(OverviewUiState())
    val state: StateFlow<OverviewUiState> = _state.asStateFlow()
    private var bound: String? = null
    private var carga: Job? = null

    fun bind(eventId: String, organizationId: String, veVentas: Boolean) {
        if (bound == eventId) return
        bound = eventId
        // Lo ultimo que se vio sale al instante; la red lo pone al dia.
        val guardado = Memoria.leer<OverviewUiState>("evento2:$eventId")
        _state.value = guardado ?: OverviewUiState()
        load(eventId, organizationId, veVentas, visible = false)
    }

    fun refresh(eventId: String, organizationId: String, veVentas: Boolean) = load(eventId, organizationId, veVentas, visible = true)

    private fun load(eventId: String, organizationId: String, veVentas: Boolean, visible: Boolean) {
        _state.update { it.copy(load = LoadState(loading = it.hub == null, refreshing = visible)) }
        carga?.cancel()
        carga = viewModelScope.launch {
            launch { quiza { repo.timeseries(organizationId, eventId, "revenue") }?.let { r -> _state.update { it.copy(ventas = puntosPorDia(r.points)) } } }
            launch { quiza { repo.accessLive(organizationId, eventId) }?.let { r -> _state.update { it.copy(live = r) } } }
            // Al encargado del recinto la API no le abre las ventas de la organizacion.
            if (veVentas) launch { quiza { repo.executive(organizationId, eventId) }?.let { r -> _state.update { it.copy(executive = r) } } }
            try {
                val hub = repo.hub(eventId)
                _state.update { it.copy(load = LoadState.Idle, hub = hub) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }.also { trabajo ->
            trabajo.invokeOnCompletion { causa -> if (causa == null && _state.value.hub != null) Memoria.guardar("evento2:$eventId", _state.value) }
        }
    }

    /** Un bloque que puede faltar: su fallo no rompe la pantalla. */
    private suspend fun <T> quiza(pedir: suspend () -> T): T? = try {
        pedir()
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }
}

/** Lo que se pinta, ya leido del hub. */
private class Resumen(hub: EventHub, event: EventCard) {
    private val datos = hub.event.orEmpty()
    private val inventario = hub.inventory.orEmpty()
    val canales = hub.channels.orEmpty().sortedByDescending { channelRevenue(it) }
    val moneda = JsonMaps.str(datos, "currency").ifBlank { "MXN" }
    val ingreso = canales.sumOf { channelRevenue(it) }
    val ordenes = canales.sumOf { channelOrders(it) }
    val lugares = JsonMaps.int(inventario, "total")
    val vendidos = JsonMaps.int(inventario, "sold")
    val apartados = JsonMaps.int(inventario, "held")
    val disponibles = JsonMaps.int(inventario, "available")
    val ocupacion = JsonMaps.num(inventario, "occupancyPercent")?.let { it / 100.0 }
    val estado = JsonMaps.str(datos, "status").ifBlank { event.status }
    val titulo = JsonMaps.str(datos, "title").ifBlank { event.title }
    val fecha = formatEventDate(JsonMaps.str(datos, "startsAt").ifBlank { event.startsAt }, JsonMaps.str(datos, "timezone").ifBlank { event.timezone })
    val lugar = JsonMaps.str(JsonMaps.map(datos, "venue"), "name").ifBlank { event.venue?.name.orEmpty() }.takeIf { it.isNotBlank() }
}

private fun puntosPorDia(puntos: List<Map<String, Any?>>): List<EbtPunto> = puntos.map { p ->
    val dia = JsonMaps.str(p, "bucket")
    val valor = JsonMaps.num(p, "value") ?: 0.0
    EbtPunto(formatDayShort(dia) ?: dia, valor, formatMoneyCorto(valor))
}

/**
 * El evento en telefono, en una sola pantalla: su foto con los dias que faltan, cuanto lleva, sus favoritos y sus
 * modulos. La foto y los modulos salen de lo que ya esta en el telefono; las cifras llegan de la red y no detienen nada.
 */
@Composable
fun EventHomeScreen(
    event: EventCard,
    groups: List<ModuleGroup>,
    usuario: String,
    sinLeer: Int,
    onRefreshEvent: () -> Unit,
    onOpenModule: (String) -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val vm: EventOverviewViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id
    val visibles = remember(groups) { groups.flatMap { it.modules } }
    // El resumen es esta pantalla, y a roles y dominio se llega desde Equipo y Configuracion.
    val modulos = remember(visibles) { visibles.filter { it.key != "overview" && it.dentroDe == null } }
    val veResumen = visibles.any { it.key == "overview" }
    val conAjustes = modulos.any { it.key == "settings" }
    val barra = LocalBarra.current

    LaunchedEffect(event.id, veResumen) { if (veResumen) vm.bind(event.id, orgId, event.can("order:read")) }

    val r = remember(ui.hub, event) { ui.hub?.let { Resumen(it, event) } }
    val hito = remember(event) { hitoDe(event) }
    val hayVentas = r != null && (r.ingreso > 0 || (r.vendidos ?: 0) > 0 || r.ordenes > 0)

    val guardados by remember(usuario) { Favoritos.get(context).de(usuario, "evento") }.collectAsState()
    val deEntrada = listOf("pos", "scan", "orders", "reports", "zones", "schedule").filter { k -> modulos.any { it.key == k } }.take(2)
    val favoritos = (guardados ?: deEntrada).filter { k -> modulos.any { it.key == k } }.ifEmpty { deEntrada }
    var editando by rememberSaveable { mutableStateOf(false) }

    EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { onRefreshEvent(); if (veResumen) vm.refresh(event.id, orgId, event.can("order:read")) }) {
        val lista = rememberLazyListState()
        // Primero la foto y la venta; los modulos, un cuadro despues. Al volver ya estan, para no perder el lugar.
        var listo by rememberSaveable { mutableStateOf(false) }
        LaunchedEffect(Unit) { withFrameNanos { }; withFrameNanos { }; listo = true }
        // Antes de que la cuenta regresiva llegue a los botones.
        val limite = with(LocalDensity.current) { 56.dp.toPx() }
        val sinFoto by remember { derivedStateOf { lista.firstVisibleItemIndex > 0 || lista.firstVisibleItemScrollOffset > limite } }
        if (!sinFoto) EbtBarraDeEstadoClara()
        LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = if (barra != null) 96.dp else 0.dp)) {
            item(key = "foto") {
                Box {
                    PortadaEvento(event, hito, alto = 360.dp)
                    Hoja(Modifier.align(Alignment.BottomStart))
                }
                ConsoleSyncBar()
            }
            if (veResumen) item(key = "venta") { Venta(ui, r, event, hayVentas) { vm.refresh(event.id, orgId, event.can("order:read")) } }
            if (r?.lugares != null) item(key = "aforo") {
                val vendidos = r.vendidos ?: 0
                Ficha(
                    if (vendidos > 0) "${formatInt(vendidos)} vendidos" else "${formatInt(r.lugares)} lugares",
                    if (vendidos > 0) listOfNotNull("Quedan ${formatInt(r.disponibles)} de ${formatInt(r.lugares)}", r.apartados?.takeIf { it > 0 }?.let { "${formatInt(it)} apartados" }).joinToString(", ") else sinVentas(event),
                    onClick = null, fondo = Fondo.Negro, grande = true,
                    modifier = Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = 10.dp).fillMaxWidth().height(altoFicha() * 0.86f),
                ) { AnilloFicha(r.ocupacion ?: 0.0, r.ocupacion?.let { formatPercent(it) } ?: "—", Modifier.align(Alignment.CenterEnd).padding(end = 16.dp)) }
            }
            if (modulos.isEmpty()) item(key = "vacio") {
                EbtEmpty("Sin módulos disponibles", "Tu cuenta puede ver este evento, pero no abrir sus módulos. Pídele acceso a quien lo administra.")
            } else item(key = "favoritos") {
                Column(Modifier.padding(top = 10.dp)) {
                    MosaicoFavoritos(favoritos, alta = null) { clave, m ->
                        val modulo = modulos.first { it.key == clave }
                        // Un solo color de marca a la vista: si ya hay tarjeta de venta, vender va en claro.
                        val fondo = when { clave == "scan" -> Fondo.Escaner; clave == "pos" && !hayVentas -> Fondo.Marca; else -> Fondo.Claro }
                        Ficha(modulo.label, if (clave == "mensajes" && sinLeer > 0) "$sinLeer sin leer" else modulo.linea, { onOpenModule(clave) }, m, fondo, modulo.art)
                    }
                }
            }
            // La rueda de arriba ya abre la configuracion.
            val demas = modulos.filter { it.key !in favoritos && it.key != "settings" }
            if (listo && demas.isNotEmpty()) item(key = "modulos") {
                Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    TituloConAccion("Administrar", "Editar", { editando = true })
                    RejillaModulos(demas, mapOf("mensajes" to sinLeer), onOpenModule)
                }
            }
            if (r != null && r.canales.isNotEmpty()) item(key = "canales") { Canales(r, Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = 24.dp)) }
            item(key = "fin") {
                Column(Modifier.padding(horizontal = EbtDimens.Gutter).navigationBarsPadding().padding(bottom = 24.dp)) {
                    Puerta(ui.live)
                    if ((ui.executive?.revenue ?: 0.0) > 0) Mes(ui.executive, r?.moneda ?: "MXN")
                }
            }
        }
        // Pasada la foto, los botones van sobre fondo para no encimarse con lo que sube.
        Row(
            Modifier.fillMaxWidth().then(if (sinFoto) Modifier.background(EbtColors.Ink).lineaAbajo() else Modifier).statusBarsPadding().padding(horizontal = 12.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            EbtBotonRedondo(Icons.AutoMirrored.Outlined.ArrowBackIos, "Volver", onBack, plano = sinFoto)
            Text(
                if (sinFoto) event.title else "", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).padding(horizontal = EbtDimens.Gap),
            )
            if (conAjustes) EbtBotonRedondo(Icons.Outlined.Settings, "Configuración", { onOpenModule("settings") }, plano = sinFoto)
        }
        if (barra != null) Box(Modifier.align(Alignment.BottomCenter)) { barra() }
    }

    if (editando) HojaFavoritos(modulos, favoritos, onCerrar = { editando = false }, onGuardar = { Favoritos.get(context).guardar(usuario, "evento", it); editando = false })
}

/** Por que todavia no hay ventas, en palabras. */
private fun sinVentas(event: EventCard): String {
    val hito = hitoDe(event)
    return when {
        hito?.abreVenta == true -> "La venta abre el ${formatFechaLarga(hito.fecha, hito.evento.timezone).replaceFirstChar { it.lowercase() }}"
        event.status.equals("DRAFT", ignoreCase = true) -> "Publica el evento para empezar a vender"
        else -> "Aquí verás cada compra en cuanto llegue"
    }
}

/** La venta, si ya hay. Sin ventas la explica la ficha del aforo. */
@Composable
private fun Venta(ui: OverviewUiState, r: Resumen?, event: EventCard, hayVentas: Boolean, onRetry: () -> Unit) {
    Column(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        if (r != null) {
            if (hayVentas || r.lugares == null) VentaDelEvento(event, r, ui.ventas)
        } else if (!ui.load.loading && !ui.load.forbidden) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (ui.load.offline) "Sin conexión. La venta se actualiza al volver la red." else "No se pudo leer la venta.",
                    style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, modifier = Modifier.weight(1f),
                )
                EbtTextButton("Reintentar", onRetry)
            }
        } else if (ui.load.loading) {
            // El hueco de la tarjeta se reserva: al llegar no empuja lo demas.
            Box(Modifier.fillMaxWidth().height(126.dp).background(EbtColors.SurfaceHigh, EsquinaFicha))
        }
    }
}

/** Lo que lleva vendido. Sin ventas lo dice en palabras, y cuando abre: una fila de ceros parece una falla. */
@Composable
private fun VentaDelEvento(event: EventCard, r: Resumen, serie: List<EbtPunto>, modifier: Modifier = Modifier, oscura: Boolean = false, conDatos: Boolean = false) {
    val boletos = r.vendidos ?: 0
    if (r.ingreso > 0 || boletos > 0 || r.ordenes > 0) {
        TarjetaVenta(
            titulo = "Venta del evento",
            cifra = formatMoneyCorto(r.ingreso, r.moneda),
            puntos = serie,
            modifier = modifier,
            fuerte = if (boletos == 1) "1 boleto" else "${formatInt(boletos)} boletos",
            suave = if (r.ordenes == 1) "1 orden" else "${formatInt(r.ordenes)} órdenes",
            datos = if (conDatos && r.ordenes > 0) listOf("por orden" to formatMoneyCorto(Math.round(r.ingreso / r.ordenes).toDouble(), r.moneda)) else emptyList(),
            oscura = oscura,
        )
    } else {
        TarjetaVenta(titulo = "Venta del evento", cifra = "Aún sin ventas", puntos = emptyList(), modifier = modifier, oscura = oscura, detalle = "${sinVentas(event)}.")
    }
}

@Composable
private fun Canales(r: Resumen, modifier: Modifier) {
    Column(modifier) {
        EbtSectionHeader("Venta por canal", if (r.canales.isEmpty()) "Todavía no hay ventas" else null)
        r.canales.forEach { row ->
            EbtBarra(
                nombre = channelLabel(JsonMaps.str(row, "channel")),
                valor = formatMoneyCorto(channelRevenue(row), r.moneda),
                ratio = if (r.ingreso > 0) channelRevenue(row) / r.ingreso else 0.0,
                detalle = listOfNotNull(
                    "${formatInt(channelOrders(row))} órdenes",
                    if (r.ingreso > 0) formatPercent(channelRevenue(row) / r.ingreso) + " de la venta" else null,
                ).joinToString(" · "),
            )
        }
    }
}

@Composable
private fun Puerta(live: AccessLive?) {
    val datos = listOfNotNull(
        live?.entriesToday?.takeIf { it > 0 }?.let { Kpi("Entradas", formatInt(it)) },
        live?.exitsToday?.takeIf { it > 0 }?.let { Kpi("Salidas", formatInt(it)) },
    )
    if (datos.isEmpty()) return
    EbtCard {
        EbtSectionHeader("En la puerta hoy")
        KpiGrid(datos)
    }
}

@Composable
private fun Mes(m: ExecutiveMetrics?, moneda: String) {
    val datos = executiveKpis(m, moneda)
    if (datos.isEmpty()) return
    EbtCard {
        EbtSectionHeader("Este mes")
        KpiGrid(datos)
    }
}

/** Tableta: tablero a dos columnas, homologado con el escritorio. Los modulos estan en el menu lateral. */
@Composable
fun EventOverviewScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventOverviewViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    LaunchedEffect(event.id) { vm.bind(event.id, orgId, event.can("order:read")) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.hub != null,
        what = "el resumen de este evento",
        onRetry = { vm.refresh(event.id, orgId, event.can("order:read")) },
        modifier = Modifier.padding(padding),
    ) {
        val r = remember(ui.hub, event) { ui.hub?.let { Resumen(it, event) } }
        if (r != null) EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id, orgId, event.can("order:read")) }) {
            val lado = Modifier.padding(horizontal = EbtDimens.Gutter)
            EbtTablero(modifier = Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp), espacio = EbtDimens.Gap) {
                item(key = "cabecera") {
                    EbtPortada(
                        url = event.image, titulo = r.titulo, linea = listOfNotNull(r.fecha, r.lugar).joinToString(" · "),
                        modifier = lado, estado = eventStatusLabel(event, r.estado), tono = eventTone(event, r.estado),
                    )
                }
                item(key = "venta") { VentaDelEvento(event, r, ui.ventas, lado, conDatos = true) }
                item(key = "inventario") {
                    EbtCard(lado) {
                        EbtSectionHeader("Aforo", r.lugares?.let { "${formatInt(it)} lugares en total" })
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            EbtAnillo(r.ocupacion ?: 0.0, r.ocupacion?.let { formatPercent(it) } ?: "—")
                            Column(Modifier.weight(1f).padding(start = 20.dp)) {
                                EbtLeyenda("Vendidos", formatInt(r.vendidos), EbtColors.Grafica)
                                EbtLeyenda("Apartados", formatInt(r.apartados), EbtColors.Warning)
                                EbtLeyenda("Disponibles", formatInt(r.disponibles), EbtColors.BorderStrong)
                            }
                        }
                    }
                }
                item(key = "canales") { Canales(r, lado.lineaArriba().padding(vertical = EbtDimens.Gutter)) }
                if (ui.live?.entriesToday != null || ui.live?.exitsToday != null) item(key = "puerta") { Box(lado) { Puerta(ui.live) } }
                if (executiveKpis(ui.executive, r.moneda).isNotEmpty()) item(key = "exec") { Box(lado) { Mes(ui.executive, r.moneda) } }
            }
        }
    }
}

// --------------------------------------------------------------- lectura del hub

internal fun channelRevenue(row: Map<String, Any?>): Double =
    JsonMaps.num(JsonMaps.map(row, "_sum"), "totalAmount")
        ?: JsonMaps.num(row, "revenue", "totalAmount")
        ?: 0.0

internal fun channelOrders(row: Map<String, Any?>): Int =
    JsonMaps.int(row, "_count") ?: JsonMaps.int(JsonMaps.map(row, "_count"), "_all") ?: 0

/**
 * Los KPIs ya vienen aplanados por `parseExecutiveMetrics`. Se pinta unicamente
 * lo que traiga valor: cero KPIs inventados.
 */
private fun executiveKpis(m: ExecutiveMetrics?, currency: String): List<Kpi> {
    if (m == null) return emptyList()
    return listOfNotNull(
        m.revenue?.let { Kpi("Ingresos", formatMoneyCorto(it, currency)) },
        m.netRevenue?.let { Kpi("Ingresos netos", formatMoneyCorto(it, currency)) },
        m.avgTicket?.let { Kpi("Boleto promedio", formatMoneyCorto(it, currency)) },
        m.refunds?.let { Kpi("Reembolsos", formatMoneyCorto(it, currency), tone = EbtTone.Warning) },
    )
}
