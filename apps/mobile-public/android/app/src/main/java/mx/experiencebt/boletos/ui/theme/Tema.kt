package mx.experiencebt.boletos.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import mx.experiencebt.boletos.R

/**
 * Tokens de ExperienceBT (docs/IDENTIDAD-MARCA.md): negro profundo y plata cromada,
 * nunca dorado; acento frío solo para foco. Claro por omisión (regla de Adam para
 * todas sus apps): perla y grafito con el mismo cromo.
 */
@Immutable
data class Paleta(
    val oscuro: Boolean,
    val fondo: Color,
    val superficie: Color,
    val superficie2: Color,
    val linea: Color,
    val texto: Color,
    val apagado: Color,
    val plata: Color,
    val foco: Color,
    val exito: Color,
    val aviso: Color,
    val error: Color,
    val sobreCromo: Color,
)

val PaletaClara = Paleta(
    oscuro = false,
    fondo = Color(0xFFF3F4F6),
    superficie = Color(0xFFFFFFFF),
    superficie2 = Color(0xFFE8EBEF),
    linea = Color(0xFFD3D8DF),
    texto = Color(0xFF0B0D10),
    apagado = Color(0xFF4A515B),
    plata = Color(0xFF6B737E),
    foco = Color(0xFF1F6FB2),
    exito = Color(0xFF0B7A4B),
    aviso = Color(0xFF8A5A00),
    error = Color(0xFFB3261E),
    sobreCromo = Color(0xFF07080A),
)

val PaletaOscura = Paleta(
    oscuro = true,
    fondo = Color(0xFF060708),
    superficie = Color(0xFF0D0F13),
    superficie2 = Color(0xFF14171C),
    linea = Color(0xFF262A31),
    texto = Color(0xFFF4F6F8),
    apagado = Color(0xFFA3AAB4),
    plata = Color(0xFFC7CCD4),
    foco = Color(0xFF8FD0FF),
    exito = Color(0xFF3DDC97),
    aviso = Color(0xFFFFC46B),
    error = Color(0xFFFF8A80),
    sobreCromo = Color(0xFF07080A),
)

/** Cromo del logo (ebt-mark.svg): blanco, plata, acero y vuelta al brillo. */
object Cromo {
    val paradas = arrayOf(
        0f to Color(0xFFFFFFFF),
        0.28f to Color(0xFFD3D8DF),
        0.5f to Color(0xFF9AA2AD),
        0.66f to Color(0xFFF1F4F7),
        0.86f to Color(0xFFB4BBC4),
        1f to Color(0xFFE7EBF0),
    )

    fun brocha(ancho: Float = 900f, alto: Float = 300f): Brush =
        Brush.linearGradient(colorStops = paradas, start = Offset.Zero, end = Offset(ancho, alto))

    /** Versión suave para píldoras: menos contraste para que el texto oscuro mande. */
    val boton: Brush = Brush.linearGradient(
        colorStops = arrayOf(
            0f to Color(0xFFF7F8FA),
            0.45f to Color(0xFFD9DDE3),
            0.7f to Color(0xFFEEF1F4),
            1f to Color(0xFFC9CED6),
        ),
        start = Offset.Zero,
        end = Offset(600f, 160f),
    )
}

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
val Geist = FontFamily(
    listOf(400, 500, 600, 700).map { w ->
        Font(
            R.font.geist,
            weight = FontWeight(w),
            variationSettings = FontVariation.Settings(FontVariation.weight(w)),
        )
    },
)

private val sinRelleno = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

/** Cinco tamaños en toda la app: 34 · 24 · 17 · 15 · 13. */
val Tipos = Typography(
    displaySmall = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 34.sp, lineHeight = 38.sp, letterSpacing = (-0.028).em, lineHeightStyle = sinRelleno),
    headlineSmall = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, lineHeight = 29.sp, letterSpacing = (-0.02).em),
    titleMedium = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 17.sp, lineHeight = 22.sp, letterSpacing = (-0.01).em),
    bodyLarge = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 21.sp),
    bodyMedium = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 21.sp),
    labelLarge = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 20.sp),
    labelMedium = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = 13.sp, lineHeight = 17.sp, letterSpacing = 0.02.em),
    labelSmall = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, lineHeight = 16.sp, letterSpacing = 0.1.em),
)

val LocalPaleta = staticCompositionLocalOf { PaletaClara }

enum class Apariencia { Claro, Oscuro, Sistema }

@Composable
fun TemaBoletos(apariencia: Apariencia, content: @Composable () -> Unit) {
    val oscuro = when (apariencia) {
        Apariencia.Claro -> false
        Apariencia.Oscuro -> true
        Apariencia.Sistema -> isSystemInDarkTheme()
    }
    val p = if (oscuro) PaletaOscura else PaletaClara
    val esquema = if (oscuro) {
        darkColorScheme(
            primary = p.plata, onPrimary = p.sobreCromo, background = p.fondo, onBackground = p.texto,
            surface = p.superficie, onSurface = p.texto, surfaceVariant = p.superficie2, onSurfaceVariant = p.apagado,
            outline = p.linea, error = p.error, surfaceContainerLow = p.superficie, surfaceContainer = p.superficie,
            surfaceContainerHigh = p.superficie2,
        )
    } else {
        lightColorScheme(
            primary = Color(0xFF2A2F36), onPrimary = Color.White, background = p.fondo, onBackground = p.texto,
            surface = p.superficie, onSurface = p.texto, surfaceVariant = p.superficie2, onSurfaceVariant = p.apagado,
            outline = p.linea, error = p.error, surfaceContainerLow = p.superficie, surfaceContainer = p.superficie,
            surfaceContainerHigh = p.superficie,
        )
    }
    CompositionLocalProvider(LocalPaleta provides p) {
        MaterialTheme(colorScheme = esquema, typography = Tipos, content = content)
    }
}
