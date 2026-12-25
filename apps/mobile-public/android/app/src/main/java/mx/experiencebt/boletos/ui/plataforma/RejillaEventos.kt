package mx.experiencebt.boletos.ui.plataforma

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.ui.components.RadioMaqueta
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.PastillaEvento
import mx.experiencebt.boletos.ui.home.descripcionEvento
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/** La cartelera con fotos: dos tarjetas por renglón, tres en tableta horizontal. */
@Composable
internal fun RejillaEventos(lista: List<EventoResumen>, guardado: (EventoResumen) -> Boolean, menu: (EventoResumen) -> Unit, abrir: (EventoResumen) -> Unit) {
    val columnas = if (LocalAncho.current.doble) 3 else 2
    val aire = if (LocalAncho.current.grande) Medidas.l else Medidas.m
    Column(Modifier.padding(horizontal = Medidas.margen).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(aire)) {
        lista.chunked(columnas).forEach { renglon ->
            // Las tarjetas de un renglón miden lo mismo aunque un título ocupe dos líneas.
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(aire)) {
                renglon.forEach { e -> TarjetaCartelera(e, guardado(e), Modifier.weight(1f).fillMaxHeight(), { menu(e) }) { abrir(e) } }
                repeat(columnas - renglon.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TarjetaCartelera(e: EventoResumen, guardado: Boolean, modifier: Modifier, menu: () -> Unit, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val grande = LocalAncho.current.grande
    val pastilla = Cartelera.pastilla(e.venta, e.restantes)
    val varios = e.inicia != null && e.termina != null && Fechas.diaDe(e.termina, esFin = true) != Fechas.diaDe(e.inicia)
    val cuando = if (varios) Fechas.rango(e.inicia, e.termina) else e.inicia?.let { Fechas.diaCorto(it) }
    Column(
        modifier.superficie(RadioMaqueta)
            .combinedClickable(role = Role.Button, onClick = abrir, onLongClick = menu, onLongClickLabel = "Más opciones")
            .clearAndSetSemantics { contentDescription = descripcionEvento(e) + if (guardado) ", guardado" else "" },
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(if (grande) 1.6f else 1.1f).background(TintaCromo)) {
            ImagenCliente(e.imagen ?: e.cartel, null, Modifier.matchParentSize(), respaldo = {})
            // «A la venta» es lo normal: solo se dice lo que cambia algo.
            pastilla?.takeIf { it.texto != "A la venta" }?.let { Box(Modifier.padding(if (grande) Medidas.m else Medidas.s)) { PastillaEvento(it, sobreFoto = true) } }
        }
        Column(Modifier.padding(horizontal = if (grande) Medidas.l else Medidas.m, vertical = if (grande) 14.dp else Medidas.m)) {
            Text(e.titulo, style = if (grande) MaterialTheme.typography.titleLarge else MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(cuando, e.ciudad ?: e.sede).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                maxLines = 2, modifier = Modifier.padding(top = 2.dp),
            )
            e.precioMin?.takeIf { it > 0 }?.let { Text("Desde " + pesos(it), style = Dato.chico, color = p.texto, modifier = Modifier.padding(top = Medidas.s)) }
        }
    }
}
