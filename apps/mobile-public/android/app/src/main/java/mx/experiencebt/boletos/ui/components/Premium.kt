package mx.experiencebt.boletos.ui.components

import android.provider.Settings
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.theme.LocalPaleta

private val paradasCromo = arrayOf(
    0f to Color(0xFF8E96A1), 0.12f to Color.White, 0.3f to Color(0xFFB4BBC4), 0.5f to Color(0xFF6E7681),
    0.68f to Color(0xFFF1F4F7), 0.85f to Color(0xFF9AA2AD), 1f to Color(0xFF8E96A1),
)

/** Filo de cromo con un destello que recorre el borde; quieto si el sistema tiene las animaciones apagadas. */
@Composable
fun Modifier.bordeCromo(radio: Dp, grosor: Dp = 1.5.dp): Modifier {
    val ctx = LocalContext.current
    val quieto = remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val t = rememberInfiniteTransition(label = "cromo")
    val giro by t.animateFloat(0f, 360f, infiniteRepeatable(tween(6000, easing = LinearEasing), RepeatMode.Restart), label = "giro")
    return this.drawWithContent {
        drawContent()
        val g = grosor.toPx()
        val r = radio.toPx()
        drawRoundRect(
            brush = Brush.sweepGradient(
                colorStops = paradasCromo.map { (pos, c) -> ((pos + (if (quieto) 35f else giro) / 360f) % 1f) to c }
                    .sortedBy { it.first }.toTypedArray(),
                center = center,
            ),
            topLeft = Offset(g / 2, g / 2),
            size = androidx.compose.ui.geometry.Size(size.width - g, size.height - g),
            cornerRadius = CornerRadius(r - g / 2),
            style = Stroke(g),
        )
    }
}

/** Píldora de vidrio oscuro para ir sobre fotos. */
@Composable
fun PastillaVidrio(texto: String, icono: ImageVector? = null) {
    Row(
        Modifier
            .clip(RoundedCornerShape(50))
            .background(Color.Black.copy(alpha = 0.42f))
            .border(1.dp, Color.White.copy(alpha = 0.2f), RoundedCornerShape(50))
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = Color.White, modifier = Modifier.size(15.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelMedium, color = Color.White)
    }
}

/** Título grande de sección con la raya de su color encima (canon ARTA/NEXARA). */
@Composable
fun TituloSeccion(texto: String, color: Color, modifier: Modifier = Modifier, subtitulo: String? = null) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(Modifier.width(30.dp).height(4.dp).clip(RoundedCornerShape(50)).background(color))
        Text(texto, style = MaterialTheme.typography.displaySmall, color = p.texto, modifier = Modifier.semantics { heading() })
        if (subtitulo != null) Text(subtitulo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
    }
}
