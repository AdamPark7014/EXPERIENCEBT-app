package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.Image
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.components.CifraAjustada
import mx.experiencebt.mobile.ui.components.tarjetaEbt
import mx.experiencebt.mobile.ui.components.DatosDeTarjeta
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.event.EbtGlobo
import mx.experiencebt.mobile.ui.components.EbtFotoEvento
import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.diasHasta
import mx.experiencebt.mobile.ui.util.formatFechaLarga
import mx.experiencebt.mobile.ui.util.parseInstant
import mx.experiencebt.mobile.ui.util.statusLabel
import java.time.Duration
import java.time.Instant

/*
 * La composicion de la consola: que viene, que se cobro y que falta. Espejo de
 * `PlatformPiezas.swift`. Tiene que verse bien tambien con una sola venta en el mes.
 */

// ------------------------------------------------------------ lo que viene

/** Lo proximo que le pasa a un evento: abre su venta o se celebra. */
internal data class HitoEvento(val evento: EventCard, val fecha: Instant, val abreVenta: Boolean) {
    val dias: Int get() = diasHasta(fecha, zona = evento.timezone).coerceAtLeast(0)
    /** Ya empezo y no ha terminado. */
    val enCurso: Boolean get() = !abreVenta && fecha.isBefore(Instant.now())

    /** Junto al numero grande. Hoy no hay numero. */
    val rotulo: String get() = (if (dias == 1) "día" else "días") + if (abreVenta) " para abrir\nla venta" else " para\nel evento"
    val hoy: String get() = if (enCurso) "Está\npasando" else if (abreVenta) "Hoy abre\nla venta" else "Hoy es\nel evento"
    val faltan: String get() = when (dias) { 0 -> if (enCurso) "Ahora" else "Hoy"; 1 -> "1 día"; else -> "$dias días" }
    /** «Feria de Puebla 2027: 20 días para abrir su venta». */
    val enUnaLinea: String get() = evento.title + ": " +
        if (dias == 0) hoy.replace("\n", " ").lowercase() else faltan + if (abreVenta) " para abrir su venta" else " para el evento"
}

internal fun hitoDe(evento: EventCard, ahora: Instant = Instant.now()): HitoEvento? {
    val empieza = parseInstant(evento.startsAt) ?: return null
    // Lo que esta pasando va primero; lo que ya termino no cuenta.
    if (empieza.isBefore(ahora)) return HitoEvento(evento, empieza, abreVenta = false).takeIf { parseInstant(evento.endsAt)?.isAfter(ahora) == true }
    val venta = parseInstant(evento.salesStartAt)
    // Una apertura capturada para despues del evento es un error de captura.
    return if (evento.sale?.state.equals("ANNOUNCED", ignoreCase = true) && venta != null && venta.isAfter(ahora) && venta.isBefore(empieza)) {
        HitoEvento(evento, venta, abreVenta = true)
    } else {
        HitoEvento(evento, empieza, abreVenta = false)
    }
}

private val SIN_HITO = setOf("DRAFT", "CANCELLED", "CANCELED", "COMPLETED")

internal fun proximosHitos(eventos: List<EventCard>, organizationId: String?): List<HitoEvento> = eventos
    .filter { (organizationId == null || it.organization.id == organizationId) && it.status.uppercase() !in SIN_HITO }
    .mapNotNull { hitoDe(it) }
    .sortedBy { it.fecha }

private val VeloHito = Brush.verticalGradient(
    0f to Color.Black.copy(alpha = 0.42f), 0.28f to Color.Black.copy(alpha = 0.02f),
    0.42f to Color.Black.copy(alpha = 0.10f), 0.9f to Color.Black.copy(alpha = 0.84f),
)

/** El evento que sigue, con su arte a sangre y los dias que faltan. */
@Composable
internal fun PortadaHito(hito: HitoEvento, onClick: () -> Unit, modifier: Modifier = Modifier, arriba: Dp = 150.dp, pie: Dp = 42.dp) =
    PortadaEvento(hito.evento, hito, modifier, arriba, pie, alto = 400.dp, onClick = onClick)

