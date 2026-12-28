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
import androidx.compose.foundation.layout.offset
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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

/** Lo que el contenido se mete debajo de la barra, donde se desvanece. */
internal val VeloBarra = 22.dp

/** Barra de abajo: una cápsula que flota sobre el contenido, con la pestaña activa en su placa de cromo. */
@Composable
fun BarraInferior(pestanas: List<PestanaBarra>) {
    val p = LocalPaleta.current
    Box(
        Modifier.fillMaxWidth().background(Brush.verticalGradient(0f to p.fondo.copy(alpha = 0f), 0.36f to p.fondo)),
        contentAlignment = Alignment.TopCenter,
    ) {
        Row(
            Modifier.navigationBarsPadding().padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 8.dp).widthIn(max = 560.dp).fillMaxWidth()
                .shadow(14.dp, CircleShape, ambientColor = Color(0x330B1A33), spotColor = Color(0x660B1A33))
                .background(if (p.oscuro) Color(0xFF17191D) else Color.White, CircleShape).border(1.dp, p.linea, CircleShape).padding(5.dp).selectableGroup(),
        ) {
            pestanas.forEach { t ->
                val tinta = if (t.activa) TintaCromo else p.apagado
                Column(
                    Modifier.weight(1f).then(if (t.activa) Modifier.placaCromo() else Modifier.clip(CircleShape))
                        .selectable(selected = t.activa, role = Role.Tab, onClick = t.abrir).heightIn(min = 54.dp).padding(vertical = 5.dp)
                        .semantics { if (t.globo > 0) contentDescription = "${t.globo} por ver" },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    Box {
                        Icon(if (t.activa) t.iconoActivo else t.icono, null, Modifier.padding(horizontal = 10.dp).size(23.dp), tint = tinta)
                        if (t.globo > 0) Globo(t.globo, Modifier.align(Alignment.TopEnd).offset(y = (-4).dp))
                    }
                    // La letra no crece: así las etiquetas miden igual y ninguna se corta.
                    TopeLetra(1f) {
                        Text(
                            t.titulo, style = MaterialTheme.typography.bodySmall.copy(fontSize = 12.sp, lineHeight = 15.sp), color = tinta,
                            maxLines = 1, softWrap = false, modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
            }
        }
    }
}
