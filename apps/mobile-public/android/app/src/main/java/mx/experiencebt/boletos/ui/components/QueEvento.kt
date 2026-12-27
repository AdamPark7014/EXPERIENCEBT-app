package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * De qué evento se trata, en un renglón: su foto, cuándo es y dónde. Sin [e] (aún no carga) usa la ficha del cliente.
 * Con letra muy grande la foto se quita: el nombre va primero.
 */
@Composable
fun QueEvento(e: Evento?, cat: EventoCatalogo, modifier: Modifier = Modifier, lado: Dp = 96.dp, conFoto: Boolean = true) {
    val p = LocalPaleta.current
    val titulo = e?.titulo ?: cat.titulo
    val inicia = e?.inicia
    val termina = e?.termina
    val cuando = when {
        e == null -> cat.fechas
        inicia == null -> ""
        termina != null && Fechas.diaDe(termina, esFin = true) != Fechas.diaDe(inicia) -> Fechas.rango(inicia, termina)
        else -> Fechas.larga(inicia)
    }
    val donde = if (e == null) cat.sede else {
        listOfNotNull(e.extra.sede?.nombre, e.extra.sede?.ciudad).filter { it.isNotBlank() }.distinct().joinToString(", ")
    }
    if (titulo.isBlank()) return
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, verticalAlignment = Alignment.CenterVertically) {
        if (conFoto && LocalDensity.current.fontScale < 1.6f) {
            val forma = Modifier.size(lado).clip(RoundedCornerShape(Medidas.radioTarjeta))
            ImagenCliente(e?.extra?.banner ?: e?.extra?.imagen ?: cat.portada, null, forma) { RespaldoEvento(titulo, forma) }
            Spacer(Modifier.width(Medidas.l))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (cuando.isNotBlank()) Text(cuando, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            if (donde.isNotBlank()) Text(donde, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}
