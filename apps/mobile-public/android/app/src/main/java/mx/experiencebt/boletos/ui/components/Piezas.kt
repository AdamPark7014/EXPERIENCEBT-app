package mx.experiencebt.boletos.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

// --- Botones ----------------------------------------------------------------------------
// Uno primario por pantalla (rosa, 52 de alto, ancho completo), secundario tonal neutro y terciario de texto.
// Todos con estado presionado visible (escala 0.98) y objetivo táctil de 48 o más.

@Composable
private fun escalaPresion(fuente: MutableInteractionSource): Float {
    val presionado by fuente.collectIsPressedAsState()
    val escala by animateFloatAsState(if (presionado) 0.98f else 1f, tween(120), label = "presion")
    return escala
}

/** El botón primario de la pantalla: relleno rosa mexicano, texto blanco, háptico ligero. */
@Composable
fun BotonPrimario(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    cargando: Boolean = false,
    habilitado: Boolean = true,
    icono: ImageVector? = null,
    /** Flecha o ícono al final del texto («Elegir lugares ›»). */
    iconoFinal: ImageVector? = null,
) {
    val p = LocalPaleta.current
    val haptica = LocalHapticFeedback.current
    val fuente = remember { MutableInteractionSource() }
    val escala = escalaPresion(fuente)
    val activo = habilitado && !cargando
    Box(
        modifier = modifier
            .heightIn(min = 52.dp)
            .graphicsLayer { scaleX = escala; scaleY = escala }
            .clip(CircleShape)
            .then(if (habilitado && p.cta != null) Modifier.background(p.cta) else Modifier.background(if (habilitado) p.acento else p.superficie2))
            .clickable(interactionSource = fuente, indication = null, enabled = activo, role = Role.Button) {
                haptica.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onClick()
            }
            .padding(horizontal = 20.dp, vertical = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (cargando) {
            CircularProgressIndicator(Modifier.size(22.dp), color = p.sobreAcento, strokeWidth = 2.5.dp)
        } else {
            ContenidoBoton(texto, icono, if (habilitado) p.sobreAcento else p.apagado, iconoFinal)
        }
    }
}

/** Secundario: tonal neutro (superficie elevada, texto en tinta). */
@Composable
fun BotonTonal(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icono: ImageVector? = null,
    cargando: Boolean = false,
    colorTexto: Color = LocalPaleta.current.texto,
) {
    val p = LocalPaleta.current
    val fuente = remember { MutableInteractionSource() }
    val escala = escalaPresion(fuente)
    Box(
        modifier = modifier
            .heightIn(min = 52.dp)
            .graphicsLayer { scaleX = escala; scaleY = escala }
            .clip(CircleShape)
            .background(p.superficie2)
            .clickable(interactionSource = fuente, indication = null, enabled = !cargando, role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (cargando) {
            CircularProgressIndicator(Modifier.size(22.dp), color = colorTexto, strokeWidth = 2.5.dp)
        } else {
            ContenidoBoton(texto, icono, colorTexto)
        }
    }
}

/** Terciario: solo texto (objetivo de 48), con capa al presionar. */
@Composable
fun BotonTexto(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icono: ImageVector? = null,
    color: Color = LocalPaleta.current.texto,
) {
    Row(
        modifier
            .heightIn(min = 48.dp)
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = color, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelLarge, color = color, textAlign = TextAlign.Center)
    }
}

@Composable
private fun ContenidoBoton(texto: String, icono: ImageVector?, color: Color, iconoFinal: ImageVector? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        if (icono != null) {
            Icon(icono, null, tint = color, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelLarge, color = color, textAlign = TextAlign.Center, modifier = Modifier.weight(1f, fill = false))
        if (iconoFinal != null) {
            Spacer(Modifier.width(6.dp))
            Icon(iconoFinal, null, tint = color, modifier = Modifier.size(20.dp))
        }
    }
}

// --- Texto ------------------------------------------------------------------------------

/** Título grande de pantalla (Inter Tight 800, 34), con una acción opcional a la derecha (p. ej. «Agregar»). */
@Composable
fun TituloGrande(
    texto: String,
    modifier: Modifier = Modifier,
    subtitulo: String? = null,
    accion: (@Composable RowScope.() -> Unit)? = null,
) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth().padding(top = Medidas.m, bottom = Medidas.l)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            // Como el título grande de iOS: crece con la letra del sistema hasta 1.3× y no más; a 2.0 un título de
            // 68 sp partía «Mis boletos» en dos renglones. El subtítulo y el resto de la pantalla siguen la letra completa.
            TopeLetra(1.3f) {
                Text(
                    texto, style = MaterialTheme.typography.displaySmall, color = p.texto,
                    modifier = Modifier.weight(1f).semantics { heading() },
                )
            }
            if (accion != null) accion(this)
        }
        if (subtitulo != null) {
            Spacer(Modifier.height(Medidas.xs))
            Text(subtitulo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        }
    }
}

