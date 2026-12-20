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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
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
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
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
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.Mono

/**
 * «Elige tu zona» (ronda 9 §2.1): el plano 2D con las zonas en su color al 85 % (agotadas en gris rayado), escenario
 * arriba, pellizco y arrastre; debajo, la lista sincronizada que es la vía principal para el lector de pantalla.
 */
@Composable
fun ElegirZona(mapa: MapaZonas, elegida: String?, alElegir: (ZonaVenta) -> Unit) {
    val p = LocalPaleta.current
    Column {
        Etiqueta("Elige tu zona", Modifier.padding(start = Medidas.l, end = Medidas.l, bottom = Medidas.s).semantics { heading() })
        PlanoZonas(
            mapa, elegida, alElegir,
            Modifier.fillMaxWidth().aspectRatio(1.1f).clip(RoundedCornerShape(Medidas.radioTarjeta)).background(p.superficie),
        )
        Text(
            "Pellizca para acercar. Toca una zona para elegirla.",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado,
            modifier = Modifier.padding(start = Medidas.l, end = Medidas.l, top = Medidas.s).clearAndSetSemantics { },
        )
        Spacer(Modifier.height(Medidas.l))
        ListaZonas(mapa.lista, elegida, alElegir)
    }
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
private fun ListaZonas(zonas: List<ZonaVenta>, elegida: String?, alElegir: (ZonaVenta) -> Unit) {
    val p = LocalPaleta.current
    Grupo(encabezado = "Zonas", pie = "Precio por boleto; el total final con cargos lo ves antes de pagar.") {
        zonas.forEachIndexed { i, z ->
            if (i > 0) Divisor(sangria = Medidas.l + 16.dp + Medidas.m)
            val esta = z.ofertaId == elegida
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 56.dp)
                    .then(if (!z.agotada) Modifier.clickable(role = Role.Button) { alElegir(z) } else Modifier)
                    .padding(horizontal = Medidas.l, vertical = Medidas.m)
                    .semantics(mergeDescendants = true) {
                        contentDescription = renglonZona(z).replace(" · ", ", ")
                        selected = esta
                    },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    Modifier.size(16.dp).clip(CircleShape)
                        .background(if (z.agotada) p.superficie2 else Color(z.color).copy(alpha = 0.85f)),
                )
                Spacer(Modifier.width(Medidas.m))
                Column(Modifier.weight(1f)) {
                    Text(z.nombre, style = MaterialTheme.typography.titleMedium, color = if (z.agotada) p.apagado else p.texto)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(pesos(z.precio), style = Dato.chico, color = if (z.agotada) p.apagado else p.texto)
                        when {
                            z.agotada -> Text("  ·  Agotado", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            z.quedanPocos -> Text("  ·  Quedan ${z.restantes}", style = MaterialTheme.typography.bodyMedium, color = p.aviso)
                        }
                    }
                }
                if (esta) Icon(Icons.Outlined.Check, null, tint = p.texto)
            }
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
    val estiloEscenario = TextStyle(fontFamily = Mono, fontSize = 11.sp, color = p.fondo, textAlign = TextAlign.Center)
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

/**
 * Hoja de la zona: precio final de la API para la cantidad elegida, cantidad (botones de 48) y «Continuar», el único
 * primario de la hoja.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HojaZona(
    zona: ZonaVenta,
    cantidad: Int,
    maximo: Int,
    desglose: Desglose?,
    cargando: Boolean,
    cambiar: (Int) -> Unit,
    continuar: () -> Unit,
    cerrar: () -> Unit,
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    ModalBottomSheet(
        onDismissRequest = cerrar,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = p.superficie,
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(16.dp).clip(CircleShape).background(Color(zona.color).copy(alpha = 0.85f)))
                Spacer(Modifier.width(Medidas.m))
                Text(zona.nombre, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
            }
            Text(
                buildString {
                    append(pesos(zona.precio)).append(" por boleto")
                    if (zona.quedanPocos) append(" · Quedan ${zona.restantes}")
                },
                style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                modifier = Modifier.padding(top = Medidas.xs),
            )
            Spacer(Modifier.height(Medidas.xl))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Cantidad", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
                val colores = IconButtonDefaults.filledIconButtonColors(
                    containerColor = p.superficie2, contentColor = p.texto,
                    disabledContainerColor = p.superficie2.copy(alpha = 0.5f), disabledContentColor = p.apagado.copy(alpha = 0.5f),
                )
                FilledIconButton(
                    onClick = { Hapticos.seleccion(vista); cambiar(cantidad - 1) }, enabled = cantidad > 1, colors = colores,
                    modifier = Modifier.size(48.dp).semantics { contentDescription = "Quitar un boleto" },
                ) { Icon(Icons.Outlined.Remove, null) }
                Text(
                    "$cantidad", style = Dato.medio, color = p.texto, textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(min = 48.dp).semantics {
                        contentDescription = if (cantidad == 1) "1 boleto" else "$cantidad boletos"
                        liveRegion = LiveRegionMode.Polite
                    },
                )
                FilledIconButton(
                    onClick = { Hapticos.seleccion(vista); cambiar(cantidad + 1) }, enabled = cantidad < maximo, colors = colores,
                    modifier = Modifier.size(48.dp).semantics { contentDescription = "Agregar un boleto" },
                ) { Icon(Icons.Outlined.Add, null) }
            }
            Spacer(Modifier.height(Medidas.l))
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(Medidas.radioFila)).background(p.superficie2).padding(Medidas.l)
                    .semantics(mergeDescendants = true) { },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Precio final", style = MaterialTheme.typography.bodyLarge, color = p.texto)
                    Text(
                        if (desglose != null && desglose.conExtras) "Incluye cargos e IVA" else "Por $cantidad " + if (cantidad == 1) "boleto" else "boletos",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                }
                Text(
                    desglose?.let { pesos(it.total) } ?: if (cargando) "…" else pesos(zona.precio * cantidad),
                    style = Dato.normal, color = p.texto,
                )
            }
            Spacer(Modifier.height(Medidas.l))
            BotonPrimario("Continuar", onClick = continuar, modifier = Modifier.fillMaxWidth())
        }
    }
}
