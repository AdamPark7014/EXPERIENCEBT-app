package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.Limites
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.PildoraVidrio
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.Paleta
import org.json.JSONObject

/**
 * Comprar, paso Lugares: la zona a pantalla completa con sus butacas (el escenario arriba, libres en el color de la
 * zona, ocupados apagados, los tuyos con palomita), la tarjeta «Así se ve desde C-7» con el 3D real sentado en la
 * última butaca tocada, los lugares como fichas que se quitan y la barra con el total y «Continuar». Se toca para
 * elegir o soltar; si los lugares salen muy juntos para el dedo, el primer toque acerca. [cargar] devuelve las
 * butacas frescas del inventario.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ElegirLugares(
    zona: ZonaVenta,
    mapa: MapaZonas,
    maximo: Int,
    iniciales: List<Butaca>,
    cargar: suspend () -> Result<List<Butaca>>,
    control: ControlRecinto,
    crudo: JSONObject?,
    ofertas: List<Oferta>,
    nombre: String?,
    cartel: String?,
    acento: String,
    listo: (List<Butaca>) -> Unit,
    cerrar: () -> Unit,
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    var intento by remember { mutableStateOf(0) }
    var butacas by remember { mutableStateOf<List<Butaca>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var elegidas by remember { mutableStateOf(iniciales) }
    var tope by remember { mutableStateOf(false) }
    val letra = LocalDensity.current.fontScale
    val alto = LocalConfiguration.current.screenHeightDp
    val con3d = crudo != null && control.estado != ControlRecinto.Estado.FALLA && letra < 1.5f
    val ultima = elegidas.lastOrNull()

    LaunchedEffect(intento) {
        error = null
        cargar().onSuccess { l ->
            butacas = l
            // Un lugar que se vendió mientras tanto sale de la elección.
            elegidas = elegidas.filter { e -> l.any { it.id == e.id && it.libre } }
            // Capturas: dos lugares juntos del centro, como en la maqueta.
            if (BuildConfig.DEMO && Demo.pantalla == "comprar-lugares" && elegidas.isEmpty()) {
                val libres = l.filter { it.libre }.sortedBy { it.punto.y * 1000 + it.punto.x }
                val medio = libres.getOrNull(libres.size / 3)
                val vecino = medio?.let { m -> libres.filter { it.fila == m.fila && it.id != m.id }.minByOrNull { kotlin.math.abs(it.punto.x - m.punto.x) } }
                elegidas = listOfNotNull(medio, vecino)
            }
        }.onFailure { error = it.message ?: "No pudimos cargar los lugares." }
    }
    // La cámara de la tarjeta se sienta en la última butaca tocada (o en la zona, si aún no hay ninguna).
    LaunchedEffect(control.estado, ultima?.mapaId) {
        if (control.estado == ControlRecinto.Estado.LISTO) control.ver(zona.ofertaId, ultima?.mapaId)
    }

    PantallaCompleta(cerrar) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            TopeLetra(1.3f) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver a las zonas", cerrar)
                    Column(Modifier.weight(1f).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            zona.nombre, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 1,
                            modifier = Modifier.semantics { heading() },
                        )
                        Text(
                            if (tope) "Puedes elegir hasta $maximo lugares por compra." else "Toca los lugares que quieras",
                            style = MaterialTheme.typography.bodySmall, color = if (tope) p.aviso else p.apagado, textAlign = TextAlign.Center,
                        )
                    }
                    Spacer(Modifier.size(48.dp))
                }
            }
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                val lista = butacas
                when {
                    error != null -> Column(Modifier.padding(Medidas.xl), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(error.orEmpty(), style = MaterialTheme.typography.bodyLarge, color = p.texto, textAlign = TextAlign.Center)
                        Spacer(Modifier.height(Medidas.l))
                        BotonTonal("Reintentar", onClick = { intento++ })
                    }
                    lista == null -> CircularProgressIndicator(color = p.texto)
                    lista.isEmpty() -> Text(
                        "En esta zona los lugares se asignan al comprar.",
                        style = MaterialTheme.typography.bodyLarge, color = p.texto, textAlign = TextAlign.Center,
                        modifier = Modifier.padding(Medidas.xl),
                    )
                    else -> LienzoButacas(lista, elegidas.map { it.id }.toSet(), mapa, Color(zona.color), Modifier.fillMaxSize()) { b ->
                        Hapticos.seleccion(vista)
                        when {
                            elegidas.any { it.id == b.id } -> {
                                elegidas = elegidas.filter { it.id != b.id }
                                tope = false
                            }
                            elegidas.size >= maximo -> tope = true
                            else -> {
                                elegidas = elegidas + b
                                tope = false
                            }
                        }
                    }
                }
            }
            Leyenda(Color(zona.color))
            Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.l).padding(bottom = Medidas.m).superficie(24.dp)) {
                if (con3d && crudo != null) {
                    Box(Modifier.fillMaxWidth().height(if (alto < 700) 110.dp else 150.dp).background(Color(0xFF0B0B0C))) {
                        Recinto3D(
                            crudo, ofertas, acento, nombre, cartel, control, alZona = {}, modifier = Modifier.fillMaxSize(),
                        )
                        if (control.estado == ControlRecinto.Estado.CARGANDO) {
                            CircularProgressIndicator(Modifier.align(Alignment.Center).size(28.dp), color = Color.White, strokeWidth = 2.5.dp)
                        }
                        PildoraVidrio(
                            if (ultima != null) "Así se ve desde ${etiquetaLugar(ultima)}" else "Así se ve desde ${zona.nombre}",
                            icono = Icons.Outlined.Visibility,
                            modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
                        )
                    }
                }
                Row(Modifier.fillMaxWidth().padding(Medidas.s), verticalAlignment = Alignment.CenterVertically) {
                    if (elegidas.isEmpty()) {
                        Text(
                            "Aún no eliges lugares", style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                            modifier = Modifier.padding(horizontal = Medidas.s, vertical = Medidas.m),
                        )
                    } else {
                        FlowRow(
                            Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            elegidas.forEach { b ->
                                FichaLugar(etiquetaLugar(b)) {
                                    Hapticos.seleccion(vista)
                                    elegidas = elegidas.filter { it.id != b.id }
                                    tope = false
                                }
                            }
                        }
                        if (juntos(elegidas)) {
                            Text(
                                "Juntos", style = MaterialTheme.typography.bodySmall, color = p.apagado,
                                modifier = Modifier.padding(start = Medidas.s, end = Medidas.xs),
                            )
                        }
                    }
                }
            }
            BarraComprar(
                etiqueta = when (elegidas.size) {
                    0 -> "Elige tus lugares"
                    // Subtotal: los cargos se suman en Zona y en Pagar.
                    1 -> "Subtotal · 1 lugar"
                    else -> "Subtotal · ${elegidas.size} lugares"
                },
                valor = pesos(zona.precio * elegidas.size),
                descripcion = if (elegidas.isEmpty()) "Aún no eliges lugares" else "${elegidas.size} lugares, ${pesos(zona.precio * elegidas.size)}",
            ) {
                BotonPrimario(
                    "Continuar", onClick = { listo(elegidas) }, habilitado = elegidas.isNotEmpty(),
                    iconoFinal = Icons.AutoMirrored.Outlined.KeyboardArrowRight, modifier = Modifier.widthIn(min = 160.dp),
                )
            }
        }
    }
}

/** «C-7» (fila y número) o «Lugar 7» si la zona no tiene filas. */
internal fun etiquetaLugar(b: Butaca): String = if (b.fila.isBlank()) "Lugar ${b.numero}" else "${b.fila}-${b.numero}"

