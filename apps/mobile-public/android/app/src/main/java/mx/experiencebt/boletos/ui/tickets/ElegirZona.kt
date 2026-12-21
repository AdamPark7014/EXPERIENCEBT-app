package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.selection.selectable
import androidx.compose.material.icons.automirrored.outlined.RotateLeft
import androidx.compose.material.icons.automirrored.outlined.RotateRight
import androidx.compose.material.icons.outlined.EventSeat
import androidx.compose.material.icons.outlined.ZoomOutMap
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import org.json.JSONObject
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.data.TipoZona
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.Inter

/**
 * «Elige tu zona»: el recinto en 3D (el mismo de la tienda) o en plano, y debajo la lista, que es la vía principal del
 * lector de pantalla. Tocar una zona sienta la cámara ahí y abre su cantidad en el mismo renglón: sin hojas encima.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ElegirZona(
    mapa: MapaZonas,
    crudo: JSONObject?,
    ofertas: List<Oferta>,
    nombre: String?,
    /** Arte del evento para la pantalla del escenario. */
    cartel: String?,
    elegida: String?,
    cantidad: Int,
    maximo: (ZonaVenta) -> Int,
    butacas: List<Butaca>,
    cambiar: (ZonaVenta, Int) -> Unit,
    cargarButacas: suspend (String) -> Result<List<Butaca>>,
    elegirButacas: (ZonaVenta, List<Butaca>) -> Unit,
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    val control = remember { ControlRecinto() }
    var plano by rememberSaveable { mutableStateOf(false) }
    // Desde dónde está sentada la cámara (oferta); null = la sala completa.
    var desde by rememberSaveable { mutableStateOf(elegida) }
    var eligiendo by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla == "comprar-lugares") }
    val sin3d = crudo == null || control.estado == ControlRecinto.Estado.FALLA
    val enPlano = plano || sin3d
    val zona = mapa.zonas.firstOrNull { it.ofertaId == elegida }
    val lugar = butacas.firstOrNull()?.mapaId

    LaunchedEffect(control.estado, desde, lugar, enPlano) {
        if (control.estado == ControlRecinto.Estado.LISTO) control.ver(desde, lugar.takeIf { desde == elegida })
    }
    val elegir: (ZonaVenta) -> Unit = { z ->
        Hapticos.seleccion(vista)
        desde = z.ofertaId
        if (z.ofertaId != elegida) cambiar(z, 1)
    }

    Column {
        FlowRow(
            Modifier.fillMaxWidth().padding(bottom = Medidas.m),
            horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(Medidas.s),
        ) {
            Text(
                "Elige tu zona", style = MaterialTheme.typography.titleLarge, color = p.texto,
                modifier = Modifier.align(Alignment.CenterVertically).semantics { heading() },
            )
            if (!sin3d) Selector3D(plano) { plano = it }
        }
        // En teléfonos chicos la escena se queda en 40 % del alto: abajo deben verse las zonas y su precio sin deslizar.
        val pantalla = LocalConfiguration.current
        val alto = minOf(pantalla.screenWidthDp / 1.05f, pantalla.screenHeightDp * 0.40f).dp
        val marco = Modifier.fillMaxWidth().height(alto).clip(RoundedCornerShape(Medidas.radioTarjeta))
        if (enPlano) {
            PlanoZonas(mapa, elegida, elegir, marco.background(p.superficie))
        } else {
            Box(marco.background(Color(0xFF0B0B0C)), contentAlignment = Alignment.Center) {
                Recinto3D(
                    crudo!!, ofertas, hexDe(p.acento), nombre, cartel, control,
                    alZona = { id -> mapa.zonas.firstOrNull { it.ofertaId == id && !it.agotada }?.let(elegir) },
                    modifier = Modifier.fillMaxSize(),
                )
                if (control.estado == ControlRecinto.Estado.CARGANDO) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator(color = Color.White, strokeWidth = 2.5.dp)
                        Spacer(Modifier.height(Medidas.m))
                        Text("Preparando el recinto", style = MaterialTheme.typography.bodyMedium, color = Color.White)
                    }
                }
            }
        }
        // Los controles van debajo de la escena, nunca encima.
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
            val sentado = desde != null && !enPlano
            Text(
                when {
                    enPlano -> "Pellizca para acercar"
                    lugar != null && desde == elegida -> "Así se ve desde tu lugar"
                    sentado -> "Así se ve desde ${mapa.zonas.firstOrNull { it.ofertaId == desde }?.nombre}"
                    else -> "Toca una zona para ver desde ahí"
                },
                style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                modifier = Modifier.weight(1f).padding(end = Medidas.s).semantics { liveRegion = LiveRegionMode.Polite },
            )
            if (sentado) {
                BotonTexto("Ver todo", onClick = { desde = null }, icono = Icons.Outlined.ZoomOutMap)
            } else if (!enPlano) {
                Mando(Icons.AutoMirrored.Outlined.RotateLeft, "Girar a la izquierda") { control.girar(-1) }
                Mando(Icons.AutoMirrored.Outlined.RotateRight, "Girar a la derecha") { control.girar(1) }
                Mando(Icons.Outlined.Add, "Acercar") { control.acercar(0.75) }
                Mando(Icons.Outlined.Remove, "Alejar") { control.acercar(1.35) }
            }
        }
        Spacer(Modifier.height(Medidas.s))
        Grupo(pie = "Precio por boleto. El total con cargos lo ves antes de pagar.") {
            mapa.lista.forEachIndexed { i, z ->
                if (i > 0) Divisor(sangria = Medidas.l + 16.dp + Medidas.m)
                RenglonZona(z, z.ofertaId == elegida) { elegir(z) }
                if (z.ofertaId == elegida && !z.agotada) {
                    DetalleZona(
                        z, cantidad, maximo(z), butacas, cambiar = { cambiar(z, it) },
                        elegirLugares = { eligiendo = true }.takeIf { z.tipo == TipoZona.SENTADO },
                    )
                }
            }
        }
    }

    if (eligiendo && zona != null) {
        ElegirLugares(
            zona, mapa, maximo(zona), butacas, cargar = { cargarButacas(zona.ofertaId) },
            listo = { l ->
                eligiendo = false
                desde = zona.ofertaId
                elegirButacas(zona, l)
            },
            cerrar = { eligiendo = false },
        )
    }
}