/** Etiqueta de un dato o de un grupo de filas (13). */
@Composable
fun Etiqueta(texto: String, modifier: Modifier = Modifier, color: Color = LocalPaleta.current.apagado) {
    Text(
        texto, style = MaterialTheme.typography.labelSmall, color = color, modifier = modifier,
        maxLines = 1, overflow = TextOverflow.Ellipsis,
    )
}

/** Encabezado de sección de contenido (Inter Tight 800, 22). */
@Composable
fun TituloSeccion(texto: String, modifier: Modifier = Modifier) {
    Text(
        texto, style = MaterialTheme.typography.headlineSmall, color = LocalPaleta.current.texto,
        modifier = modifier.semantics { heading() },
    )
}

// --- Superficies --------------------------------------------------------------------------

/** Un grupo de cosas que se tocan (campos, una lista corta): borde de 1 px sobre el fondo de la pantalla, sin sombra. */
@Composable
fun Modifier.superficie(radio: Dp = Medidas.radioTarjeta): Modifier {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(radio)
    return this.clip(forma).background(p.fondo).border(1.dp, p.linea, forma)
}

/** Grupo con borde y relleno; nunca una dentro de otra. */
@Composable
fun Tarjeta(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    relleno: PaddingValues = PaddingValues(Medidas.l),
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .superficie()
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(relleno),
        content = content,
    )
}

/**
 * Lista de filas planas, alineadas al margen de la pantalla y separadas por una línea (la pone [Fila]). Sin tarjeta.
 */
@Composable
fun Grupo(
    modifier: Modifier = Modifier,
    encabezado: String? = null,
    pie: String? = null,
    /** El encabezado como título de sección: para páginas largas, donde se busca bajando. */
    seccion: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth()) {
        if (encabezado != null && seccion) {
            Text(
                encabezado, style = MaterialTheme.typography.headlineSmall, color = p.texto,
                modifier = Modifier.padding(bottom = Medidas.xs).semantics { heading() },
            )
        } else if (encabezado != null) {
            Etiqueta(encabezado, Modifier.padding(bottom = Medidas.xs).semantics { heading() })
        }
        Column(Modifier.fillMaxWidth(), content = content)
        if (pie != null) {
            Text(
                pie, style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                modifier = Modifier.padding(top = Medidas.s),
            )
        }
    }
}

/** Ícono en tinta sobre círculo neutro (ya no círculos de color pastel). */
@Composable
fun IconoCirculo(icono: ImageVector, modifier: Modifier = Modifier, lado: Dp = 36.dp, tinta: Color = LocalPaleta.current.texto) {
    val p = LocalPaleta.current
    Box(modifier.size(lado).clip(CircleShape).background(p.superficie2), contentAlignment = Alignment.Center) {
        Icon(icono, null, tint = tinta, modifier = Modifier.size(lado * 0.55f))
    }
}

/** Ícono de una fila: de línea y de un solo color. Los 3D se quedan en categorías, lanzadores y pantallas vacías. */
@Composable
fun IconoFila(icono: ImageVector, modifier: Modifier = Modifier, lado: Dp = 24.dp) =
    Icon(icono, null, modifier.size(lado), tint = LocalPaleta.current.texto)

/**
 * Fila plana: ícono de línea, título, texto secundario, dato a la derecha y chevrón si abre algo. Mínimo 56 de alto.
 * [divisor] dibuja la línea de arriba.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Fila(
    titulo: String,
    modifier: Modifier = Modifier,
    icono: ImageVector? = null,
    subtitulo: String? = null,
    dato: String? = null,
    divisor: Boolean = false,
    chevron: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    val p = LocalPaleta.current
    Column(modifier.fillMaxWidth()) {
        if (divisor) Divisor()
        Row(
            Modifier
                .fillMaxWidth()
                .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
                .heightIn(min = 56.dp)
                .padding(vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (icono != null) {
                IconoFila(icono)
                Spacer(Modifier.width(Medidas.l))
            }
            if (dato != null && subtitulo == null) {
                // Dato a la derecha en un renglón (como Ajustes); si no cabe, baja completo bajo el título en vez de
                // partirse en dos renglones alineados a la derecha («22 abr – 9 may, / 2027»).
                FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(
                        titulo, style = MaterialTheme.typography.titleMedium, color = p.texto,
                        modifier = Modifier.padding(end = Medidas.m).align(Alignment.CenterVertically),
                    )
                    Text(
                        datoSinCortes(dato), style = mx.experiencebt.boletos.ui.theme.Dato.chico, color = p.texto,
                        modifier = Modifier.align(Alignment.CenterVertically),
                    )
                }
            } else {
                Column(Modifier.weight(1f)) {
                    Text(titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                    if (subtitulo != null) Text(subtitulo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                }
                if (dato != null) {
                    Spacer(Modifier.width(Medidas.m))
                    Text(datoSinCortes(dato), style = mx.experiencebt.boletos.ui.theme.Dato.chico, color = p.texto, textAlign = TextAlign.End)
                }
            }
            if (chevron) {
                Spacer(Modifier.width(Medidas.xs))
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
            }
        }
    }
}

/** Línea de 1 px entre filas o secciones. */
@Composable
fun Divisor(modifier: Modifier = Modifier, sangria: Dp = 0.dp) {
    Box(modifier.padding(start = sangria).fillMaxWidth().height(1.dp).background(LocalPaleta.current.linea))
}