/** Los lugares elegidos son de la misma fila y con números seguidos. */
internal fun juntos(l: List<Butaca>): Boolean {
    if (l.size < 2) return false
    if (l.map { it.fila }.distinct().size != 1) return false
    val n = l.map { it.numero.toIntOrNull() ?: return false }.sorted()
    return n.zipWithNext().all { (a, b) -> b == a + 1 }
}

@Composable
private fun FichaLugar(texto: String, quitar: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier.heightIn(min = 44.dp).clip(CircleShape).background(p.superficie2)
            .clickable(role = Role.Button, onClickLabel = "Quitar", onClick = quitar)
            .padding(start = 14.dp, end = 10.dp)
            .semantics(mergeDescendants = true) { contentDescription = "Lugar $texto, quitar" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(texto, style = MaterialTheme.typography.labelLarge, color = p.texto)
        Spacer(Modifier.width(6.dp))
        Icon(Icons.Outlined.Close, null, tint = p.apagado, modifier = Modifier.size(16.dp))
    }
}

/** Gris que se distingue del fondo en claro y en oscuro: los ocupados casi no se veían. */
private fun ocupado(p: Paleta) = p.apagado.copy(alpha = 0.30f)

@Composable
private fun Leyenda(color: Color) {
    val p = LocalPaleta.current
    TopeLetra(1.3f) {
        Row(
            Modifier.fillMaxWidth().padding(vertical = Medidas.s, horizontal = Medidas.l),
            horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
        ) {
            listOf("Libre" to color, "Tuyo" to p.acento, "Ocupado" to ocupado(p)).forEachIndexed { i, (t, c) ->
                if (i > 0) Spacer(Modifier.width(Medidas.l))
                Box(Modifier.size(12.dp).clip(RoundedCornerShape(4.dp)).background(c))
                Spacer(Modifier.width(6.dp))
                Text(t, style = MaterialTheme.typography.bodySmall, color = p.apagado)
            }
        }
    }
}