private fun hexDe(c: Color): String = "#%06X".format(c.toArgb() and 0xFFFFFF)

@Composable
private fun Mando(icono: ImageVector, etiqueta: String, accion: () -> Unit) {
    IconButton(onClick = accion, modifier = Modifier.size(48.dp)) { Icon(icono, contentDescription = etiqueta, tint = LocalPaleta.current.texto) }
}

@Composable
private fun Selector3D(plano: Boolean, elegir: (Boolean) -> Unit) {
    val p = LocalPaleta.current
    Row(Modifier.clip(CircleShape).background(p.superficie2).padding(4.dp)) {
        listOf(false to "3D", true to "Plano").forEach { (v, t) ->
            val activo = v == plano
            Box(
                Modifier.heightIn(min = 40.dp).widthIn(min = 64.dp).clip(CircleShape)
                    .background(if (activo) p.superficie else Color.Transparent)
                    .selectable(activo, role = Role.Tab) { elegir(v) }
                    .padding(horizontal = Medidas.l),
                contentAlignment = Alignment.Center,
            ) { Text(t, style = MaterialTheme.typography.labelLarge, color = if (activo) p.texto else p.apagado) }
        }
    }
}

/** Cantidad y lugares de la zona elegida, dentro de su renglón. */
@Composable
private fun DetalleZona(
    z: ZonaVenta,
    cantidad: Int,
    maximo: Int,
    butacas: List<Butaca>,
    cambiar: (Int) -> Unit,
    elegirLugares: (() -> Unit)?,
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    Column(Modifier.fillMaxWidth().padding(start = Medidas.l, end = Medidas.l, bottom = Medidas.l)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Boletos", style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f))
            Paso(Icons.Outlined.Remove, "Quitar un boleto de ${z.nombre}", cantidad > 0) {
                Hapticos.seleccion(vista)
                cambiar(cantidad - 1)
            }
            Text(
                "$cantidad", style = MaterialTheme.typography.titleLarge, color = p.texto, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 44.dp).semantics {
                    liveRegion = LiveRegionMode.Polite
                    contentDescription = if (cantidad == 1) "1 boleto" else "$cantidad boletos"
                },
            )
            Paso(Icons.Outlined.Add, "Agregar un boleto de ${z.nombre}", cantidad < maximo) {
                Hapticos.seleccion(vista)
                cambiar(cantidad + 1)
            }
        }
        if (elegirLugares != null) {
            Spacer(Modifier.height(Medidas.m))
            Text(
                if (butacas.isEmpty()) "Te damos los mejores lugares juntos." else butacas.joinToString("   ") { it.nombre },
                style = MaterialTheme.typography.bodyMedium, color = if (butacas.isEmpty()) p.apagado else p.texto,
            )
            Spacer(Modifier.height(Medidas.s))
            BotonTonal(
                if (butacas.isEmpty()) "Elegir mis lugares" else "Cambiar lugares", onClick = elegirLugares,
                icono = Icons.Outlined.EventSeat, modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun Paso(icono: ImageVector, etiqueta: String, activo: Boolean, accion: () -> Unit) {
    val p = LocalPaleta.current
    FilledIconButton(
        onClick = accion, enabled = activo, modifier = Modifier.size(48.dp),
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = p.superficie2, contentColor = p.texto,
            disabledContainerColor = p.superficie2, disabledContentColor = p.apagado.copy(alpha = 0.5f),
        ),
    ) { Icon(icono, contentDescription = etiqueta) }
}

/** Renglón de la lista: «VIP · $1,200 · Quedan 34». */
fun renglonZona(z: ZonaVenta): String = buildString {
    append(z.nombre).append(" · ").append(pesos(z.precio))
    when {
        z.agotada -> append(" · Agotado")
        z.quedanPocos -> append(" · Quedan ${z.restantes}")
    }
}

@Composable
private fun RenglonZona(z: ZonaVenta, esta: Boolean, tocar: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .then(if (!z.agotada) Modifier.clickable(role = Role.Button, onClick = tocar) else Modifier)
            .padding(horizontal = Medidas.l, vertical = Medidas.m)
            .semantics(mergeDescendants = true) {
                contentDescription = renglonZona(z).replace(" · ", ", ")
                selected = esta
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(16.dp).clip(CircleShape).background(if (z.agotada) p.superficie2 else Color(z.color)))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f)) {
            Text(z.nombre, style = MaterialTheme.typography.titleMedium, color = if (z.agotada) p.apagado else p.texto)
            when {
                z.agotada -> Text("Agotado", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                z.quedanPocos -> Text("Quedan ${z.restantes}", style = MaterialTheme.typography.bodyMedium, color = p.aviso)
            }
        }
        Text(pesos(z.precio), style = MaterialTheme.typography.titleMedium, color = if (z.agotada) p.apagado else p.texto)
        if (esta) {
            Spacer(Modifier.width(Medidas.s))
            Icon(Icons.Outlined.Check, null, tint = p.texto)
        }
    }
}

