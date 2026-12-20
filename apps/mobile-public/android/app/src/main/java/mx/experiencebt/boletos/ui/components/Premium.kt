package mx.experiencebt.boletos.ui.components

import android.provider.Settings
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private val paradasCromo = arrayOf(
    0f to Color(0xFF8E96A1), 0.12f to Color.White, 0.3f to Color(0xFFB4BBC4), 0.5f to Color(0xFF6E7681),
    0.68f to Color(0xFFF1F4F7), 0.85f to Color(0xFF9AA2AD), 1f to Color(0xFF8E96A1),
)

/** true si el sistema tiene las animaciones apagadas (Accesibilidad › Quitar animaciones). */
@Composable
fun movimientoReducido(): Boolean {
    val ctx = LocalContext.current
    return remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/** Filo de cromo del pase con un destello que recorre el borde; quieto con movimiento reducido. */
@Composable
fun Modifier.bordeCromo(radio: Dp, grosor: Dp = 1.5.dp): Modifier {
    val quieto = movimientoReducido()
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

/** Píldora de vidrio oscuro para ir sobre fotos (sin borde: el vidrio basta). */
@Composable
fun PastillaVidrio(texto: String, modifier: Modifier = Modifier, icono: ImageVector? = null) {
    Row(
        modifier
            .clip(RoundedCornerShape(50))
            .background(Color.Black.copy(alpha = 0.5f))
            .padding(horizontal = 10.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = Color.White, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelSmall, color = Color.White, maxLines = 1)
    }
}
