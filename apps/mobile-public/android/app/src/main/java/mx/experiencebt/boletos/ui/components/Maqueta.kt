package mx.experiencebt.boletos.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/** Vidrio oscuro para ir sobre fotos y escenas (la misma tinta en claro y en oscuro). */
internal val VidrioFoto = Color(0xB30B0D12)

/**
 * Botón redondo de las pantallas de compra y de boletos (volver, cerrar, enviar). Con [vidrio] va sobre una foto o la
 * escena 3D; sin él, sobre el fondo de la pantalla. Objetivo táctil de 48 por omisión (nunca menos de 44).
 */
@Composable
fun BotonRedondo(
    icono: ImageVector,
    descripcion: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    vidrio: Boolean = false,
    lado: Dp = 48.dp,
) {
    val p = LocalPaleta.current
    Box(
        modifier
            .size(lado)
            .then(if (vidrio) Modifier else Modifier.shadow(if (p.oscuro) 0.dp else 2.dp, CircleShape, clip = false, ambientColor = Color.Black.copy(alpha = 0.06f)))
            .clip(CircleShape)
            .background(if (vidrio) VidrioFoto else p.superficie)
            .then(if (!vidrio && p.oscuro) Modifier.border(1.dp, p.linea, CircleShape) else Modifier)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = descripcion },
        contentAlignment = Alignment.Center,
    ) {
        Icon(icono, null, tint = if (vidrio) Color.White else p.texto, modifier = Modifier.size(22.dp))
    }
}

/** Píldora de vidrio sobre la escena o una foto: ícono opcional y una línea de texto (toca si lleva [onClick]). */
@Composable
fun PildoraVidrio(
    texto: String,
    modifier: Modifier = Modifier,
    icono: ImageVector? = null,
    onClick: (() -> Unit)? = null,
) {
    Row(
        modifier
            .heightIn(min = if (onClick != null) 44.dp else 32.dp)
            .clip(CircleShape)
            .background(VidrioFoto)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = 14.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = Color.White, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(
            texto, style = MaterialTheme.typography.labelMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

/** Píldora de texto sobre el fondo de la pantalla (chip de la hoja, reloj del apartado). */
@Composable
fun PildoraTexto(texto: String, modifier: Modifier = Modifier, icono: ImageVector? = null, color: Color = LocalPaleta.current.texto) {
    val p = LocalPaleta.current
    Row(
        modifier
            .heightIn(min = 36.dp)
            .clip(CircleShape)
            .background(p.superficie)
            .then(if (p.oscuro) Modifier.border(1.dp, p.linea, CircleShape) else Modifier)
            .padding(horizontal = 14.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = color, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelMedium, color = color, maxLines = 1)
    }
}


/** Forma de boleto: esquinas redondas y dos muescas a la altura [corteY] (en px; la de la perforación). */
class FormaPase(private val radio: Dp = 24.dp, private val muesca: Dp = 12.dp, private val corteY: Float = 0f) : androidx.compose.ui.graphics.Shape {
    override fun createOutline(
        size: androidx.compose.ui.geometry.Size,
        layoutDirection: androidx.compose.ui.unit.LayoutDirection,
        density: androidx.compose.ui.unit.Density,
    ): androidx.compose.ui.graphics.Outline {
        val r = with(density) { radio.toPx() }
        val m = with(density) { muesca.toPx() }
        val base = androidx.compose.ui.graphics.Path().apply {
            addRoundRect(
                androidx.compose.ui.geometry.RoundRect(
                    androidx.compose.ui.geometry.Rect(0f, 0f, size.width, size.height),
                    androidx.compose.ui.geometry.CornerRadius(r),
                ),
            )
        }
        if (corteY <= m || corteY >= size.height - m) return androidx.compose.ui.graphics.Outline.Generic(base)
        val cortes = androidx.compose.ui.graphics.Path().apply {
            addOval(androidx.compose.ui.geometry.Rect(-m, corteY - m, m, corteY + m))
            addOval(androidx.compose.ui.geometry.Rect(size.width - m, corteY - m, size.width + m, corteY + m))
        }
        return androidx.compose.ui.graphics.Outline.Generic(
            androidx.compose.ui.graphics.Path.combine(androidx.compose.ui.graphics.PathOperation.Difference, base, cortes),
        )
    }
}

/** «jue 22 abr 2027 · 10:00» solo se parte en el « · »: la hora o el día nunca quedan cortados a la mitad. */
fun fechaSinRomper(texto: String): String = texto.split(" · ").joinToString(" · ") { it.replace(' ', '\u00A0') }
