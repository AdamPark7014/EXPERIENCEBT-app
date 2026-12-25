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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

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
    val Radius = 12.dp
    val RadiusSmall = 8.dp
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
    MaterialTheme(colorScheme = remember { scheme() }, typography = type, shapes = shapes, content = content)
}