/** El plano: decorativo para el lector de pantalla (lleva un resumen); se toca, se pellizca y se arrastra. */
@Composable
private fun PlanoZonas(mapa: MapaZonas, elegida: String?, alTocar: (ZonaVenta) -> Unit, modifier: Modifier) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    var zoom by remember(mapa.limites) { mutableStateOf(1.0) }
    var panX by remember(mapa.limites) { mutableStateOf(0.0) }
    var panY by remember(mapa.limites) { mutableStateOf(0.0) }
    val medidor = rememberTextMeasurer()
    val estiloEscenario = TextStyle(fontFamily = Inter, fontSize = 13.sp, color = p.fondo, textAlign = TextAlign.Center)
    val disponibles = mapa.zonas.count { !it.agotada }
    val resumen = "Plano del recinto con ${mapa.zonas.size} zonas, $disponibles disponibles. Elige tu zona en la lista."

    Canvas(
        modifier
            .clipToBounds()
            .clearAndSetSemantics { contentDescription = resumen }
            // Pellizco con dos dedos; con zoom, también arrastre con uno. En 1× un dedo deja pasar el desplazamiento
            // de la pantalla.
            .pointerInput(mapa.limites) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val evento = awaitPointerEvent()
                        val dedos = evento.changes.count { it.pressed }
                        if (dedos > 1 || zoom > 1.0) {
                            val factor = evento.calculateZoom()
                            val mov = evento.calculatePan()
                            val centro = evento.calculateCentroid(useCurrent = false)
                            if (factor != 1f || mov != Offset.Zero) {
                                val (z, px, py) = Encuadre.gesto(
                                    zoom, panX, panY,
                                    if (centro.isSpecified) centro.x.toDouble() else size.width / 2.0,
                                    if (centro.isSpecified) centro.y.toDouble() else size.height / 2.0,
                                    factor.toDouble(), mov.x.toDouble(), mov.y.toDouble(),
                                )
                                zoom = z
                                panX = px
                                panY = py
                                evento.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        }
                    } while (evento.changes.any { it.pressed })
                }
            }
            .pointerInput(mapa) {
                detectTapGestures { o ->
                    val v = Encuadre.ajustar(mapa.limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
                    val z = mapa.zonaEn(v.aMapa(o.x.toDouble(), o.y.toDouble()))
                    if (z != null && !z.agotada) {
                        Hapticos.seleccion(vista)
                        alTocar(z)
                    }
                }
            },
    ) {
        val v = Encuadre.ajustar(mapa.limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
        fun pt(q: Punto): Offset = v.aPantalla(q).let { Offset(it.x.toFloat(), it.y.toFloat()) }

        mapa.escenario?.let { e ->
            val a = pt(Punto(e.x, e.y))
            val b = pt(Punto(e.x + e.ancho, e.y + e.fondo))
            drawRoundRect(
                color = p.texto, topLeft = a, size = Size(b.x - a.x, b.y - a.y),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(6.dp.toPx()),
            )
            val texto = if (e.cancha) "CANCHA" else "ESCENARIO"
            val medida = medidor.measure(texto, estiloEscenario)
            if (medida.size.width < b.x - a.x && medida.size.height < b.y - a.y) {
                drawText(
                    medida,
                    topLeft = Offset((a.x + b.x - medida.size.width) / 2, (a.y + b.y - medida.size.height) / 2),
                )
            }
        }

        val raya = 6.dp.toPx()
        mapa.zonas.forEach { z ->
            z.contornos.forEach { c ->
                if (c.size < 3) return@forEach
                val path = Path().apply {
                    val first = pt(c[0])
                    moveTo(first.x, first.y)
                    for (k in 1 until c.size) pt(c[k]).let { lineTo(it.x, it.y) }
                    close()
                }
                if (z.agotada) {
                    drawPath(path, p.superficie2)
                    val r = path.getBounds()
                    clipPath(path) {
                        var x = r.left - r.height
                        while (x < r.right) {
                            drawLine(p.linea, Offset(x, r.bottom), Offset(x + r.height, r.top), strokeWidth = 1.5.dp.toPx())
                            x += raya
                        }
                    }
                } else {
                    drawPath(path, Color(z.color).copy(alpha = 0.85f))
                }
                val esta = z.ofertaId == elegida
                drawPath(
                    path,
                    if (esta) p.texto else p.superficie,
                    style = Stroke(width = if (esta) 3.dp.toPx() else 1.dp.toPx()),
                )
            }
        }
    }
}
