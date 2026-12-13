package mx.experiencebt.boletos.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.LocalPaleta

/** Píldora metálica: el botón principal de ExperienceBT (texto grafito sobre cromo). */
@Composable
fun BotonCromo(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    habilitado: Boolean = true,
    cargando: Boolean = false,
    icono: ImageVector? = null,
) {
    val p = LocalPaleta.current
    val haptica = LocalHapticFeedback.current
    val fuente = remember { MutableInteractionSource() }
    val presionado by fuente.collectIsPressedAsState()
    val escala by animateFloatAsState(if (presionado) 0.97f else 1f, label = "presion")
    val activo = habilitado && !cargando
    Box(
        modifier = modifier
            .heightIn(min = 52.dp)
            .scale(escala)
            .clip(CircleShape)
            .background(if (habilitado) Cromo.boton else androidx.compose.ui.graphics.SolidColor(p.superficie2))
            .border(1.dp, if (habilitado) Color(0xFF9AA2AD).copy(alpha = if (p.oscuro) 0.35f else 0.6f) else p.linea, CircleShape)
            .clickable(
                interactionSource = fuente,
                indication = null,
                enabled = activo,
                role = Role.Button,
            ) {
                haptica.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onClick()
            }
            .padding(horizontal = 22.dp, vertical = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (cargando) {
            CircularProgressIndicator(Modifier.size(22.dp), color = p.sobreCromo, strokeWidth = 2.5.dp)
        } else {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                if (icono != null) {
                    Icon(icono, null, tint = if (habilitado) p.sobreCromo else p.apagado, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                }
                Text(
                    texto,
                    style = MaterialTheme.typography.labelLarge,
                    color = if (habilitado) p.sobreCromo else p.apagado,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

/** Botón secundario: vidrio con filo, mismo alto que el principal. */
@Composable
fun BotonVidrio(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icono: ImageVector? = null,
) {
    val p = LocalPaleta.current
    Row(
        modifier = modifier
            .heightIn(min = 52.dp)
            .clip(CircleShape)
            .background(p.superficie)
            .border(1.dp, p.linea, CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = p.texto, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelLarge, color = p.texto)
    }
}

/** Etiqueta en mayúsculas espaciadas (la «Geist Mono» del corporativo, aquí en Geist). */
@Composable
fun Etiqueta(texto: String, modifier: Modifier = Modifier, color: Color = LocalPaleta.current.apagado) {
    Text(
        texto.uppercase(), style = MaterialTheme.typography.labelSmall, color = color, modifier = modifier,
        maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
    )
}

/**
 * Piezas de diseño fijo (portada, pase con QR, barra de pestañas) crecen con la letra del usuario hasta [maximo]
 * y no más, como la barra de pestañas y los pases de Wallet en iOS; el resto de la app sigue la letra completa.
 */
@Composable
fun TopeLetra(maximo: Float, contenido: @Composable () -> Unit) {
    val d = androidx.compose.ui.platform.LocalDensity.current
    androidx.compose.runtime.CompositionLocalProvider(
        androidx.compose.ui.platform.LocalDensity provides androidx.compose.ui.unit.Density(d.density, d.fontScale.coerceAtMost(maximo)),
        content = contenido,
    )
}

@Composable
fun Pastilla(texto: String, modifier: Modifier = Modifier, icono: ImageVector? = null, tinta: Color? = null) {
    val p = LocalPaleta.current
    val color = when {
        tinta == null -> p.texto
        p.oscuro || tinta == Color.White -> tinta
        else -> oscurecer(tinta, 0.55f)
    }
    Row(
        modifier
            .clip(CircleShape)
            .background(if (tinta != null) tinta.copy(alpha = if (p.oscuro) 0.16f else 0.12f) else p.superficie2)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = color, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelMedium, color = color)
    }
}

/** Cuadro de ícono a color sobre su tinta (identidad por módulo, nunca gris). */
@Composable
fun IconoTinta(icono: ImageVector, color: Color, modifier: Modifier = Modifier, lado: Dp = 48.dp) {
    val p = LocalPaleta.current
    Box(
        modifier
            .size(lado)
            .clip(RoundedCornerShape(lado * 0.3f))
            .background(color.copy(alpha = if (p.oscuro) 0.18f else 0.14f)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icono, null, tint = if (p.oscuro) color else oscurecer(color), modifier = Modifier.size(lado * 0.5f))
    }
}

/** Oscurece un acento vivo para que pase 3:1 sobre fondo claro. */
fun oscurecer(c: Color, f: Float = 0.62f): Color = Color(c.red * f, c.green * f, c.blue * f, c.alpha)

@Composable
fun MarcaEbt(modifier: Modifier = Modifier, lado: Dp = 28.dp) {
    Image(painterResource(R.drawable.ebt_marca), contentDescription = null, modifier = modifier.size(lado))
}

/** Encabezado de la app: el boleto de ExperienceBT y su nombre, arriba del Inicio. */
@Composable
fun EncabezadoMarca(modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) { heading() }, verticalAlignment = Alignment.CenterVertically) {
        MarcaEbt(lado = 36.dp)
        Spacer(Modifier.width(10.dp))
        Column {
            Text("ExperienceBT", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = p.texto)
            Text("Boletos oficiales", style = MaterialTheme.typography.labelMedium, color = p.apagado)
        }
    }
}

/** Sello de plataforma, el mismo pie que llevan las tiendas de los clientes. */
@Composable
fun SelloEbt(modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    Row(modifier.fillMaxWidth().padding(vertical = 20.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        MarcaEbt(lado = 18.dp)
        Spacer(Modifier.width(8.dp))
        Text("Tecnología desarrollada por ExperienceBT", style = MaterialTheme.typography.labelMedium, color = p.apagado)
    }
}

/** Tarjeta lisa: superficie con filo, sin sombra pesada. */
@Composable
fun Tarjeta(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    relleno: PaddingValues = PaddingValues(18.dp),
    content: @Composable () -> Unit,
) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(22.dp)
    Box(
        modifier
            .clip(forma)
            .background(p.superficie)
            .border(BorderStroke(1.dp, p.linea), forma)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(relleno),
    ) { content() }
}

/** Forma de boleto: esquinas redondas y dos muescas a la altura de la perforación. */
class FormaBoleto(private val radio: Dp = 22.dp, private val muesca: Dp = 12.dp, private val corteY: Float = 0.62f) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val r = with(density) { radio.toPx() }
        val m = with(density) { muesca.toPx() }
        val base = Path().apply { addRoundRect(RoundRect(Rect(0f, 0f, size.width, size.height), CornerRadius(r))) }
        val y = size.height * corteY
        val cortes = Path().apply {
            addOval(Rect(-m, y - m, m, y + m))
            addOval(Rect(size.width - m, y - m, size.width + m, y + m))
        }
        return Outline.Generic(Path.combine(PathOperation.Difference, base, cortes))
    }
}

/** Perforación del boleto: línea punteada a todo lo ancho. */
@Composable
fun Perforacion(color: Color, modifier: Modifier = Modifier) {
    androidx.compose.foundation.Canvas(modifier.fillMaxWidth().height(2.dp)) {
        drawLine(
            color = color,
            start = androidx.compose.ui.geometry.Offset(0f, size.height / 2),
            end = androidx.compose.ui.geometry.Offset(size.width, size.height / 2),
            strokeWidth = size.height,
            cap = androidx.compose.ui.graphics.StrokeCap.Round,
            pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(2f, 14f)),
        )
    }
}

fun pesos(monto: Double): String {
    val entero = monto % 1.0 == 0.0
    val f = java.text.NumberFormat.getCurrencyInstance(java.util.Locale("es", "MX"))
    f.maximumFractionDigits = if (entero) 0 else 2
    f.minimumFractionDigits = if (entero) 0 else 2
    return f.format(monto)
}