@Composable
private fun LienzoButacas(
    butacas: List<Butaca>,
    elegidas: Set<String>,
    mapa: MapaZonas,
    color: Color,
    modifier: Modifier,
    tocar: (Butaca) -> Unit,
) {
    val p = LocalPaleta.current
    // El escenario siempre arriba, como lo ve quien está sentado.
    val giro = remember(butacas, mapa) { Giro.para(mapa, butacas) }
    val puntos = remember(butacas, giro) { butacas.map { it.copy(punto = giro.de(it.punto)) } }
    val paso = remember(puntos) { LectorButacas.separacion(puntos) }
    val limites = remember(puntos) {
        val a = puntos.first().punto
        puntos.fold(Limites(a.x, a.y, a.x, a.y)) { l, b -> l.con(b.punto) }.let {
            Limites(it.minX - paso, it.minY - paso * 2.4, it.maxX + paso, it.maxY + paso)
        }
    }
    var zoom by remember(limites) { mutableStateOf(1.0) }
    var panX by remember(limites) { mutableStateOf(0.0) }
    var panY by remember(limites) { mutableStateOf(0.0) }
    var tam by remember { mutableStateOf(IntSize.Zero) }
    val libres = butacas.count { it.libre }
    val medidor = rememberTextMeasurer()
    val letra = MaterialTheme.typography.labelLarge
    val dedo = with(LocalDensity.current) { 30.dp.toPx() }.toDouble()

    fun poner(z: Double, x: Double, y: Double) {
        val (dx, dy) = Encuadre.ajustar(limites, tam.width.toDouble(), tam.height.toDouble()).con(z, x, y)
            .sujetar(limites, tam.width.toDouble(), tam.height.toDouble())
        zoom = z
        panX = x + dx
        panY = y + dy
    }

    fun centrar(z: Double) = poner(z, -(z - 1) * tam.width / 2, -(z - 1) * tam.height / 2)
    val cerca = if (tam == IntSize.Zero) 1.0 else Encuadre.zoomInicial(limites, paso, tam.width.toDouble(), tam.height.toDouble(), dedo)
    // Abre ya cerca: con toda la zona a la vista los lugares salían del tamaño de un punto.
    // Y sobre lo que se puede comprar: lo ya elegido o, si no hay, donde están los libres.
    val foco = remember(puntos) {
        val a = puntos.filter { it.id in elegidas }.ifEmpty { puntos.filter { it.libre } }.ifEmpty { puntos }
        Punto(a.sumOf { it.punto.x } / a.size, a.sumOf { it.punto.y } / a.size)
    }
    fun acercar() {
        val v = Encuadre.ajustar(limites, tam.width.toDouble(), tam.height.toDouble()).con(cerca, 0.0, 0.0).aPantalla(foco)
        poner(cerca, tam.width / 2 - v.x, tam.height / 2 - v.y)
    }
    LaunchedEffect(limites, tam) { if (tam != IntSize.Zero) acercar() }
    // El botón tiene su propio renglón: encima del plano tapaba butacas. Se decide con el alto completo para que
    // aparecer o no aparecer no cambie la cuenta.
    var todo by remember { mutableStateOf(IntSize.Zero) }
    val conBoton = todo != IntSize.Zero && Encuadre.zoomInicial(limites, paso, todo.width.toDouble(), todo.height.toDouble(), dedo) > 1.15

    Column(modifier.onSizeChanged { todo = it }) {
    Canvas(
        Modifier.fillMaxWidth().weight(1f).onSizeChanged { tam = it }
            .clipToBounds()
            .clearAndSetSemantics {
                contentDescription = "Plano de lugares: $libres libres de ${butacas.size}. Con lector de pantalla puedes " +
                    "cerrar y comprar por cantidad: te damos los mejores lugares juntos."
            }
            .pointerInput(limites) {
                detectTransformGestures { centro, mov, factor, _ ->
                    val (z, x, y) = Encuadre.gesto(
                        zoom, panX, panY, centro.x.toDouble(), centro.y.toDouble(), factor.toDouble(), mov.x.toDouble(), mov.y.toDouble(),
                    )
                    poner(z, x, y)
                }
            }
            .pointerInput(puntos, elegidas) {
                detectTapGestures { o ->
                    val v = Encuadre.ajustar(limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
                    val minimo = 22.dp.toPx().toDouble()
                    val lado = paso * v.escala
                    if (lado < minimo) {
                        // Muy juntos para el dedo: el toque acerca ahí mismo y el siguiente elige.
                        val (z, x, y) = Encuadre.gesto(
                            zoom, panX, panY, o.x.toDouble(), o.y.toDouble(), 34.dp.toPx() / lado,
                            size.width / 2.0 - o.x, size.height / 2.0 - o.y,
                        )
                        if (z > zoom * 1.05) {
                            poner(z, x, y)
                            return@detectTapGestures
                        }
                    }
                    LectorButacas.cercana(puntos, v.aMapa(o.x.toDouble(), o.y.toDouble()), 24.dp.toPx() / v.escala)
                        ?.takeIf { it.libre || it.id in elegidas }
                        ?.let { t -> butacas.firstOrNull { it.id == t.id }?.let(tocar) }
                }
            },
    ) {
        val v = Encuadre.ajustar(limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
        val r = (paso * v.escala * 0.42).toFloat().coerceIn(2.dp.toPx(), 20.dp.toPx())
        // Hacia dónde queda el escenario: una banda curva con su rótulo, siempre arriba.
        val arriba = v.aPantalla(Punto((limites.minX + limites.maxX) / 2, limites.minY + paso * 0.7))
        val ancho = ((limites.ancho * v.escala * 0.55).toFloat()).coerceAtMost(size.width - 32.dp.toPx())
        val cx = arriba.x.toFloat()
        val yb = arriba.y.toFloat() - 6.dp.toPx()
        val banda = Path().apply {
            moveTo(cx - ancho / 2, yb - 30.dp.toPx())
            quadraticTo(cx, yb - 18.dp.toPx(), cx + ancho / 2, yb - 30.dp.toPx())
            lineTo(cx + ancho / 2 - 12.dp.toPx(), yb)
            quadraticTo(cx, yb + 14.dp.toPx(), cx - ancho / 2 + 12.dp.toPx(), yb)
            close()
        }
        drawPath(banda, p.texto)
        val rotulo = medidor.measure("Escenario", letra.copy(color = p.fondo))
        drawText(rotulo, topLeft = Offset(cx - rotulo.size.width / 2, yb - 14.dp.toPx() - rotulo.size.height / 2 + 2.dp.toPx()))
        puntos.forEach { b ->
            val c = v.aPantalla(b.punto)
            val o = Offset(c.x.toFloat(), c.y.toFloat())
            if (o.x < -r || o.y < -r || o.x > size.width + r || o.y > size.height + r) return@forEach
            val suya = b.id in elegidas
            val relleno = if (suya) p.acento else if (b.libre) color else ocupado(p)
            drawRoundRect(relleno, Offset(o.x - r, o.y - r), Size(r * 2, r * 2), CornerRadius(r * 0.6f))
            if (suya && r >= 6.dp.toPx()) {
                val check = Path().apply {
                    moveTo(o.x - r * 0.45f, o.y + r * 0.02f)
                    lineTo(o.x - r * 0.1f, o.y + r * 0.38f)
                    lineTo(o.x + r * 0.5f, o.y - r * 0.34f)
                }
                drawPath(check, p.sobreAcento, style = Stroke(width = (r * 0.2f).coerceAtLeast(1.5.dp.toPx()), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
        if (conBoton) {
            val lejos = zoom < cerca * 0.98
            BotonTonal(
                if (lejos) "Acercar" else "Ver toda la zona",
                onClick = { if (lejos) acercar() else centrar(1.0) },
                modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = Medidas.s),
            )
        }
    }
}

/** Cuartos de vuelta para que el escenario quede arriba. */
private class Giro(private val cuartos: Int) {
    fun de(p: Punto): Punto = when (cuartos) {
        1 -> Punto(p.y, -p.x)
        2 -> Punto(-p.x, -p.y)
        3 -> Punto(-p.y, p.x)
        else -> p
    }

    companion object {
        fun para(mapa: MapaZonas, butacas: List<Butaca>): Giro {
            val e = mapa.escenario?.centro ?: return Giro(0)
            val dx = e.x - butacas.sumOf { it.punto.x } / butacas.size
            val dy = e.y - butacas.sumOf { it.punto.y } / butacas.size
            return Giro(if (kotlin.math.abs(dy) >= kotlin.math.abs(dx)) (if (dy <= 0) 0 else 2) else (if (dx > 0) 1 else 3))
        }
    }
}
