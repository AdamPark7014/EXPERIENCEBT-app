package mx.experiencebt.mobile.ui.platform

import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtFotoEvento
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.util.diaRelativo
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.parseInstant
import mx.experiencebt.mobile.ui.util.folio
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.CifraAjustada
import mx.experiencebt.mobile.ui.components.tarjetaEbt
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.Dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect

/*
 * Las ordenes, igual en la consola y dentro de un evento: cuanto se cobro, como terminaron y, por dia, quien compro.
 * Espejo de `ListaOrdenes.swift`.
 */

/** Se cobro y se devolvio: cuenta con las pagadas, pero su sello no puede ser una palomita verde. */
private fun devuelta(status: String?) = status.equals("REFUNDED", ignoreCase = true)

/** Como termino: palomita, reloj, cruz o la flecha de lo devuelto, en su color. */
@Composable
internal fun SelloCierre(cierre: CierreCompra, modifier: Modifier = Modifier, lado: Dp = 20.dp, descripcion: String? = null, devuelta: Boolean = false) {
    Box(modifier.size(lado).background(if (devuelta) Color(0xFF6B7280) else cierre.color, CircleShape), contentAlignment = Alignment.Center) {
        Icon(if (devuelta) Icons.AutoMirrored.Outlined.Undo else cierre.icono, contentDescription = descripcion, tint = if (cierre == CierreCompra.SinTerminar) Color.Black else Color.White, modifier = Modifier.size(lado * 0.7f))
    }
}

private val VeloOrden = Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.08f), 0.42f to Color.Black.copy(alpha = 0.5f), 1f to Color.Black.copy(alpha = 0.86f))

/** Lo primero de una orden: de que evento es, como quedo y cuanto fue. */
@Composable
internal fun CabeceraOrden(foto: String?, evento: String, publicId: String, status: String?, createdAt: String?, total: String, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().heightIn(min = 250.dp).clip(RoundedCornerShape(22.dp))) {
        EbtFotoEvento(foto, Modifier.matchParentSize(), evento, 96.sp)
        Box(Modifier.matchParentSize().background(VeloOrden))
        Column(Modifier.align(Alignment.BottomStart).padding(start = 18.dp, end = 18.dp, bottom = 18.dp, top = 88.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                SelloCierre(CierreCompra.de(status), lado = 26.dp, devuelta = devuelta(status))
                Text(CierreCompra.frase(status, createdAt, 1), style = MaterialTheme.typography.titleSmall, color = Color.White, modifier = Modifier.padding(start = 8.dp))
            }
            CifraAjustada(total)
            Text(evento, style = MaterialTheme.typography.titleMedium, color = Color.White)
            Text("Folio ${folio(publicId)}", style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f))
        }
    }
}

private const val MIN_BUSCAR = 3

/** Lo que encontro el servidor para un texto. */
private class Halladas(val texto: String, val filas: List<OrderRowView>, val fallo: Boolean = false)

/** Los intentos seguidos de la misma persona, en el mismo evento y con el mismo final, son un renglon. */
private class DiaDeOrdenes(val id: String, val titulo: String) {
    var cobrado = 0.0
    val grupos = mutableListOf<MutableList<OrderRowView>>()
}

private fun comprador(o: OrderRowView) = o.buyerName ?: o.buyerEmail ?: "Sin datos del comprador"

private fun OrderRowView.cobrada() = status.equals("COMPLETED", ignoreCase = true)

private fun porDia(filas: List<OrderRowView>): List<DiaDeOrdenes> {
    val dias = mutableListOf<DiaDeOrdenes>()
    filas.forEach { fila ->
        val titulo = parseInstant(fila.createdAt)?.let { diaRelativo(it) } ?: "Sin fecha"
        if (dias.lastOrNull()?.titulo != titulo) dias += DiaDeOrdenes("$titulo-${fila.id}", titulo)
        val dia = dias.last()
        if (fila.cobrada()) dia.cobrado += fila.total ?: 0.0
        val previo = dia.grupos.lastOrNull()?.first()
        val repite = previo != null && CierreCompra.de(fila.status) != CierreCompra.Pagada && previo.status == fila.status &&
            previo.eventId == fila.eventId && comprador(previo) == comprador(fila)
        if (repite) dia.grupos.last() += fila else dia.grupos += mutableListOf(fila)
    }
    return dias
}

