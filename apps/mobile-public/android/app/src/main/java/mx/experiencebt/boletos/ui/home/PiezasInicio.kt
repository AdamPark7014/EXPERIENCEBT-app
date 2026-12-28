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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.FechasEn
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import java.time.Duration
import java.time.Instant
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/** Un acceso del mosaico: siempre abre algo que ya existe en la app. */
internal data class AccesoRapido(
    val titulo: String,
    val modulo: Modulo,
    val globo: Int = 0,
    val accion: () -> Unit,
)

/** Algo con fecha en «Lo que sigue». */
internal data class Hito(val cuando: Instant, val titulo: String, val detalle: String, val reloj: FechasEn = Fechas)

internal fun saludo(hora: LocalTime = LocalTime.now()): String = when (hora.hour) {
    in 5..11 -> "Buenos días"
    in 12..18 -> "Buenas tardes"
    else -> "Buenas noches"
}

/** Días de calendario que faltan, en la hora de la sede: «mañana» es mañana aunque falten 10 horas. */
internal fun diasHasta(cuando: Instant, ahora: Instant = Instant.now(), reloj: FechasEn = Fechas): Long =
    ChronoUnit.DAYS.between(reloj.diaDe(ahora), reloj.diaDe(cuando)).coerceAtLeast(0)

internal fun cuantoFalta(cuando: Instant, ahora: Instant = Instant.now(), reloj: FechasEn = Fechas): String {
    val dias = diasHasta(cuando, ahora, reloj)
    if (dias > 1) return "en $dias días"
    if (dias == 1L) return "mañana"
    val min = Duration.between(ahora, cuando).toMinutes()
    return when {
        min <= 0 -> "ahora"
        min < 60 -> "en $min min"
        else -> "hoy"
    }
}

private val MESES_LARGOS = listOf(
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
)

/** El saludo en una línea y, a la derecha, la cuenta; debajo, solo lo que pide hacer algo. */
@Composable
internal fun CabeceraInicio(nombre: String?, pendiente: String?, abrirCuenta: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val propio = nombre?.trim()?.substringBefore(' ')?.takeIf { it.isNotBlank() }
    Column(modifier.fillMaxWidth().padding(top = Medidas.m, bottom = Medidas.l)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TopeLetra(1.4f) {
                Text(
                    if (propio == null) saludo() else "${saludo()}, $propio", style = MaterialTheme.typography.headlineLarge, color = p.texto,
                    modifier = Modifier.weight(1f).semantics { heading() },
                )
            }
            BotonCuenta(nombre?.takeIf { it.isNotBlank() }, abrirCuenta)
        }
        if (pendiente != null) Text(pendiente, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = Medidas.xs))
    }
}

/** La cuenta: las iniciales en un círculo gris o, sin sesión, una persona. */
@Composable
internal fun BotonCuenta(nombre: String?, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Box(
        Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = abrir)
            .semantics { contentDescription = if (nombre == null) "Entrar a tu cuenta" else "Tu cuenta" },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(p.superficie2), contentAlignment = Alignment.Center) {
            if (nombre == null) {
                Icon(Icons.Outlined.PersonOutline, null, Modifier.size(22.dp), tint = p.texto)
            } else {
                TopeLetra(1f) {
                    Text(iniciales(nombre), style = MaterialTheme.typography.labelLarge, color = p.texto, modifier = Modifier.clearAndSetSemantics {})
                }
            }
        }
    }
}

/** «Mariana Torres» → «MT»; con solo el correo, su primera letra. */
internal fun iniciales(nombre: String): String =
    nombre.substringBefore('@').split(' ', '.').filter { it.isNotBlank() && !it.equals("de", true) }.take(2).joinToString("") { it.take(1) }.uppercase()

/** Días que faltan dentro de un anillo que se va llenando conforme se acerca la fecha. */
@Composable
internal fun AnilloDias(cuando: Instant, modifier: Modifier = Modifier, reloj: FechasEn = Fechas) {
    val p = LocalPaleta.current
    val dias = diasHasta(cuando, reloj = reloj)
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
    // Con menos accesos que columnas se reparten el ancho: sin un hueco a la derecha.
    val columnas = when {
        escala >= 1.6f -> 2
        escala > 1.1f -> 3
        else -> 4
    }.coerceAtMost(accesos.size.coerceAtLeast(1))
    Column(
        modifier.fillMaxWidth(),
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
            Icono3D(a.modulo, Modifier.padding(horizontal = 4.dp), 58.dp)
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
    Column(modifier.fillMaxWidth()) {
        hitos.forEach { h ->
            Row(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(vertical = Medidas.s),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                HojaFecha(h.cuando, h.reloj)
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
private fun HojaFecha(cuando: Instant, reloj: FechasEn) {
    val p = LocalPaleta.current
    val dia = reloj.diaDe(cuando)
    TopeLetra(1.15f) {
        Column(
            Modifier.width(52.dp).clip(RoundedCornerShape(14.dp)).background(p.superficie2),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                MESES_LARGOS[dia.monthValue - 1].take(3).uppercase(), style = MaterialTheme.typography.labelSmall, color = p.fondo,
                textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().background(p.texto).padding(vertical = 2.dp),
            )
            Text("${dia.dayOfMonth}", style = Dato.medio, color = p.texto, modifier = Modifier.padding(vertical = 2.dp))
        }
    }
}
