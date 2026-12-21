package mx.experiencebt.boletos.ui.wallet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.Transferencia
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.VidrioFoto
import mx.experiencebt.boletos.ui.components.sinCortes
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.cuantoFalta
import mx.experiencebt.boletos.ui.home.diasHasta
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Instant

/** Zona, fila y lugares de una orden, tal como los dicen sus pases: lo que no viene, no se muestra. */
internal data class LugaresOrden(val zona: String?, val fila: String?, val lugares: String?) {
    val vacio: Boolean get() = zona == null && fila == null && lugares == null
}

internal fun lugaresDe(o: OrdenGuardada): LugaresOrden = lugaresDe(o.pases?.pases.orEmpty())

internal fun lugaresDe(pases: List<Pase>): LugaresOrden {
    fun distintos(f: (Pase) -> String?) = pases.mapNotNull { f(it)?.trim()?.takeIf { s -> s.isNotEmpty() } }.distinct()
    val numeros = pases.mapNotNull { it.seatNumber?.trim()?.takeIf { s -> s.isNotEmpty() } }
    return LugaresOrden(
        zona = distintos { it.section }.joinToString(", ").ifEmpty { null },
        fila = distintos { it.row }.joinToString(", ").ifEmpty { null },
        lugares = numerosEnLista(numeros),
    )
}

/** «7», «7 y 8», «7, 8 y 9», «7–12» si son muchos y seguidos. */
internal fun numerosEnLista(nums: List<String>): String? {
    if (nums.isEmpty()) return null
    val enteros = nums.map { it.toIntOrNull() }
    if (nums.size > 4 && enteros.all { it != null }) {
        val orden = enteros.filterNotNull().sorted()
        if (orden.zipWithNext().all { (a, b) -> b == a + 1 }) return "${orden.first()}–${orden.last()}"
    }
    val ordenados = if (enteros.all { it != null }) nums.sortedBy { it.toInt() } else nums
    return when (ordenados.size) {
        1 -> ordenados[0]
        else -> ordenados.dropLast(1).joinToString(", ") + " y " + ordenados.last()
    }
}

/** Fecha del evento de la orden: «sáb 20 mar 2027 · 20:00», o el rango si dura varios días. */
internal fun fechaEventoDe(o: OrdenGuardada, rango: String): String {
    val inicia = o.iniciaEn
    val variosDias = o.termina != null && rango.contains(" – ")
    return if (inicia != null && !variosDias) Fechas.diaYHora(inicia) else rango
}

/** «Faltan 89 días», «Es mañana», «Es hoy»; null si no se sabe cuándo es. */
internal fun faltanDe(o: OrdenGuardada, ahora: Instant = Instant.now()): String? {
    val inicia = o.iniciaEn ?: return null
    val dias = diasHasta(inicia, ahora)
    return when {
        dias > 1 -> "Faltan $dias días"
        dias == 1L -> "Es mañana"
        else -> "Es hoy"
    }
}

/** Próximos / Pasados: dos opciones en una cápsula, la elegida sobre una placa. */
@Composable
internal fun SegmentosBoletos(proximos: Int, pasados: Int, seleccion: Int, cambiar: (Int) -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val etiquetas = listOf("Próximos" + if (proximos > 0) " · $proximos" else "", "Pasados" + if (pasados > 0) " · $pasados" else "")
    TopeLetra(1.3f) {
        Row(
            modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(p.superficie2).padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            etiquetas.forEachIndexed { i, texto ->
                val activa = i == seleccion
                Box(
                    Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(14.dp))
                        .then(if (activa) Modifier.background(p.superficie) else Modifier)
                        .then(if (activa && p.oscuro) Modifier.border(1.dp, p.linea, RoundedCornerShape(14.dp)) else Modifier)
                        .clickable(role = Role.Tab) { cambiar(i) }
                        .semantics { selected = activa },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        texto, style = MaterialTheme.typography.labelLarge, color = if (activa) p.texto else p.apagado,
                        maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 8.dp),
                    )
                }
            }
        }
    }
}

