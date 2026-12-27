package mx.experiencebt.boletos.ui.home

import mx.experiencebt.boletos.ui.wallet.LocalClienteApp
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.clickable
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.foundation.layout.height
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.ui.semantics.clearAndSetSemantics
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.wallet.FondoEvento
import mx.experiencebt.boletos.ui.wallet.ConClienteApp
import java.time.Instant
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.AppModelo
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import mx.experiencebt.boletos.ui.components.Divisor
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyRow
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.TituloSeccion
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.Column
import mx.experiencebt.boletos.ui.components.TopeLetra
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.RespaldoEvento
import mx.experiencebt.boletos.ui.components.TintaCromo
import mx.experiencebt.boletos.ui.theme.Medidas
import androidx.compose.foundation.shape.RoundedCornerShape
import mx.experiencebt.boletos.ui.components.Ancho
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Box
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.data.cliente.texto
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.PastillaVenta
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.pesos
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.combinedClickable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.runtime.Composable
import androidx.compose.foundation.ExperimentalFoundationApi
import mx.experiencebt.boletos.data.cliente.EventoResumen
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.dp

/** Adelanta el detalle de un evento en cuanto el dedo se posa en su tarjeta: al abrir, ya está. */
internal val LocalAdelantar = staticCompositionLocalOf<(EventoResumen) -> Unit> { {} }

/** Toda la pieza abre el evento; un toque largo abre su menú. Al posar el dedo se adelanta el detalle. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun Modifier.abreEvento(e: EventoResumen, guardado: Boolean = false, menu: (() -> Unit)? = null, abrir: () -> Unit): Modifier {
    val toque = remember { MutableInteractionSource() }
    val adelantar = LocalAdelantar.current
    LaunchedEffect(toque, e.host, e.slug) { toque.interactions.collect { if (it is PressInteraction.Press) adelantar(e) } }
    return combinedClickable(
        toque, LocalIndication.current, role = Role.Button, onClick = abrir, onLongClick = menu, onLongClickLabel = if (menu != null) "Más opciones" else null,
    ).clearAndSetSemantics {
        contentDescription = descripcionEvento(e) + if (guardado) ", guardado" else ""
        role = Role.Button
        onClick("Abrir") { abrir(); true }
        if (menu != null) customActions = listOf(CustomAccessibilityAction("Más opciones") { menu(); true })
    }
}

/** «Desde $450 más cargos»: la cartelera solo trae el precio de lista. */
internal fun desde(e: EventoResumen): String? = e.precioMin?.takeIf { it > 0 }?.let { "Desde ${pesos(it)} más cargos" }

/** «22 abr – 9 may 2027» si dura varios días; si no, «sáb 20 feb». */
internal fun cuandoEs(e: EventoResumen): String? {
    val i = e.inicia ?: return null
    return if (e.termina != null && Fechas.diaDe(e.termina, esFin = true) != Fechas.diaDe(i)) Fechas.rango(i, e.termina) else Fechas.diaCorto(i)
}

/** Lo que cambia algo de la venta (últimos, preventa, muy pronto, agotado); «A la venta» es lo normal y no se dice. */
internal fun avisoVenta(e: EventoResumen): PastillaVenta? = Cartelera.pastilla(e.venta, e.restantes)?.takeIf { it.texto != "A la venta" }

/** El cartel: la foto entera con nombre, fecha y sede, y desde cuánto. No lleva botón: todo él abre el evento. */
@Composable
internal fun Cartel(e: EventoResumen, modifier: Modifier = Modifier, abrir: () -> Unit) {
    val ancho = LocalAncho.current
    Box(
        modifier.fillMaxWidth().aspectRatio(when (ancho) { Ancho.Telefono -> 0.98f; Ancho.Tableta -> 1.75f; Ancho.Escritorio -> 2.3f })
            .clip(RoundedCornerShape(Medidas.radioPase)).background(TintaCromo).abreEvento(e, abrir = abrir),
    ) {
        // A lo ancho va la foto; el cartel vertical saldría cortado.
        ImagenCliente(if (ancho.grande) e.imagen ?: e.cartel else e.cartel ?: e.imagen, null, Modifier.matchParentSize()) {
            RespaldoEvento(e.titulo, Modifier.matchParentSize(), e.cliente?.marca, discreto = true)
        }
        Box(
            Modifier.matchParentSize().background(
                Brush.verticalGradient(0.4f to Color.Transparent, 0.75f to Color.Black.copy(alpha = 0.7f), 1f to Color.Black.copy(alpha = 0.9f)),
            ),
        )
        avisoVenta(e)?.let { Box(Modifier.padding(Medidas.l)) { PastillaEvento(it, sobreFoto = true) } }
        TopeLetra(1.3f) {
            Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(if (ancho.grande) 28.dp else 20.dp)) {
                Text(
                    e.titulo, style = if (ancho.grande) MaterialTheme.typography.displaySmall else MaterialTheme.typography.headlineMedium,
                    color = Color.White, maxLines = 3, overflow = TextOverflow.Ellipsis,
                )
                Text(
                    listOfNotNull(cuandoEs(e)?.replaceFirstChar(Char::uppercase), e.sede ?: e.ciudad).joinToString(" · "),
                    style = MaterialTheme.typography.bodyLarge, color = Color.White.copy(alpha = 0.9f), maxLines = 2, modifier = Modifier.padding(top = Medidas.xs),
                )
                desde(e)?.takeIf { e.restantes != 0 }?.let {
                    Text(
                        it, style = MaterialTheme.typography.labelLarge, color = TintaCromo,
                        modifier = Modifier.padding(top = Medidas.m).clip(CircleShape).background(Color.White).padding(horizontal = 14.dp, vertical = 8.dp),
                    )
                }
            }
        }
    }
}

