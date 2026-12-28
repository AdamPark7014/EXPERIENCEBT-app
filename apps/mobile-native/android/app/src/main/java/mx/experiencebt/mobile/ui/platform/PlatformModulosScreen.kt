package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.catalog.ModuleCatalog
import mx.experiencebt.mobile.catalog.ModuleDef
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.session.Favoritos
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.modulos.BarrasFicha
import mx.experiencebt.mobile.ui.modulos.BuscadorVidrio
import mx.experiencebt.mobile.ui.modulos.EncabezadoCompacto
import mx.experiencebt.mobile.ui.modulos.Ficha
import mx.experiencebt.mobile.ui.modulos.FichaProximos
import mx.experiencebt.mobile.ui.modulos.Fondo
import mx.experiencebt.mobile.ui.modulos.HojaFavoritos
import mx.experiencebt.mobile.ui.modulos.MosaicoFavoritos
import mx.experiencebt.mobile.ui.modulos.PortadaModulos
import mx.experiencebt.mobile.ui.modulos.RejillaModulos
import mx.experiencebt.mobile.ui.modulos.TituloConAccion
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMes
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import java.text.Normalizer

private val DE_ENTRADA = listOf("events", "accounting", "orders")

private fun plano(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}"), "")

/** Todo lo que ExperienceBT administra: buscar, los favoritos con sus datos y los demas modulos. */
@Composable
fun PlatformModulosScreen(
    vm: PlatformHomeViewModel,
    onOpen: (String) -> Unit,
    onOpenEvent: (String) -> Unit,
    onOpenClient: (String) -> Unit,
    onNewEvent: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val state by vm.state.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    LaunchedEffect(orgId) { vm.load(orgId) }

    val eventos = boot?.events.orEmpty()
    val hitos = remember(eventos, orgId) { proximosHitos(eventos, orgId) }
    val modulos = remember { ModuleCatalog.platformGroups.flatMap { it.modules }.filter { it.key != "home" } }
    val usuario = boot?.user?.id
    val guardados by remember(usuario) { Favoritos.get(context).de(usuario, "plataforma") }.collectAsState()
    val favoritos = (guardados ?: DE_ENTRADA).filter { k -> modulos.any { it.key == k } }.ifEmpty { DE_ENTRADA }

    var buscado by rememberSaveable { mutableStateOf("") }
    var editando by rememberSaveable { mutableStateOf(false) }
    val lista = rememberLazyListState()
    val sobreFoto by remember { derivedStateOf { lista.firstVisibleItemIndex == 0 && lista.firstVisibleItemScrollOffset < 260 } }
    if (sobreFoto) EbtBarraDeEstadoClara()
    val enVentas: () -> Unit = { PlatformScope.buscarVenta(buscado.trim()); buscado = ""; onOpen("orders") }

    EbtModuleScaffold(title = "Módulos", showBack = false, sinEncabezado = true) { padding ->
        EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
            LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 24.dp)) {
                item(key = "portada") {
                    PortadaModulos("Módulos", hitos.firstOrNull()?.evento) {
                        BuscadorVidrio(buscado, { buscado = it }, "Módulo, evento, cliente o folio", onBuscar = { if (buscado.isNotBlank()) enVentas() })
                    }
                }
                val q = plano(buscado.trim())
                if (q.isNotEmpty()) {
                    val deModulos = modulos.filter { plano(it.label + " " + it.linea).contains(q) }
                    val deEventos = eventos.filter { plano(it.title + " " + it.venue?.name.orEmpty() + " " + it.organization.name).contains(q) }.take(12)
                    val deClientes = orgs.filter { plano(it.name).contains(q) }.take(8)
                    if (deModulos.isNotEmpty()) item(key = "r-modulos") { RejillaModulos(deModulos, onAbrir = onOpen) }
                    if (deEventos.isNotEmpty()) {
                        item(key = "r-eventos") { TituloSeccion("Eventos", Modifier.padding(top = 14.dp)) }
                        items(deEventos, key = { "e-" + it.id }) { e ->
                            EbtRow(title = e.title, foto = e.image.orEmpty(), subtitle = listOfNotNull(formatEventDate(e.startsAt, e.timezone), e.organization.name).joinToString(" · "), onClick = { onOpenEvent(e.id) })
                        }
                    }
                    if (deClientes.isNotEmpty()) {
                        item(key = "r-clientes") { TituloSeccion("Clientes", Modifier.padding(top = 14.dp)) }
                        items(deClientes, key = { "c-" + it.id }) { c -> EbtRow(title = c.name, avatar = c.name, onClick = { onOpenClient(c.id) }) }
                    }
                    item(key = "r-ventas") {
                        if (deModulos.isEmpty() && deEventos.isEmpty() && deClientes.isEmpty()) EbtEmpty("Nada con ese nombre", "Puede ser un folio, un comprador o un correo.", "Buscar en Ventas", enVentas)
                        else EbtRow(title = "Buscar «${buscado.trim()}» en Ventas", subtitle = "Folio, comprador o correo", icon = mx.experiencebt.mobile.ui.components.EbtIconos.Ordenes, onClick = enVentas)
                    }
                    return@LazyColumn
                }
                item(key = "favoritos") {
                    Column(Modifier.columna()) {
                        TituloConAccion("Favoritos", "Editar", { editando = true }, Modifier.padding(bottom = 4.dp))
                        MosaicoFavoritos(favoritos, alta = "events".takeIf { hitos.isNotEmpty() }) { clave, m ->
                            if (clave == "events" && hitos.isNotEmpty()) FichaProximos(hitos, onOpenEvent, m)
                            else FichaDeModulo(modulos.first { it.key == clave }, state, m) { onOpen(clave) }
                        }
                    }
                }
                item(key = "todos") {
                    Column(Modifier.columna().padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        TituloSeccion("Todos")
                        // Los favoritos ya estan arriba; los eventos si se repiten: su ficha abre uno, no la lista.
                        val demas = modulos.filter { it.key !in favoritos || it.key == "events" } + NUEVO_EVENTO
                        RejillaModulos(demas) { if (it == NUEVO_EVENTO.key) onNewEvent() else onOpen(it) }
                    }
                }
            }
            EncabezadoCompacto(!sobreFoto, "Módulos")
        }
    }

    if (editando) HojaFavoritos(modulos, favoritos, onCerrar = { editando = false }, onGuardar = { Favoritos.get(context).guardar(usuario, "plataforma", it); editando = false })
}

