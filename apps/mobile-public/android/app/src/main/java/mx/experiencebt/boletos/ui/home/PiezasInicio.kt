package mx.experiencebt.boletos.ui.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.MarcaEbt
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/** Colores de los módulos: el mismo tema tiene el mismo color en toda la app. Dan ≥ 4.5:1 con el blanco del ícono. */
internal object ColorModulo {
    val Boleto = Color(0xFF6741D9)
    val Lugar = Color(0xFF0B7A4B)
    val Fecha = Color(0xFFC2255C)
    val Persona = Color(0xFF1864AB)
    val Magia = Color(0xFF9C36B5)
    val Mapa = Color(0xFF0B7285)
    val Aviso = Color(0xFFC2410C)
    val Neutro = Color(0xFF495057)
}

/** Un acceso del mosaico: siempre abre algo que ya existe en la app. */
internal data class AccesoRapido(
    val titulo: String,
    val icono: ImageVector,
    val color: Color,
    val globo: Int = 0,
    val accion: () -> Unit,
)

/** Algo con fecha en «Lo que sigue». */
internal data class Hito(val cuando: Instant, val titulo: String, val detalle: String, val color: Color)

internal fun saludo(hora: LocalTime = LocalTime.now()): String = when (hora.hour) {
    in 5..11 -> "Buenos días"
    in 12..18 -> "Buenas tardes"
    else -> "Buenas noches"
}

/** Días de calendario que faltan, en la hora de la sede: «mañana» es mañana aunque falten 10 horas. */
internal fun diasHasta(cuando: Instant, ahora: Instant = Instant.now()): Long =
    ChronoUnit.DAYS.between(Fechas.diaDe(ahora), Fechas.diaDe(cuando)).coerceAtLeast(0)

internal fun cuantoFalta(cuando: Instant, ahora: Instant = Instant.now()): String {
    val dias = diasHasta(cuando, ahora)
    if (dias > 1) return "en $dias días"
    if (dias == 1L) return "mañana"
    val min = Duration.between(ahora, cuando).toMinutes()
    return when {
        min <= 0 -> "ahora"
        min < 60 -> "en $min min"
        else -> "hoy"
    }
}

private val DIAS_LARGOS = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
private val MESES_LARGOS = listOf(
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
)

/** Fecha, saludo y lo que está pendiente en una línea; a la derecha, la cuenta. */
@Composable
internal fun CabeceraInicio(nombre: String?, resumen: String, abrirCuenta: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val hoy = LocalDate.now()
    val propio = nombre?.trim()?.substringBefore(' ')?.takeIf { it.isNotBlank() }
    Column(modifier.fillMaxWidth().padding(top = Medidas.s, bottom = Medidas.l)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            MarcaEbt(lado = 24.dp)
            Spacer(Modifier.width(Medidas.s))
            Text(
                "${DIAS_LARGOS[hoy.dayOfWeek.value - 1]} ${hoy.dayOfMonth} de ${MESES_LARGOS[hoy.monthValue - 1]}",
                style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.weight(1f),
            )
            Box(
                Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .clickable(role = Role.Button, onClick = abrirCuenta)
                    .semantics { contentDescription = if (propio == null) "Entrar a tu cuenta" else "Tu cuenta" },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier.size(40.dp).clip(CircleShape).background(if (propio == null) p.superficie else ColorModulo.Persona),
                    contentAlignment = Alignment.Center,
                ) {
                    if (propio == null) {
                        Icon(Icons.Outlined.PersonOutline, null, Modifier.size(22.dp), tint = p.texto)
                    } else {
                        TopeLetra(1.3f) {
                            Text(
                                propio.take(1).uppercase(), style = MaterialTheme.typography.titleMedium, color = Color.White,
                                modifier = Modifier.clearAndSetSemantics {},
                            )
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(Medidas.xs))
        TopeLetra(1.5f) {
            Text(
                if (propio == null) saludo() else "${saludo()}, $propio",
                style = MaterialTheme.typography.headlineLarge, color = p.texto, modifier = Modifier.semantics { heading() },
            )
        }
        Text(resumen, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = 2.dp))
    }
}

/** Días que faltan dentro de un anillo que se va llenando conforme se acerca la fecha. */
@Composable
internal fun AnilloDias(cuando: Instant, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val dias = diasHasta(cuando)
    // Se llena a lo largo de 180 días: lejos, apenas un arco; el día del evento, completo.
    val avance = (1f - dias / 180f).coerceIn(0.06f, 1f)
    Box(modifier.size(68.dp).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(68.dp)) {
            val g = 6.dp.toPx()
            val area = Size(size.width - g, size.height - g)
            drawArc(p.superficie2, 0f, 360f, false, Offset(g / 2, g / 2), area, style = Stroke(g))
            drawArc(p.acento, -90f, 360f * avance, false, Offset(g / 2, g / 2), area, style = Stroke(g, cap = StrokeCap.Round))
        }
        TopeLetra(1f) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                if (dias == 0L) {
                    Text("Hoy", style = Dato.normal, color = p.texto)
                } else {
                    Text("$dias", style = Dato.medio.copy(lineHeight = Dato.normal.lineHeight), color = p.texto)
                    Text(if (dias == 1L) "día" else "días", style = MaterialTheme.typography.bodySmall, color = p.apagado)
                }
            }
        }
    }
}