/** La misma portada dentro del evento. Si ya paso o no tiene fecha, solo su nombre. */
@Composable
internal fun PortadaEvento(evento: EventCard, hito: HitoEvento?, modifier: Modifier = Modifier, arriba: Dp = 120.dp, pie: Dp = 42.dp, alto: Dp = 380.dp, onClick: (() -> Unit)? = null) {
    Box(modifier.fillMaxWidth().heightIn(min = alto).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)) {
        EbtFotoEvento(evento.image, Modifier.matchParentSize(), evento.title, 150.sp)
        Box(Modifier.matchParentSize().background(VeloHito))
        Column(
            Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = arriba, bottom = pie),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (hito != null && hito.dias > 0) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("${hito.dias}", style = MaterialTheme.typography.displayLarge.copy(fontSize = 84.sp, lineHeight = 78.sp), color = Color.White)
                    Text(hito.rotulo, style = MaterialTheme.typography.titleSmall, color = Color.White, modifier = Modifier.padding(start = 12.dp, bottom = 10.dp))
                }
            } else if (hito != null) {
                Text(hito.hoy, style = MaterialTheme.typography.displayLarge, color = Color.White)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(evento.title, style = MaterialTheme.typography.headlineSmall, color = Color.White, maxLines = 3, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOfNotNull(hito?.let { formatFechaLarga(it.fecha, evento.timezone) } ?: formatEventDate(evento.startsAt, evento.timezone), evento.venue?.name?.takeIf { hito?.abreVenta != true }).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f), modifier = Modifier.padding(top = 3.dp),
                    )
                }
                if (onClick != null) {
                    Spacer(Modifier.width(12.dp))
                    Box(Modifier.size(44.dp).background(Color.White, CircleShape), contentAlignment = Alignment.Center) {
                        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = Color.Black)
                    }
                }
            }
        }
    }
}

/** Entrada a un modulo: su icono y su nombre debajo. */
@Composable
internal fun EbtLanzador(nombre: String, @DrawableRes art: Int?, onClick: () -> Unit, modifier: Modifier = Modifier, globo: Int = 0) {
    Column(
        modifier.clip(RoundedCornerShape(EbtDimens.Radius)).clickable(role = Role.Button, onClick = onClick).padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box {
            if (art != null) Image(painterResource(art), contentDescription = null, modifier = Modifier.size(58.dp))
            if (globo > 0) EbtGlobo(globo, Modifier.align(Alignment.TopEnd).offset(x = 7.dp, y = (-5).dp))
        }
        // En un telefono angosto una palabra larga («Liquidaciones») se achica antes que partirse.
        val base = MaterialTheme.typography.labelMedium
        var escala by remember(nombre) { mutableStateOf(1f) }
        Text(
            nombre, style = base.copy(fontSize = base.fontSize * escala), color = EbtColors.Paper, textAlign = TextAlign.Center,
            maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp),
            onTextLayout = { r ->
                val corte = if (r.lineCount > 1) r.getLineEnd(0) else nombre.length
                if (corte in 1 until nombre.length && nombre[corte - 1] != ' ' && nombre[corte] != ' ' && escala > 0.7f) escala -= 0.06f
            },
        )
    }
}

/** Un evento en una lista corta: su foto y la cifra que hoy importa de el. */
@Composable
internal fun RenglonHito(foto: String?, titulo: String, linea: String?, cifra: String, pie: String, onClick: () -> Unit, color: Color = EbtColors.Paper) {
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        EbtFotoEvento(foto, Modifier.size(62.dp).clip(RoundedCornerShape(14.dp)), titulo)
        Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
            Text(titulo, style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!linea.isNullOrBlank()) Text(linea, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(cifra, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 20.sp), color = color, maxLines = 1)
            Text(pie, style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted)
        }
    }
}

@Composable
internal fun TituloSeccion(texto: String, modifier: Modifier = Modifier) {
    Text(texto, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 20.sp), color = EbtColors.Paper, modifier = modifier.padding(horizontal = EbtDimens.Gutter))
}