private val NUEVO_EVENTO = ModuleDef("nuevo-evento", "Nuevo evento", mx.experiencebt.mobile.ui.components.EbtIconos.Eventos, art = mx.experiencebt.mobile.R.drawable.mod_calendario)

@Composable
private fun FichaDeModulo(m: ModuleDef, state: PlatformHomeUiState, modifier: Modifier, onClick: () -> Unit) {
    val mes = state.executive?.revenue
    val compras = state.compras?.takeIf { it.total > 0 }
    when {
        m.key == "accounting" && mes != null -> Ficha(m.label, "${formatMoneyCorto(mes)} en ${formatMes()}", onClick, modifier, Fondo.Marca) {
            if (state.dias.size > 1) BarrasFicha(state.dias.takeLast(14).map { it.valor }, Modifier.padding(start = 15.dp, end = 15.dp, top = 16.dp))
        }
        m.key == "orders" && compras != null -> Ficha(m.label, "${formatInt(compras.cuenta(CierreCompra.Pagada))} de ${formatInt(compras.total)} se pagaron", onClick, modifier, Fondo.Negro) {
            BarraCompras(compras, Modifier.padding(start = 15.dp, end = 15.dp, top = 20.dp), alto = 10.dp)
        }
        else -> Ficha(m.label, m.linea, onClick, modifier, art = m.art)
    }
}
