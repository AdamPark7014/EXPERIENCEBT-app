package mx.experiencebt.mobile.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.R

/**
 * Marca ExperienceBT: tinta sobre blanco (o al revés) y cuatro tonos semanticos para
 * estados. Lo elegido va en tinta; el unico color de accion es `Cta`.
 */
object EbtColors {
    /** Lo fija `MainActivity` al crearse; cambiar el tema del telefono la vuelve a crear. */
    var oscuro = true

    private fun tono(claro: Long, oscuro: Long) = Color(if (this.oscuro) oscuro else claro)

    /** Fondo de toda pantalla. */
    val Ink get() = tono(0xFFFFFFFF, 0xFF0A0B0D)
    /** Menu lateral y panel derecho en tableta. */
    val InkSoft get() = tono(0xFFFAFBFC, 0xFF101114)
    /** Hojas y dialogos. */
    val Surface get() = tono(0xFFFFFFFF, 0xFF15171A)
    /** Relleno de botones secundarios, filtros y pistas. */
    val SurfaceHigh get() = tono(0xFFF0F1F4, 0xFF1C1E22)
    val Border get() = tono(0xFFE4E7EB, 0xFF25282D)
    val BorderStrong get() = tono(0xFFC6CBD3, 0xFF3C4047)
    val Paper get() = tono(0xFF0B0C0E, 0xFFF5F6F7)
    val Muted get() = tono(0xFF565D68, 0xFFA5AAB3)
    val Faint get() = tono(0xFF616875, 0xFF9096A0)
    /** Lo elegido: relleno negro en claro, blanco en oscuro. */
    val Silver get() = Paper
    val SilverBright get() = tono(0xFF3A4150, 0xFFE4E4E7)
    /** Acciones de texto («Cambiar», «Ver todo»). */
    val Enlace get() = tono(0xFF1D4ED8, 0xFF8AB0FF)

    // Semantica: solo para estado, nunca para decorar.
    val Success get() = tono(0xFF0B7A4B, 0xFF34D399)
    val Warning get() = tono(0xFF8A5A00, 0xFFFBBF24)
    val Danger get() = tono(0xFFBE2430, 0xFFF87171)
    val Info get() = tono(0xFF0A6592, 0xFF7DD3FC)

    /** Veredicto de la puerta: relleno con letra blanca, igual de dia que de noche. */
    val Pasa = Color(0xFF0B7A4B)
    val NoPasa = Color(0xFFBE2430)
    val Espera = Color(0xFF8A5A00)
    val Sale = Color(0xFF1D4ED8)

    /** Datos en graficas: tinta. El alto o el largo dice cuanto, no el color. */
    val Grafica get() = Paper
    val GraficaSuave get() = Paper.copy(alpha = if (oscuro) 0.34f else 0.22f)

    /** Mientras carga la foto del evento, o si no tiene. Cada evento conserva siempre el mismo color. */
    fun sinFoto(nombre: String): Brush {
        val suma = nombre.codePoints().toArray().fold(0) { n, c -> (n + c) % 9973 }
        val (a, b) = ParesSinFoto[suma % ParesSinFoto.size]
        return Brush.linearGradient(listOf(Color(a), Color(b)))
    }
    private val ParesSinFoto = listOf(
        0xFF5B3FD6 to 0xFF2A1C73, 0xFF1677C9 to 0xFF0B3A6E, 0xFF0E8A6B to 0xFF07463A,
        0xFFC2417C to 0xFF641C45, 0xFFC4581F to 0xFF6B2A10, 0xFF3F5BD9 to 0xFF1D2A73,
    )

    /** Cromo del logo: la pestana activa, igual que en la app del publico. */
    val Cromo = Brush.linearGradient(listOf(Color(0xFFF7F8FA), Color(0xFFC9CED6), Color(0xFFEDEFF2)))
    val SobreCromo = Color(0xFF07080A)