// ------------------------------------------------------------ lo que se cobro

/** La cifra del periodo con su grafica por dia. Es la unica superficie con color de la pantalla. */
@Composable
internal fun TarjetaVenta(
    titulo: String,
    cifra: String,
    puntos: List<EbtPunto>,
    modifier: Modifier = Modifier,
    fuerte: String? = null,
    suave: String? = null,
    alto: Dp = 40.dp,
    conEjes: Boolean = false,
    datos: List<Pair<String, String>> = emptyList(),
    detalle: String? = null,
    oscura: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    val tenue = Color.White.copy(alpha = 0.88f)
    Column(
        modifier.fillMaxWidth().tarjetaEbt(oscura)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).padding(18.dp),
    ) {
        Row {
            Column(Modifier.weight(1f)) {
                Text(titulo, style = MaterialTheme.typography.bodySmall, color = tenue)
                CifraAjustada(cifra)
                if (detalle != null) Text(detalle, style = MaterialTheme.typography.bodyMedium, color = Color.White, modifier = Modifier.padding(top = 2.dp))
            }
            Column(horizontalAlignment = Alignment.End) {
                if (fuerte != null) Text(fuerte, style = MaterialTheme.typography.titleSmall, color = Color.White)
                if (suave != null) Text(suave, style = MaterialTheme.typography.bodySmall, color = tenue)
            }
        }
        if (puntos.size > 1) {
            BarrasBlancas(puntos, alto)
            if (conEjes) Row(Modifier.fillMaxWidth().padding(top = 7.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                listOf(puntos.first(), puntos[puntos.size / 2], puntos.last()).forEach { Text(it.eje, style = MaterialTheme.typography.labelSmall, color = tenue) }
            }
        }
        DatosDeTarjeta(datos)
    }
}