/** «Te enviaron 1 boleto»: uno por cada envío pendiente, con «Aceptar». Nunca inventa quién lo mandó. */
@Composable
internal fun AvisoRecibido(modelo: AppModelo, t: Transferencia, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val alcance = rememberCoroutineScope()
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val vence = t.vence?.let { cuantoFalta(Instant.ofEpochMilli(it)) }?.takeIf { it != "ahora" }
    val detalle = listOfNotNull(t.evento, t.lugar, vence?.let { "vence $it" }).joinToString(" · ")
    val aceptar: () -> Unit = {
        val codigo = t.codigo
        if (codigo != null && !trabajando) {
            alcance.launch {
                trabajando = true
                error = modelo.aceptarTransferencia(codigo)
                trabajando = false
                if (error == null) modelo.avisar("Boleto agregado a Mis boletos")
            }
        }
    }
    val grande = LocalDensity.current.fontScale >= 1.4f
    Column(modifier.fillMaxWidth().superficie(22.dp).padding(Medidas.m)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(52.dp).clip(RoundedCornerShape(16.dp)).background(p.superficie2), contentAlignment = Alignment.Center) {
                Icono3D(Modulo.Enviar, lado = 40.dp)
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text("Te enviaron 1 boleto", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.semantics { heading() })
                Text(detalle, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
            if (!grande) {
                Spacer(Modifier.width(Medidas.s))
                BotonPrimario("Aceptar", onClick = aceptar, cargando = trabajando)
            }
        }
        if (grande) {
            Spacer(Modifier.height(Medidas.m))
            BotonPrimario("Aceptar", onClick = aceptar, cargando = trabajando, modifier = Modifier.fillMaxWidth())
        }
        error?.let {
            Text(
                it, style = MaterialTheme.typography.bodyMedium, color = p.error,
                modifier = Modifier.padding(top = Medidas.s).semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
    }
}

/**
 * El próximo evento pagado: foto grande con «Faltan N días» y el nombre encima, zona, fila y lugares (solo los que
 * dicen los pases) y el primario «Abrir QR». El menú «…» conserva los detalles de la compra y copiar el folio.
 */
@Composable
internal fun TarjetaGrande(o: OrdenGuardada, abrir: () -> Unit, detalles: () -> Unit, copiarFolio: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(28.dp)
    val lugares = lugaresDe(o)
    val faltan = faltanDe(o)
    val fecha = fechaEventoDe(o, fechasPase(o))
    var menu by remember { mutableStateOf(false) }
    // Un cartel con letras no aguanta texto encima: el nombre baja a la tarjeta. Foto o color de marca, sí.
    val cli = LocalClienteApp.current
    val titularSobre = !(o.host == cli.host && cli.portada != null) || cli.portadaEsFoto
    Column(
        modifier.fillMaxWidth()
            .shadow(if (p.oscuro) 0.dp else 14.dp, forma, clip = false, ambientColor = Color.Black.copy(alpha = 0.06f), spotColor = Color.Black.copy(alpha = 0.16f))
            .clip(forma).background(p.superficie)
            .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
            .clickable(onClickLabel = "Abrir el código QR", onClick = abrir),
    ) {
        Box(Modifier.fillMaxWidth().heightIn(min = if (titularSobre) 200.dp else 172.dp)) {
            FondoEvento(o, Modifier.matchParentSize())
            Box(
                Modifier.matchParentSize().background(
                    Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.28f), Color.Transparent, Color.Black.copy(alpha = 0.82f))),
                ),
            )
            TopeLetra(1.3f) {
                Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 6.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (faltan != null) {
                        Text(
                            faltan, style = MaterialTheme.typography.labelLarge, color = Color.White,
                            modifier = Modifier.clip(CircleShape).background(VidrioFoto).padding(horizontal = 12.dp, vertical = 7.dp),
                        )
                    }
                    Spacer(Modifier.weight(1f))
                    if (!o.recibida) Box {
                        Box(
                            Modifier.size(48.dp).clickable(role = Role.Button, onClickLabel = "Más opciones de esta compra") { menu = true },
                            contentAlignment = Alignment.Center,
                        ) {
                            Box(Modifier.size(40.dp).clip(CircleShape).background(VidrioFoto), contentAlignment = Alignment.Center) {
                                Icon(Icons.Outlined.MoreVert, null, tint = Color.White, modifier = Modifier.size(22.dp))
                            }
                        }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = p.superficie) {
                            DropdownMenuItem(
                                text = { Text("Detalles de la compra", color = p.texto) },
                                leadingIcon = { Icon(Icons.Outlined.Receipt, null, tint = p.texto) },
                                onClick = { menu = false; detalles() },
                            )
                            DropdownMenuItem(
                                text = { Text("Copiar folio", color = p.texto) },
                                leadingIcon = { Icon(Icons.Outlined.ContentCopy, null, tint = p.texto) },
                                onClick = { menu = false; copiarFolio() },
                            )
                        }
                    }
                }
            }
            if (titularSobre) {
                Column(Modifier.align(Alignment.BottomStart).padding(start = 18.dp, end = 18.dp, bottom = 16.dp)) {
                    Text(
                        o.titulo, style = MaterialTheme.typography.headlineMedium, color = Color.White, maxLines = 3,
                        overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() },
                    )
                    if (fecha.isNotBlank()) {
                        Text(fechaSinRomper(fecha), style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.92f))
                    }
                }
            }
        }
        Column(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 18.dp)) {
            if (!titularSobre) {
                Text(o.titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
                if (fecha.isNotBlank()) Text(fechaSinRomper(fecha), style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                Spacer(Modifier.height(12.dp))
            }
            val datos = buildList {
                lugares.zona?.let { add("Zona" to it) }
                lugares.fila?.let { add("Fila" to it) }
                lugares.lugares?.let { add((if (it.contains(" y ") || it.contains(',') || it.contains('–')) "Lugares" else "Lugar") to it) }
            }
            if (datos.isNotEmpty()) {
                DatosEnFila(datos)
            } else if (o.pagada && o.accesos > 0) {
                Text(
                    if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos",
                    style = MaterialTheme.typography.titleMedium, color = p.texto,
                )
            }
            Spacer(Modifier.height(14.dp))
            BotonPrimario(
                if (o.qrListo) "Abrir QR" else "Abrir boleto", onClick = abrir,
                icono = Icons.Outlined.QrCode2, modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/** Etiqueta pequeña y dato debajo, en columnas; con letra grande, una fila por dato. */
@Composable
internal fun DatosEnFila(datos: List<Pair<String, String>>, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val grande = LocalDensity.current.fontScale >= 1.4f
    if (grande) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            datos.forEach { (t, v) ->
                Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, verticalAlignment = Alignment.CenterVertically) {
                    Etiqueta(t, Modifier.weight(1f))
                    Text(v, style = MaterialTheme.typography.titleMedium, color = p.texto, textAlign = TextAlign.End, modifier = Modifier.weight(1.4f))
                }
            }
        }
    } else {
        Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
            datos.forEach { (t, v) ->
                Column(Modifier.weight(1f).semantics(mergeDescendants = true) { }) {
                    Etiqueta(t)
                    Text(v, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/** Los demás eventos: foto chica, nombre, fecha y boletos, y el botón redondo del QR (o el estado si aún no hay QR). */
@Composable
internal fun FilaCompacta(o: OrdenGuardada, abrir: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val fecha = o.iniciaEn?.let { Fechas.diaCorto(it) + " · " + Fechas.hora(it) }
    val boletos = if (o.pagada && o.accesos > 0) (if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos") else null
    val subtitulo = listOfNotNull(fecha, boletos).joinToString(" · ").ifBlank { fechasPase(o) }
    TopeLetra(1.3f) {
        Row(
            modifier.fillMaxWidth().superficie(22.dp).clip(RoundedCornerShape(22.dp))
                .clickable(onClickLabel = "Abrir el boleto", onClick = abrir)
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FondoEvento(o, Modifier.size(60.dp).clip(RoundedCornerShape(16.dp)))
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text(o.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (subtitulo.isNotBlank()) Text(fechaSinRomper(subtitulo), style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            }
            Spacer(Modifier.width(Medidas.s))
            if (o.qrListo) {
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(p.superficie2).clearAndSetSemantics { contentDescription = "Abrir el código QR" },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Outlined.QrCode2, null, tint = p.texto, modifier = Modifier.size(24.dp)) }
            } else {
                PastillaSituacion(o)
            }
        }
    }
}
