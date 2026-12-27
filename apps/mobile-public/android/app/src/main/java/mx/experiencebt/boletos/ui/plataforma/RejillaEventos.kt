package mx.experiencebt.boletos.ui.plataforma

import mx.experiencebt.boletos.ui.home.desde
import mx.experiencebt.boletos.ui.home.cuandoEs
import mx.experiencebt.boletos.ui.home.avisoVenta
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import mx.experiencebt.boletos.ui.home.abreEvento
import androidx.compose.foundation.background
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.RespaldoEvento
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.ui.components.TintaCromo
import mx.experiencebt.boletos.ui.home.PastillaEvento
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

/** Foto y, debajo, nombre, cuándo y dónde, y desde cuánto. Sin caja. */
@Composable
private fun TarjetaCartelera(e: EventoResumen, guardado: Boolean, modifier: Modifier, menu: () -> Unit, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val grande = LocalAncho.current.grande
    Column(modifier.abreEvento(e, guardado, menu, abrir)) {
        Box(Modifier.fillMaxWidth().aspectRatio(if (grande) 1.6f else 1.1f).clip(RoundedCornerShape(Medidas.radioTarjeta)).background(TintaCromo)) {
            ImagenCliente(e.imagen ?: e.cartel, null, Modifier.matchParentSize()) { RespaldoEvento(e.titulo, Modifier.matchParentSize(), e.cliente?.marca) }
            avisoVenta(e)?.let { Box(Modifier.padding(if (grande) Medidas.m else Medidas.s)) { PastillaEvento(it, sobreFoto = true) } }
        }
        Column(Modifier.padding(top = Medidas.s, bottom = Medidas.m)) {
            Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(cuandoEs(e), e.ciudad ?: e.sede).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2)
            desde(e)?.takeIf { e.restantes != 0 }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = p.texto, modifier = Modifier.padding(top = 2.dp)) }
        }
    }
}