/** Título de un carril o de una lista, con «Ver todo» si hay más. */
@Composable
internal fun EncabezadoCarril(texto: String, verTodo: (() -> Unit)? = null) {
    Row(
        Modifier.fillMaxWidth().padding(start = Medidas.margen, end = Medidas.s, top = Medidas.l, bottom = Medidas.xs).heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TituloSeccion(texto, Modifier.weight(1f))
        if (verTodo != null) BotonTexto("Ver todo", onClick = verTodo, color = LocalPaleta.current.acentoTexto)
    }
}

/** Fotos que corren de lado: nombre y fecha debajo, sin tarjeta. */
@Composable
internal fun Carril(lista: List<EventoResumen>, abrir: (EventoResumen) -> Unit) {
    val p = LocalPaleta.current
    LazyRow(contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
        items(lista, key = { it.host + it.id }) { e ->
            Column(Modifier.width(172.dp).abreEvento(e) { abrir(e) }) {
                val foto = Modifier.size(172.dp, 128.dp).clip(RoundedCornerShape(Medidas.radioTarjeta))
                ImagenCliente(e.imagen ?: e.cartel, null, foto) { RespaldoEvento(e.titulo, foto, e.cliente?.marca) }
                Text(
                    e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = Medidas.s),
                )
                cuandoEs(e)?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = p.apagado) }
            }
        }
    }
}

/** Un evento en la lista: foto, nombre, cuándo y dónde, y desde cuánto. Plano, con línea entre uno y otro. */
@Composable
internal fun FilaCartelera(e: EventoResumen, guardado: Boolean, divisor: Boolean, menu: () -> Unit, modifier: Modifier = Modifier, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth()) {
        if (divisor) Divisor(sangria = 86.dp)
        Row(Modifier.fillMaxWidth().abreEvento(e, guardado, menu, abrir).padding(vertical = Medidas.m), verticalAlignment = Alignment.CenterVertically) {
            val foto = Modifier.size(74.dp).clip(RoundedCornerShape(Medidas.radioTarjeta))
            ImagenCliente(e.cartel ?: e.imagen, null, foto) { RespaldoEvento(e.titulo, foto, e.cliente?.marca) }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(listOfNotNull(cuandoEs(e), e.ciudad ?: e.sede).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2)
                val linea = listOfNotNull(avisoVenta(e)?.texto, desde(e).takeIf { e.restantes != 0 })
                if (linea.isNotEmpty()) Text(linea.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = p.texto, modifier = Modifier.padding(top = 2.dp))
            }
            if (guardado) {
                Spacer(Modifier.width(Medidas.s))
                Icon(Icons.Filled.Favorite, null, Modifier.size(18.dp), tint = p.apagado)
            }
        }
    }
}

/** El hueco de una fila mientras llega, con sus mismas medidas. */
@Composable
internal fun EsqueletoEvento() {
    val p = LocalPaleta.current
    Row(Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.m).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(74.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)).background(p.superficie2))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medidas.s)) {
            Box(Modifier.fillMaxWidth(0.8f).height(16.dp).clip(CircleShape).background(p.superficie2))
            Box(Modifier.fillMaxWidth(0.5f).height(12.dp).clip(CircleShape).background(p.superficie2))
        }
    }
}

/** El próximo boleto en una franja: qué es, en cuánto y su QR a un toque. */
@Composable
internal fun FranjaBoleto(modelo: AppModelo, o: OrdenGuardada, modifier: Modifier = Modifier, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val cuando = o.iniciaEn?.takeIf { it.isAfter(Instant.now()) }?.let { cuantoFalta(it) }
    TopeLetra(1.4f) {
        Row(
            modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(if (p.oscuro) p.superficie2 else TintaCromo)
                .clickable(role = Role.Button, onClickLabel = "Abrir el código QR", onClick = abrir).padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ConClienteApp(modelo) {
                // El boleto de otro cliente no trae foto: el color de su marca con el ícono.
                Box(Modifier.size(52.dp).clip(RoundedCornerShape(Medidas.radioFila)), contentAlignment = Alignment.Center) {
                    FondoEvento(o, Modifier.matchParentSize())
                    val cli = LocalClienteApp.current(o)
                    if (o.host != cli.host || cli.portada == null) Icon(Icons.Outlined.ConfirmationNumber, null, Modifier.size(26.dp), tint = Color.White)
                }
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text(
                    listOfNotNull("Tu próximo boleto", cuando).joinToString(" · "), style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.75f), maxLines = 2,
                )
                Text(o.titulo, style = MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.width(Medidas.m))
            Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(Cromo.brocha(132f, 132f)), contentAlignment = Alignment.Center) {
                Icon(if (o.qrListo) Icons.Outlined.QrCode2 else Icons.Outlined.ConfirmationNumber, null, Modifier.size(26.dp), tint = TintaCromo)
            }
        }
    }
}