/** Tono de una pastilla de estado: neutro casi siempre; verde solo para «válido / listo / a la venta». */
enum class Tono { Neutro, Exito, Aviso, Error }

@Composable
fun Pastilla(texto: String, modifier: Modifier = Modifier, icono: ImageVector? = null, tono: Tono = Tono.Neutro) {
    val p = LocalPaleta.current
    val color = when (tono) {
        Tono.Neutro -> p.texto
        Tono.Exito -> p.exito
        Tono.Aviso -> p.aviso
        Tono.Error -> p.error
    }
    val fondo = when (tono) {
        Tono.Neutro -> p.superficie2
        else -> color.copy(alpha = if (p.oscuro) 0.16f else 0.10f)
    }
    Row(
        modifier.clip(CircleShape).background(fondo).padding(horizontal = 10.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icono != null) {
            Icon(icono, null, tint = color, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(texto, style = MaterialTheme.typography.labelMedium, color = color, maxLines = 1)
    }
}

/**
 * Franja informativa (sin botón propio): ícono en tinta, título y texto, sobre superficie elevada con radio 12.
 */
@Composable
fun Franja(icono: ImageVector, titulo: String, modifier: Modifier = Modifier, texto: String? = null) {
    val p = LocalPaleta.current
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(Medidas.radioFila)).background(p.superficie2).padding(Medidas.l),
        // Ícono arriba, a la altura del título: centrado contra tres o cuatro renglones (letra grande) quedaba flotando.
        verticalAlignment = Alignment.Top,
    ) {
        Icon(icono, null, tint = p.texto, modifier = Modifier.size(24.dp))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
            if (texto != null) Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        }
    }
}

/**
 * Piezas de diseño fijo (portada, pase con QR, barra de pestañas) crecen con la letra del usuario hasta [maximo]
 * y no más, como la barra de pestañas y los pases de Wallet en iOS; el resto de la app sigue la letra completa.
 */
@Composable
fun TopeLetra(maximo: Float, contenido: @Composable () -> Unit) {
    val d = androidx.compose.ui.platform.LocalDensity.current
    androidx.compose.runtime.CompositionLocalProvider(
        androidx.compose.ui.platform.LocalDensity provides Density(d.density, d.fontScale.coerceAtMost(maximo)),
        content = contenido,
    )
}

@Composable
fun MarcaEbt(modifier: Modifier = Modifier, lado: Dp = 28.dp) {
    Image(painterResource(R.drawable.ebt_marca), contentDescription = null, modifier = modifier.size(lado))
}

/** Sello de plataforma, el mismo pie que llevan las tiendas de los clientes. */
@Composable
fun SelloEbt(modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    Row(modifier.fillMaxWidth().padding(vertical = Medidas.xl), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        MarcaEbt(lado = 18.dp)
        Spacer(Modifier.width(Medidas.s))
        Text("Tecnología desarrollada por ExperienceBT", style = MaterialTheme.typography.bodySmall, color = p.apagado)
    }
}

/** Forma de boleto: esquinas redondas y dos muescas a la altura de la perforación. */
class FormaBoleto(private val radio: Dp = 16.dp, private val muesca: Dp = 12.dp, private val corteY: Float = 0.62f) : Shape {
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

/**
 * Un dato («22 abr – 9 may 2027», «10:00 a. m. a 2:00 a. m.») con espacios duros dentro de cada pedazo: si no cabe,
 * solo se parte en « – » o en « a », nunca entre «9 may» y «2027» ni entre «a.» y «m.».
 */
fun datoSinCortes(dato: String): String =
    dato.replace(' ', '\u00A0').replace("\u00A0–\u00A0", " – ").replace("\u00A0a\u00A0", " a ")

fun pesos(monto: Double): String {
    val entero = monto % 1.0 == 0.0
    val f = java.text.NumberFormat.getCurrencyInstance(java.util.Locale("es", "MX"))
    f.maximumFractionDigits = if (entero) 0 else 2
    f.minimumFractionDigits = if (entero) 0 else 2
    return f.format(monto)
}