@Composable
internal fun ListaOrdenes(
    filas: List<OrderRowView>,
    /** Quedan ordenes sin traer: la suma es solo de las que se ven. */
    hayMas: Boolean,
    onAbrir: (String) -> Unit,
    modifier: Modifier = Modifier,
    fotos: Map<String, String?> = emptyMap(),
    /** Dentro de un evento, su nombre sobra en cada renglon. */
    conEvento: Boolean = true,
    cargando: Boolean = false,
    error: String? = null,
    onMas: () -> Unit,
    /** Busca en todas las compras, tambien las que no se han traido. */
    buscarEnTodas: suspend (String) -> List<OrderRowView>,
) {
    var query by rememberSaveable { mutableStateOf("") }
    var filtro by rememberSaveable { mutableStateOf<CierreCompra?>(null) }
    var abiertos by remember { mutableStateOf(emptySet<String>()) }
    // Lo que se busco desde «Módulos» llega ya escrito.
    LaunchedEffect(Unit) { if (conEvento) PlatformScope.tomarBusqueda()?.let { query = it } }
    val needle = query.trim().lowercase()
    var halladas by remember { mutableStateOf<Halladas?>(null) }
    val buscar by rememberUpdatedState(buscarEnTodas)
    LaunchedEffect(needle, filas) {
        if (needle.length < MIN_BUSCAR) return@LaunchedEffect
        delay(350)
        halladas = attempt { buscar(needle) }.fold({ Halladas(needle, it) }, { Halladas(needle, emptyList(), fallo = true) })
    }
    val deTodas = halladas?.takeIf { it.texto == needle }
    val buscando = needle.length >= MIN_BUSCAR && deTodas == null
    val dias = remember(filas, needle, filtro, deTodas) {
        val aqui = filas.filter { o -> needle.isEmpty() || listOf(o.publicId, o.buyerName, o.buyerEmail, o.eventTitle).any { it?.lowercase()?.contains(needle) == true } }
        val juntas = if (deTodas == null) aqui else (aqui + deTodas.filas).distinctBy { it.id }.sortedByDescending { parseInstant(it.createdAt) }
        porDia(juntas.filter { filtro == null || CierreCompra.de(it.status) == filtro })
    }
    val resumen = remember(filas) { ResumenCompras(filas.groupingBy { CierreCompra.de(it.status) }.eachCount()) }

    LazyColumn(modifier.columna(), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp)) {
        item(key = "cobrado") { Cobrado(filas, hayMas, resumen) }
        item(key = "filtros") {
            Row(
                Modifier.fillMaxWidth().padding(top = 10.dp).horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
            ) {
                EbtFilterChip("Todas ${formatInt(resumen.total)}", filtro == null, { filtro = null })
                resumen.presentes.forEach { c -> EbtFilterChip("${c.filtro} ${formatInt(resumen.cuenta(c))}", filtro == c, { filtro = c }) }
            }
        }
        item(key = "buscar") {
            EbtTextField(
                value = query,
                onValueChange = { query = it },
                label = if (conEvento) "Buscar por comprador, evento o folio" else "Buscar por comprador, correo o folio",
                modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
            )
        }
        if (buscando || deTodas?.fallo == true) item(key = "buscando") {
            Text(
                if (buscando) "Buscando en todas las compras…" else "Solo se buscó entre las que ya se ven: no hubo conexión con el resto.",
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 4.dp),
            )
        }
        if (dias.isEmpty() && !buscando) item(key = "nada") {
            EbtEmpty(
                "Sin resultados",
                if (query.isBlank()) "No hay compras así entre las que se ven." else "Ninguna orden coincide con «$query».",
                "Ver todas", { query = ""; filtro = null },
            )
        }
        dias.forEach { dia ->
            item(key = dia.id) { EncabezadoDia(dia.titulo, dia.cobrado) }
            dia.grupos.forEach { grupo ->
                val clave = grupo.first().id
                item(key = clave) {
                    RenglonOrden(grupo, fotos[grupo.first().eventId], conEvento, clave in abiertos) {
                        if (grupo.size == 1) onAbrir(clave) else abiertos = if (clave in abiertos) abiertos - clave else abiertos + clave
                    }
                }
                if (grupo.size > 1 && clave in abiertos) items(grupo, key = { "intento-${it.id}" }) { Intento(it) { onAbrir(it.id) } }
            }
        }
        if (error != null) item(key = "error") {
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger, modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall))
        }
        if (hayMas && needle.isEmpty()) item(key = "mas") {
            EbtSecondaryButton(
                if (cargando) "Cargando…" else "Cargar más", onMas,
                Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                enabled = !cargando,
            )
        }
    }
}

