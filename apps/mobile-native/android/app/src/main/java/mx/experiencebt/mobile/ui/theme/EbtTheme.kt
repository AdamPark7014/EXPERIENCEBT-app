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
 * Marca ExperienceBT: negro, blanco y plata, con cuatro tonos semanticos para
 * estados. Sigue el tema del telefono; en claro la plata se vuelve grafito para
 * que se lea. Los hex son EXACTAMENTE los de `EbtTheme.swift`.
 */
object EbtColors {
    /** Lo fija `MainActivity` al crearse; cambiar el tema del telefono la vuelve a crear. */
    var oscuro = true

    private fun tono(claro: Long, oscuro: Long) = Color(if (this.oscuro) oscuro else claro)

    val Ink get() = tono(0xFFF2F4F7, 0xFF0A0A0C)
    val InkSoft get() = tono(0xFFFAFBFC, 0xFF111114)
    val Surface get() = tono(0xFFFFFFFF, 0xFF17171B)
    val SurfaceHigh get() = tono(0xFFE8EBF0, 0xFF1F1F24)
    val Border get() = tono(0xFFDCE0E7, 0xFF2A2A30)
    val BorderStrong get() = tono(0xFFBFC5CF, 0xFF3A3A42)
    val Paper get() = tono(0xFF0E1116, 0xFFF4F4F5)
    val Muted get() = tono(0xFF4F5764, 0xFFA1A1AA)
    val Faint get() = tono(0xFF667080, 0xFF8A8A94)
    val Silver get() = tono(0xFF252B35, 0xFFC0C0C0)
    val SilverBright get() = tono(0xFF3A4150, 0xFFE4E4E7)

    // Semantica: solo para estado, nunca para decorar.
    val Success get() = tono(0xFF0B7A4B, 0xFF34D399)
    val Warning get() = tono(0xFF8A5A00, 0xFFFBBF24)
    val Danger get() = tono(0xFFBE2430, 0xFFF87171)
    val Info get() = tono(0xFF0A6592, 0xFF7DD3FC)

    /** Rojo de la rendija de Casa del Terror. Solo aparece en su marca. */
    val TerrorRed = Color(0xFFB3121B)

    /** Datos en graficas: un solo violeta de la marca. El alto o el largo dice cuanto, no el color. */
    val Grafica get() = tono(0xFF5B4BE0, 0xFF8B7CF6)
    val GraficaSuave get() = Grafica.copy(alpha = if (oscuro) 0.38f else 0.30f)

    /** La cifra principal de la pantalla: indigo, violeta y rosa. Una por pantalla, letra blanca encima. */
    val Principal = Brush.linearGradient(listOf(Color(0xFF3329B8), Color(0xFF6D28D9), Color(0xFFB0208F)))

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
    val Radius = 20.dp
    val RadiusSmall = 14.dp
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

/** La misma letra y casi la misma escala que la app del publico. Nada bajo 12. */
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
    labelSmall = texto(12, 16, FontWeight.Medium),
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
