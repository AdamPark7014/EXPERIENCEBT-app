package mx.experiencebt.mobile.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import mx.experiencebt.mobile.core.net.toAbsoluteUrl
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.theme.fg

/*
 * Lo que se mira antes de leerse: la cifra principal, las graficas y la foto del
 * evento. Un solo violeta para los datos; los colores de estado solo dicen estado.
 * Espejo de `EbtGraficas.swift`.
 */

/** La cifra por la que se abre la pantalla. Una por pantalla. `datos`: lo que la explica, a lo mas tres. */
@Composable
fun EbtCifraPrincipal(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    detalle: String? = null,
    datos: List<Pair<String, String>> = emptyList(),
) {
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(EbtDimens.Radius)).background(EbtColors.Principal).padding(20.dp),
    ) {
        Text(label, style = MaterialTheme.typography.titleSmall, color = Color.White)
        CifraAjustada(value, Modifier.padding(top = 2.dp))
        if (!detalle.isNullOrBlank()) Text(detalle, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f))
        if (datos.isNotEmpty()) {
            Box(Modifier.padding(top = 16.dp, bottom = 12.dp).fillMaxWidth().height(1.dp).background(Color.White.copy(alpha = 0.24f)))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                datos.forEach { (nombre, cifra) ->
                    Column(Modifier.weight(1f)) {
                        Text(cifra, style = MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(nombre, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f))
                    }
                }
            }
        }
    }
}

/** Una cifra cortada no sirve: si no cabe, se achica hasta que entre completa. */
@Composable
private fun CifraAjustada(value: String, modifier: Modifier) {
    val base = MaterialTheme.typography.displayMedium
    var escala by remember(value) { mutableStateOf(1f) }
    Text(
        value, modifier, style = base.copy(fontSize = base.fontSize * escala), color = Color.White, maxLines = 1, softWrap = false,
        onTextLayout = { if (it.hasVisualOverflow && escala > 0.5f) escala -= 0.08f },
    )
}

/** Un dia (o tramo) de una grafica: `eje` va abajo, `texto` es el valor escrito completo. */
data class EbtPunto(val eje: String, val valor: Double, val texto: String)

/**
 * Barras por dia. Tocar o arrastrar sobre una dice su dia y su valor; al
 * llegar se ve el dia mas alto. `corto`: como se escribe una cifra en el eje.
 */
