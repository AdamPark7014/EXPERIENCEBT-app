package mx.experiencebt.mobile.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Marca ExperienceBT: negro, blanco y plata. Un solo acento (plata) y cuatro
 * tonos semanticos para estados. Nada calido: el naranja de Pumpkin ya no existe.
 *
 * Tema oscuro fijo a proposito: la app vive en puertas y taquillas de noche,
 * y el chrome negro es la marca en todas las superficies web.
 */
object EbtColors {
    val Ink = Color(0xFF0A0A0C)
    val InkSoft = Color(0xFF111114)
    val Surface = Color(0xFF17171B)
    val SurfaceHigh = Color(0xFF1F1F24)
    val Border = Color(0xFF2A2A30)
    val BorderStrong = Color(0xFF3A3A42)
    val Paper = Color(0xFFF4F4F5)
    val Muted = Color(0xFFA1A1AA)
    val Faint = Color(0xFF6B6B75)
    val Silver = Color(0xFFC0C0C0)
    val SilverBright = Color(0xFFE4E4E7)

    // Semantica: solo para estado, nunca para decorar.
    val Success = Color(0xFF34D399)
    val Warning = Color(0xFFFBBF24)
    val Danger = Color(0xFFF87171)
    val Info = Color(0xFF7DD3FC)

    /** Rojo de la rendija de Casa del Terror. Solo aparece en su marca. */
    val TerrorRed = Color(0xFFB3121B)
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
    val Radius = 12.dp
    val RadiusSmall = 8.dp
    val RadiusPill = 999.dp
    val Touch = 48.dp
}

private val scheme: ColorScheme = darkColorScheme(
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

private val type = Typography(
    displaySmall = Typography().displaySmall.copy(fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
    headlineMedium = Typography().headlineMedium.copy(fontWeight = FontWeight.SemiBold, letterSpacing = (-0.3).sp),
    headlineSmall = Typography().headlineSmall.copy(fontWeight = FontWeight.SemiBold),
    titleLarge = Typography().titleLarge.copy(fontWeight = FontWeight.SemiBold),
    titleMedium = Typography().titleMedium.copy(fontWeight = FontWeight.SemiBold),
    labelSmall = Typography().labelSmall.copy(letterSpacing = 0.8.sp),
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
    MaterialTheme(colorScheme = scheme, typography = type, shapes = shapes, content = content)
}