/** Mosaico de accesos con color por tema. Con letra grande baja a 3 o 2 columnas para que nada se corte. */
@Composable
internal fun MosaicoAccesos(accesos: List<AccesoRapido>, modifier: Modifier = Modifier) {
    val escala = LocalDensity.current.fontScale
    val columnas = when {
        escala >= 1.6f -> 2
        escala > 1.1f -> 3
        else -> 4
    }
    Column(
        modifier.fillMaxWidth().superficie(Medidas.radioPase).padding(horizontal = Medidas.s, vertical = Medidas.m),
        verticalArrangement = Arrangement.spacedBy(Medidas.xs),
    ) {
        accesos.chunked(columnas).forEach { renglon ->
            Row(Modifier.fillMaxWidth()) {
                renglon.forEach { Losa(it, Modifier.weight(1f)) }
                repeat(columnas - renglon.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun Losa(a: AccesoRapido, modifier: Modifier) {
    val p = LocalPaleta.current
    Column(
        modifier
            .clip(RoundedCornerShape(Medidas.radioTarjeta))
            .clickable(role = Role.Button, onClick = a.accion)
            .heightIn(min = 88.dp)
            .padding(vertical = Medidas.s, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box {
            Box(
                Modifier.padding(horizontal = 6.dp).size(52.dp).clip(RoundedCornerShape(17.dp))
                    .background(Brush.linearGradient(listOf(lerp(a.color, Color.White, 0.12f), a.color))),
                contentAlignment = Alignment.Center,
            ) { Icon(a.icono, null, Modifier.size(26.dp), tint = Color.White) }
            if (a.globo > 0) Globo(a.globo, Modifier.align(Alignment.TopEnd))
        }
        Spacer(Modifier.height(6.dp))
        Text(
            a.titulo, style = MaterialTheme.typography.bodySmall, color = p.texto, textAlign = TextAlign.Center, maxLines = 2,
            modifier = Modifier.semantics { if (a.globo > 0) contentDescription = "${a.titulo}, ${a.globo} por ver" },
        )
    }
}

/** Contador rojo de pendientes, el mismo en el mosaico y en la barra. */
@Composable
internal fun Globo(n: Int, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    TopeLetra(1f) {
        Box(
            modifier.clip(CircleShape).background(p.superficie).padding(2.dp).clip(CircleShape).background(Color(0xFFD6223B))
                .heightIn(min = 18.dp).padding(horizontal = 6.dp).clearAndSetSemantics {},
            contentAlignment = Alignment.Center,
        ) { Text(if (n > 9) "9+" else "$n", style = MaterialTheme.typography.labelSmall, color = Color.White) }
    }
}

/** «Lo que sigue»: cada fecha importante con su hoja de calendario. */
@Composable
internal fun LoQueSigue(hitos: List<Hito>, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth().superficie(Medidas.radioPase).padding(vertical = Medidas.s)) {
        hitos.forEach { h ->
            Row(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(horizontal = Medidas.l, vertical = Medidas.s),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                HojaFecha(h.cuando, h.color)
                Spacer(Modifier.width(Medidas.m))
                Column(Modifier.weight(1f)) {
                    Text(h.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                    Text(h.detalle, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                }
            }
        }
    }
}

@Composable
private fun HojaFecha(cuando: Instant, color: Color) {
    val p = LocalPaleta.current
    val dia = Fechas.diaDe(cuando)
    TopeLetra(1.15f) {
        Column(
            Modifier.width(52.dp).clip(RoundedCornerShape(14.dp)).background(p.superficie2),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                MESES_LARGOS[dia.monthValue - 1].take(3).uppercase(), style = MaterialTheme.typography.labelSmall, color = Color.White,
                textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(color).padding(vertical = 2.dp),
            )
            Text("${dia.dayOfMonth}", style = Dato.medio, color = p.texto, modifier = Modifier.padding(vertical = 2.dp))
        }
    }
}