@Composable
fun EbtBarrasPorDia(puntos: List<EbtPunto>, corto: (Double) -> String, modifier: Modifier = Modifier, alto: Dp = 176.dp) {
    if (puntos.isEmpty()) return
    var elegido by remember(puntos) { mutableStateOf(puntos.indices.maxBy { puntos[it].valor }) }
    val tope = remember(puntos) { topeRedondo(puntos.maxOf { it.valor }) }
    val fuerte = EbtColors.Grafica
    val suave = EbtColors.GraficaSuave
    val linea = EbtColors.Border
    val punto = puntos[elegido]
    Column(modifier.fillMaxWidth()) {
        Text(punto.texto, style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
        Text(
            if (elegido == puntos.indices.maxBy { puntos[it].valor }) "${punto.eje}, el día más alto" else punto.eje,
            style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
        )
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth().height(alto)) {
            Canvas(
                Modifier.weight(1f).fillMaxHeight()
                    .semantics { contentDescription = puntos.joinToString(". ") { "${it.eje}: ${it.texto}" } }
                    .pointerInput(puntos) {
                        detectTapGestures { elegido = (it.x / size.width * puntos.size).toInt().coerceIn(puntos.indices) }
                    },
            ) {
                for (i in 0..2) {
                    val y = 1.dp.toPx() + (size.height - 2.dp.toPx()) * i / 2
                    drawLine(linea, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                }
                val paso = size.width / puntos.size
                val ancho = (paso * 0.62f).coerceAtMost(28.dp.toPx())
                puntos.forEachIndexed { i, p ->
                    val h = (p.valor / tope * size.height).toFloat().coerceAtLeast(if (p.valor > 0) 2.dp.toPx() else 0f)
                    val r = CornerRadius(minOf(6.dp.toPx(), ancho / 2, h))
                    val caja = Rect(Offset(paso * i + (paso - ancho) / 2, size.height - h), Size(ancho, h))
                    drawPath(Path().apply { addRoundRect(RoundRect(caja, topLeft = r, topRight = r)) }, if (i == elegido) fuerte else suave)
                }
            }
            Column(Modifier.fillMaxHeight().padding(start = 8.dp), verticalArrangement = Arrangement.SpaceBetween, horizontalAlignment = Alignment.End) {
                listOf(tope, tope / 2, 0.0).forEach { Text(corto(it), style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            listOf(puntos.first(), puntos[puntos.size / 2], puntos.last()).distinct().forEach {
                Text(it.eje, style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint)
            }
        }
    }
}

/** 63,509 → 80,000: el eje termina en un numero que se lee de un vistazo. */
private fun topeRedondo(maximo: Double): Double {
    if (maximo <= 0) return 1.0
    val base = Math.pow(10.0, Math.floor(Math.log10(maximo)))
    return listOf(1.0, 2.0, 4.0, 5.0, 8.0, 10.0).first { it * base >= maximo } * base
}

/** Que tan lleno va algo: la barra dice cuanto y el color, si ya hay que hacer caso. */
@Composable
fun EbtAvance(ratio: Double, modifier: Modifier = Modifier, color: Color = EbtColors.Grafica, alto: Dp = 10.dp) {
    Box(modifier.fillMaxWidth().height(alto).clip(CircleShape).background(EbtColors.SurfaceHigh)) {
        Box(Modifier.fillMaxWidth(ratio.toFloat().coerceIn(0f, 1f)).fillMaxHeight().clip(CircleShape).background(color))
    }
}

/** Ocupacion en anillo, con el porcentaje al centro. */
@Composable
fun EbtAnillo(ratio: Double, texto: String, modifier: Modifier = Modifier, lado: Dp = 116.dp) {
    val color = EbtColors.Grafica
    val pista = EbtColors.SurfaceHigh
    Box(modifier.size(lado), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val g = 13.dp.toPx()
            val trazo = Stroke(g, cap = StrokeCap.Round)
            val caja = Size(size.width - g, size.height - g)
            drawArc(pista, 0f, 360f, false, Offset(g / 2, g / 2), caja, style = trazo)
            if (ratio > 0) drawArc(color, -90f, 360f * ratio.toFloat().coerceIn(0f, 1f), false, Offset(g / 2, g / 2), caja, style = trazo)
        }
        Text(texto, style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
    }
}

/** Renglon con barra: nombre, valor y su parte del total. Para canales, zonas y comparaciones. */
@Composable
fun EbtBarra(
    nombre: String,
    valor: String,
    ratio: Double,
    modifier: Modifier = Modifier,
    detalle: String? = null,
    color: Color = EbtColors.Grafica,
) {
    Column(modifier.fillMaxWidth().padding(vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(nombre, style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper, modifier = Modifier.weight(1f))
            Spacer(Modifier.width(EbtDimens.GapSmall))
            Text(valor, style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
        }
        EbtAvance(ratio, Modifier.padding(vertical = 7.dp), color)
        if (!detalle.isNullOrBlank()) Text(detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
    }
}

/** Verde con lugar, ambar desde 85 %, rojo lleno. */
fun tonoDeAforo(ratio: Double): EbtTone = when {
    ratio >= 1.0 -> EbtTone.Danger
    ratio >= 0.85 -> EbtTone.Warning
    else -> EbtTone.Success
}

/** Color de una explicacion corta junto a un dato, con su punto: nunca el color solo. */
@Composable
fun EbtLeyenda(nombre: String, valor: String, color: Color, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).background(color, CircleShape))
        Text(nombre, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, modifier = Modifier.weight(1f).padding(start = 8.dp))
        Text(valor, style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
    }
}

// --------------------------------------------------------------- foto

/** Foto del evento. Sin foto (o mientras carga) queda el degradado de la marca, nunca un hueco gris. */
@Composable
fun EbtFotoEvento(url: String?, modifier: Modifier = Modifier) {
    Box(modifier.background(EbtColors.Principal)) {
        val ruta = toAbsoluteUrl(url)
        if (ruta.isNotBlank()) {
            AsyncImage(
                model = ImageRequest.Builder(LocalContext.current).data(ruta).crossfade(true).build(),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

/** Portada: la foto del evento con su nombre encima. */
@Composable
fun EbtPortada(
    url: String?,
    titulo: String,
    linea: String?,
    modifier: Modifier = Modifier,
    estado: String? = null,
    tono: EbtTone = EbtTone.Neutral,
) {
    Box(modifier.fillMaxWidth().heightIn(min = 196.dp).clip(RoundedCornerShape(EbtDimens.Radius))) {
        EbtFotoEvento(url, Modifier.matchParentSize())
        Box(
            Modifier.matchParentSize().background(
                Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.10f), 0.35f to Color.Black.copy(alpha = 0.25f), 1f to Color.Black.copy(alpha = 0.86f)),
            ),
        )
        if (estado != null) EbtEstadoSobreFoto(estado, tono, Modifier.align(Alignment.TopStart).padding(14.dp))
        Column(Modifier.align(Alignment.BottomStart).padding(start = 18.dp, end = 18.dp, top = 56.dp, bottom = 16.dp)) {
            Text(titulo, style = MaterialTheme.typography.headlineMedium, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!linea.isNullOrBlank()) Text(linea, style = MaterialTheme.typography.bodyMedium, color = Color.White, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

/** Estado encima de una foto: placa blanca para que se lea sobre cualquier imagen. */
@Composable
fun EbtEstadoSobreFoto(texto: String, tono: EbtTone, modifier: Modifier = Modifier) {
    Row(
        modifier.clip(CircleShape).background(EbtColors.Surface).padding(horizontal = 11.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        EbtStatusDot(tono)
        Text(texto, style = MaterialTheme.typography.labelMedium, color = if (tono == EbtTone.Neutral) EbtColors.Paper else tono.fg(), modifier = Modifier.padding(start = 6.dp))
    }
}