    /** Accion principal: verde a azul, una por pantalla. La misma del panel y la app del publico. */
    val Cta = Brush.linearGradient(listOf(Color(0xFF0F7A43), Color(0xFF0B6B7A), Color(0xFF1D4ED8)))
}

enum class EbtTone { Neutral, Success, Warning, Danger, Info, Brand }

fun EbtTone.fg(): Color = when (this) {
    EbtTone.Neutral -> EbtColors.Muted
    EbtTone.Success -> EbtColors.Success
    EbtTone.Warning -> EbtColors.Warning
    EbtTone.Danger -> EbtColors.Danger
    EbtTone.Info -> EbtColors.Info
    EbtTone.Brand -> EbtColors.Silver
}

fun EbtTone.bg(): Color = fg().copy(alpha = 0.14f)

object EbtDimens {
    val Gutter = 16.dp
    val Gap = 12.dp
    val GapSmall = 8.dp
    val Radius = 16.dp
    val RadiusSmall = 12.dp
    val RadiusPill = 999.dp
    val Touch = 48.dp
}

private fun scheme(): ColorScheme = (if (EbtColors.oscuro) darkColorScheme() else lightColorScheme()).copy(
    primary = EbtColors.Silver,
    onPrimary = EbtColors.Ink,
    primaryContainer = EbtColors.SurfaceHigh,
    onPrimaryContainer = EbtColors.Paper,
    secondary = EbtColors.Muted,
    onSecondary = EbtColors.Ink,
    background = EbtColors.Ink,
    onBackground = EbtColors.Paper,
    surface = EbtColors.InkSoft,
    onSurface = EbtColors.Paper,
    surfaceVariant = EbtColors.Surface,
    onSurfaceVariant = EbtColors.Muted,
    surfaceContainer = EbtColors.Surface,
    surfaceContainerHigh = EbtColors.SurfaceHigh,
    outline = EbtColors.Border,
    outlineVariant = EbtColors.BorderStrong,
    error = EbtColors.Danger,
    onError = EbtColors.Ink,
)

private val InterTight = FontFamily(Font(R.font.inter_tight_extrabold, FontWeight.ExtraBold))
private val Inter = FontFamily(
    Font(R.font.inter_regular, FontWeight.Normal),
    Font(R.font.inter_medium, FontWeight.Medium),
    Font(R.font.inter_semibold, FontWeight.SemiBold),
)

private fun titular(tam: Int, alto: Int) = TextStyle(
    fontFamily = InterTight, fontWeight = FontWeight.ExtraBold, fontSize = tam.sp, lineHeight = alto.sp, letterSpacing = (-0.02).em,
)

private fun texto(tam: Int, alto: Int, peso: FontWeight) =
    TextStyle(fontFamily = Inter, fontWeight = peso, fontSize = tam.sp, lineHeight = alto.sp)

/** La misma letra y casi la misma escala que la app del publico. Nada bajo 13. */
private val type = Typography(
    displayLarge = titular(42, 46),
    displayMedium = titular(38, 42),
    displaySmall = titular(34, 40),
    headlineLarge = titular(30, 36),
    headlineMedium = titular(28, 34),
    headlineSmall = titular(22, 28),
    titleLarge = texto(20, 26, FontWeight.SemiBold),
    titleMedium = texto(17, 22, FontWeight.SemiBold),
    titleSmall = texto(15, 20, FontWeight.SemiBold),
    bodyLarge = texto(16, 22, FontWeight.Normal),
    bodyMedium = texto(15, 20, FontWeight.Normal),
    bodySmall = texto(13, 18, FontWeight.Normal),
    labelLarge = texto(15, 20, FontWeight.Medium),
    labelMedium = texto(13, 18, FontWeight.Medium),
    labelSmall = texto(13, 17, FontWeight.Medium),
)

private val shapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(EbtDimens.RadiusSmall),
    medium = RoundedCornerShape(EbtDimens.Radius),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
fun EbtTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = remember { scheme() }, typography = type, shapes = shapes, content = content)
}