/** Suma lo que esta en la lista; si hay mas paginas, lo dice. */
@Composable
private fun Cobrado(filas: List<OrderRowView>, hayMas: Boolean, resumen: ResumenCompras) {
    val cobrado = remember(filas) { filas.filter { it.cobrada() }.sumOf { it.total ?: 0.0 } }
    val tenue = Color.White.copy(alpha = 0.75f)
    Column(
        Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth().tarjetaEbt(oscura = true).padding(18.dp),
    ) {
        Row {
            Column(Modifier.weight(1f)) {
                Text(if (hayMas) "Cobrado en las últimas ${filas.size}" else "Cobrado", style = MaterialTheme.typography.bodySmall, color = tenue)
                CifraAjustada(formatMoneyCorto(cobrado))
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("Se pagaron", style = MaterialTheme.typography.bodySmall, color = tenue)
                Text("${formatInt(resumen.cuenta(CierreCompra.Pagada))} de ${formatInt(resumen.total)}", style = MaterialTheme.typography.titleMedium, color = Color.White)
            }
        }
        BarraCompras(resumen, Modifier.padding(top = 12.dp), 10.dp)
    }
}

@Composable
private fun EncabezadoDia(titulo: String, cobrado: Double) {
    Row(
        Modifier.fillMaxWidth().padding(top = 18.dp).lineaAbajo(margen = EbtDimens.Gutter).padding(horizontal = EbtDimens.Gutter, vertical = 6.dp).semantics { heading() },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(titulo, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 19.sp), color = EbtColors.Paper, modifier = Modifier.weight(1f))
        Text(
            if (cobrado > 0) "${formatMoneyCorto(cobrado)} cobrado" else "Nada cobrado",
            style = if (cobrado > 0) MaterialTheme.typography.labelMedium else MaterialTheme.typography.bodySmall,
            color = if (cobrado > 0) EbtColors.Success else EbtColors.Muted,
        )
    }
}

private val EnGris = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })

@Composable
private fun RenglonOrden(grupo: List<OrderRowView>, foto: String?, conEvento: Boolean, abierto: Boolean, onClick: () -> Unit) {
    val orden = grupo.first()
    val cierre = CierreCompra.de(orden.status)
    val pagada = cierre == CierreCompra.Pagada
    val varias = grupo.size > 1
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(58.dp)) {
            EbtFotoEvento(foto, Modifier.size(52.dp).clip(RoundedCornerShape(13.dp)).alpha(if (pagada) 1f else 0.7f), orden.eventTitle.orEmpty(), filtro = if (pagada) null else EnGris)
            SelloCierre(cierre, Modifier.align(Alignment.BottomEnd).background(EbtColors.Ink, CircleShape).padding(2.dp), descripcion = if (varias) null else "Folio ${folio(orden.publicId)}", devuelta = devuelta(orden.status))
        }
        Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
            Text(comprador(orden), style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(CierreCompra.frase(orden.status, orden.createdAt, grupo.size), formatTime(orden.createdAt).takeIf { !varias }).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
            )
            if (conEvento) orden.eventTitle?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                formatMoneyCorto(orden.total, orden.currency),
                style = if (pagada) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium,
                color = if (pagada) EbtColors.Paper else EbtColors.Muted,
            )
            if (varias) {
                Icon(if (abierto) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, contentDescription = if (abierto) "Ocultar intentos" else "Ver cada intento", tint = EbtColors.Faint)
            } else {
                Text(channelLabel(orden.channel), style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted)
            }
        }
    }
}

@Composable
private fun Intento(orden: OrderRowView, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(role = Role.Button, onClick = onClick).padding(start = EbtDimens.Gutter + 70.dp, end = EbtDimens.Gutter),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(listOfNotNull(formatTime(orden.createdAt), folio(orden.publicId)).joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
        Text(formatMoneyCorto(orden.total, orden.currency), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
    }
}
