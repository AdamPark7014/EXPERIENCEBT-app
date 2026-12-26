package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.home.Globo
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/** Tinta sobre el cromo, la misma en claro y en oscuro. */
internal val TintaCromo = Color(0xFF14171C)

/** Una pestaña de la app. [globo] cuenta lo que falta por ver. */
class PestanaBarra(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector, val activa: Boolean, val globo: Int, val abrir: () -> Unit)

/** La placa de cromo del logo: marca la pestaña activa, en la barra del teléfono y en el menú de tableta. */
@Composable
internal fun Modifier.placaCromo(): Modifier =
    clip(CircleShape).background(Cromo.suave).border(1.dp, if (LocalPaleta.current.oscuro) Color.White.copy(alpha = 0.7f) else Color(0xFFC3C9D1), CircleShape)

/**
 * Barra inferior acoplada: va pegada al borde, con una línea arriba y sin sombra, así nunca tapa el contenido. La pestaña
 * activa lleva la pastilla de cromo detrás de su ícono.
 */
@Composable
fun BarraInferior(pestanas: List<PestanaBarra>) {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth().background(p.fondo)) {
        Divisor()
        Row(
            Modifier.align(Alignment.CenterHorizontally).navigationBarsPadding().widthIn(max = 560.dp).fillMaxWidth().selectableGroup(),
        ) {
            pestanas.forEach { t ->
                val tinta = if (t.activa) p.texto else p.apagado
                Column(
                    Modifier.weight(1f).selectable(selected = t.activa, role = Role.Tab, onClick = t.abrir)
                        .heightIn(min = 58.dp).padding(top = 6.dp, bottom = 5.dp)
                        .semantics { if (t.globo > 0) contentDescription = "${t.globo} por ver" },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Box {
                        Box(
                            Modifier.then(if (t.activa) Modifier.placaCromo() else Modifier).padding(horizontal = 16.dp, vertical = 3.dp),
                        ) { Icon(if (t.activa) t.iconoActivo else t.icono, null, Modifier.size(24.dp), tint = if (t.activa) TintaCromo else tinta) }
                        if (t.globo > 0) Globo(t.globo, Modifier.align(Alignment.TopEnd))
                    }
                    // La letra no crece: así las etiquetas miden igual y ninguna se corta.
                    TopeLetra(1f) { Text(t.titulo, style = MaterialTheme.typography.bodySmall, color = tinta, maxLines = 1, softWrap = false) }
                }
            }
        }
    }
}
