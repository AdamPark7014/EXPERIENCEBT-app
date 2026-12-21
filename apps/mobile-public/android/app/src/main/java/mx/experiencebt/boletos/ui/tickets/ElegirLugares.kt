package mx.experiencebt.boletos.ui.tickets

import mx.experiencebt.boletos.ui.theme.Paleta
import androidx.core.view.WindowCompat
import androidx.compose.ui.window.DialogWindowProvider
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.SideEffect
import android.view.WindowManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.Limites
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * «Elige tus lugares»: la zona a pantalla completa con sus butacas. Se toca para elegir o soltar; si los lugares salen
 * muy juntos para el dedo, el primer toque acerca. [cargar] devuelve las butacas frescas del inventario.
 */
@Composable
fun ElegirLugares(
    zona: ZonaVenta,
    mapa: MapaZonas,
    maximo: Int,
    iniciales: List<Butaca>,
    cargar: suspend () -> Result<List<Butaca>>,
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

    LaunchedEffect(intento) {
        error = null
        cargar().onSuccess { l ->
            butacas = l
            // Un lugar que se vendió mientras tanto sale de la elección.
            elegidas = elegidas.filter { e -> l.any { it.id == e.id && it.libre } }
        }.onFailure { error = it.message ?: "No pudimos cargar los lugares." }
    }

    Dialog(onDismissRequest = cerrar, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        // Sin velo detrás: es una pantalla completa y la barra de estado quedaba en gris.
        (LocalView.current.parent as? DialogWindowProvider)?.window?.let { w ->
            SideEffect {
                w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
                w.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT)
                WindowCompat.getInsetsController(w, w.decorView).isAppearanceLightStatusBars = !p.oscuro
            }
        }
        Column(Modifier.fillMaxSize().background(p.fondo).statusBarsPadding().navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = Medidas.s, vertical = Medidas.s), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar) { Icon(Icons.Outlined.Close, contentDescription = "Cerrar", tint = p.texto) }
                Column(Modifier.weight(1f).padding(start = Medidas.xs)) {
                    Text("Elige tus lugares", style = MaterialTheme.typography.titleLarge, color = p.texto, modifier = Modifier.semantics { heading() })
                    Text("${zona.nombre} · ${pesos(zona.precio)} cada uno", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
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
                            else -> elegidas = elegidas + b
                        }
                    }
                }
            }
            Column(
                Modifier.fillMaxWidth().background(p.superficie).padding(horizontal = Medidas.margen, vertical = Medidas.l),
                verticalArrangement = Arrangement.spacedBy(Medidas.m),
            ) {
                Leyenda(Color(zona.color))
                Text(
                    when {
                        tope -> "Puedes elegir hasta $maximo lugares por compra."
                        elegidas.isEmpty() -> "Toca los lugares que quieras. Arrastra para ver más."
                        else -> elegidas.joinToString("   ") { it.nombre }
                    },
                    style = MaterialTheme.typography.bodyLarge, color = if (tope) p.aviso else p.texto,
                )
                BotonPrimario(
                    when (elegidas.size) {
                        0 -> "Elige un lugar"
                        1 -> "Usar este lugar"
                        else -> "Usar estos ${elegidas.size} lugares"
                    },
                    onClick = { listo(elegidas) }, habilitado = elegidas.isNotEmpty(), modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

/** Gris que se distingue del fondo en claro y en oscuro: los ocupados casi no se veían. */
private fun ocupado(p: Paleta) = p.apagado.copy(alpha = 0.38f)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Leyenda(color: Color) {
    val p = LocalPaleta.current
    FlowRow(horizontalArrangement = Arrangement.spacedBy(Medidas.l), verticalArrangement = Arrangement.spacedBy(Medidas.xs)) {
        listOf("Libre" to color, "Tuyo" to p.texto, "Ocupado" to ocupado(p)).forEach { (t, c) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(14.dp).clip(CircleShape).background(c))
                Spacer(Modifier.width(6.dp))
                Text(t, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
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
    LaunchedEffect(limites, tam) { if (tam != IntSize.Zero) centrar(cerca) }

    Box(modifier) {
    Canvas(
        Modifier.fillMaxSize().onSizeChanged { tam = it }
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
        // Hacia dónde queda el escenario.
        val arriba = v.aPantalla(Punto((limites.minX + limites.maxX) / 2, limites.minY + paso * 0.7))
        val ancho = (limites.ancho * v.escala * 0.5).toFloat()
        drawRoundRect(
            p.texto.copy(alpha = 0.85f), Offset(arriba.x.toFloat() - ancho / 2, arriba.y.toFloat() - 3.dp.toPx()),
            Size(ancho, 6.dp.toPx()), CornerRadius(3.dp.toPx()),
        )
        // El rótulo se queda a la vista aunque el escenario sea más ancho que la pantalla.
        val rotulo = medidor.measure("Escenario", letra.copy(color = p.texto))
        drawText(
            rotulo,
            topLeft = Offset(
                (arriba.x.toFloat() - rotulo.size.width / 2).coerceIn(8.dp.toPx(), (size.width - rotulo.size.width - 8.dp.toPx()).coerceAtLeast(8.dp.toPx())),
                arriba.y.toFloat() - 10.dp.toPx() - rotulo.size.height,
            ),
        )
        puntos.forEach { b ->
            val c = v.aPantalla(b.punto)
            val o = Offset(c.x.toFloat(), c.y.toFloat())
            if (o.x < -r || o.y < -r || o.x > size.width + r || o.y > size.height + r) return@forEach
            val suya = b.id in elegidas
            drawCircle(if (suya) p.texto else if (b.libre) color else ocupado(p), r, o)
            if (suya) drawCircle(color, r * 0.4f, o)
        }
    }
        if (cerca > 1.15) {
            val lejos = zoom < cerca * 0.98
            BotonTonal(
                if (lejos) "Acercar" else "Ver toda la zona",
                onClick = { centrar(if (lejos) cerca else 1.0) },
                modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = Medidas.m),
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