/** Un dia sin venta deja su marca: se ve el mes entero aunque solo haya vendido uno. */
@Composable
private fun BarrasBlancas(puntos: List<EbtPunto>, alto: Dp) {
    val tope = puntos.maxOf { it.valor }.coerceAtLeast(0.01)
    Row(
        Modifier.padding(top = 8.dp).fillMaxWidth().height(alto),
        horizontalArrangement = Arrangement.spacedBy(if (puntos.size > 40) 1.5.dp else 4.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        puntos.forEach { punto ->
            val parte = (punto.valor.coerceAtLeast(0.0) / tope).toFloat()
            Box(
                Modifier.weight(1f).height(if (parte > 0f) (alto * parte).coerceAtLeast(6.dp) else 3.dp)
                    .background(Color.White.copy(alpha = if (parte > 0f) 1f else 0.28f), CircleShape),
            )
        }
    }
}

// ------------------------------------------------- como terminan las compras

/** En que quedo una compra. La API deja «pendiente» para siempre la que nadie termino de pagar. */
enum class CierreCompra(val filtro: String, val icono: ImageVector) {
    Pagada("Pagadas", Icons.Outlined.Check),
    SinTerminar("Sin terminar", Icons.Outlined.AccessTime),
    Rechazada("Rechazadas", Icons.Outlined.Close);

    val color: Color
        get() = when (this) {
            Pagada -> if (EbtColors.oscuro) Color(0xFF2FCB86) else Color(0xFF0B8A54)
            SinTerminar -> Color(0xFFF2B33D)
            Rechazada -> if (EbtColors.oscuro) Color(0xFFF0565B) else Color(0xFFE5484D)
        }

    companion object {
        /** El cobro se confirma dentro de estas horas; despues ya nadie va a pagarla. */
        private val Plazo: Duration = Duration.ofHours(6)

        fun de(status: String?): CierreCompra = when (status?.uppercase()) {
            "COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED" -> Pagada
            "FAILED", "CANCELLED", "CANCELED" -> Rechazada
            else -> SinTerminar
        }

        /** Lo que se dice de una orden en su renglon. */
        fun frase(status: String?, createdAt: String?, veces: Int): String = when (status?.uppercase()) {
            "COMPLETED" -> "Pagada"
            "REFUNDED" -> "Reembolsada"
            "PARTIALLY_REFUNDED" -> "Reembolso parcial"
            "CANCELLED", "CANCELED" -> if (veces > 1) "$veces canceladas" else "Cancelada"
            "FAILED" -> if (veces > 1) "$veces intentos rechazados" else "Pago rechazado"
            "PENDING" -> when {
                parseInstant(createdAt)?.let { Duration.between(it, Instant.now()) < Plazo } == true -> if (veces > 1) "$veces intentos, esperando el pago" else "Esperando el pago"
                veces > 1 -> "$veces sin terminar de pagar"
                else -> "No terminó de pagar"
            }
            else -> statusLabel(status)
        }
    }
}

data class ResumenCompras(val cuentas: Map<CierreCompra, Int> = emptyMap()) {
    val total: Int get() = cuentas.values.sum()
    val presentes: List<CierreCompra> get() = CierreCompra.entries.filter { cuenta(it) > 0 }
    fun cuenta(cierre: CierreCompra): Int = cuentas[cierre] ?: 0
}

/** Barra partida en pagadas, sin terminar y rechazadas. */
@Composable
internal fun BarraCompras(resumen: ResumenCompras, modifier: Modifier = Modifier, alto: Dp = 12.dp) {
    val total = resumen.total.coerceAtLeast(1)
    Row(modifier.fillMaxWidth().height(alto).clip(CircleShape), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        // Lo poco tambien se ve.
        resumen.presentes.forEach { Box(Modifier.weight((resumen.cuenta(it).toFloat() / total).coerceAtLeast(0.04f)).fillMaxHeight().background(it.color)) }
    }
}

// ------------------------------------------------------------------ cliente

/** De que cliente es lo que se ve. Un boton y no una fila de filtros: casi siempre son «Todos». */
@Composable
internal fun PildoraCliente(sobreFoto: Boolean = false) {
    val orgs by PlatformScope.orgs.collectAsState()
    val elegido by PlatformScope.selected.collectAsState()
    if (orgs.size < 2 && elegido == null) return
    EbtPildora(
        opciones = listOf<Pair<String?, String>>(null to "Todos los clientes") + orgs.map { it.id to it.name },
        elegida = elegido, corto = if (elegido == null && !sobreFoto) "Todos" else null, sobreFoto = sobreFoto,
    ) { PlatformScope.select(it) }
}

/** Lo elegido, y al tocarlo las demas opciones. */
@Composable
internal fun EbtPildora(opciones: List<Pair<String?, String>>, elegida: String?, modifier: Modifier = Modifier, que: String = "Cliente", ancho: Dp = 150.dp, corto: String? = null, sobreFoto: Boolean = false, onElegir: (String?) -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    val nombre = opciones.firstOrNull { it.first == elegida }?.second ?: "Elegir"
    val tinta = if (sobreFoto) Color.White else EbtColors.Paper
    Box(modifier) {
        Row(
            Modifier.height(48.dp).clip(CircleShape).clickable(role = Role.DropdownList) { abierto = true }
                .semantics { contentDescription = "$que: $nombre" }
                .padding(vertical = 4.dp).background(if (sobreFoto) Color.Black.copy(alpha = 0.5f) else EbtColors.SurfaceHigh, CircleShape)
                .fillMaxHeight().widthIn(max = if (sobreFoto) 230.dp else ancho).padding(start = 14.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(corto ?: nombre, style = MaterialTheme.typography.labelLarge, color = tinta, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = tinta, modifier = Modifier.padding(start = 2.dp).size(20.dp))
        }
        DropdownMenu(expanded = abierto, onDismissRequest = { abierto = false }, containerColor = EbtColors.Surface) {
            opciones.forEach { (id, texto) ->
                DropdownMenuItem(
                    text = { Text(texto, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper) },
                    trailingIcon = if (id == elegida) ({ Icon(Icons.Outlined.Check, contentDescription = "Elegido", tint = EbtColors.Paper) }) else null,
                    onClick = { abierto = false; onElegir(id) },
                )
            }
        }
    }
}
