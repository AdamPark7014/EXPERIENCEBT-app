package mx.experiencebt.mobile.ui.pos

import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Backspace
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/*
 * Teclado de taquilla: teclas grandes, mucho aire y nada de tocar el teclado
 * del sistema. Un cajero con fila no mira la pantalla mientras teclea, y una
 * tecla de 64 dp es la diferencia entre cobrar y equivocarse.
 */

private val KeyHeight = 64.dp

/** En el telefono el cobro completo cabe en una pantalla: teclas de 52 siguen siendo comodas. */
val LocalAltoTecla = compositionLocalOf { KeyHeight }

@Composable
private fun PosKey(
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit,
    content: @Composable () -> Unit,
) {
    val shape = RoundedCornerShape(EbtDimens.RadiusSmall)
    Box(
        modifier
            .height(LocalAltoTecla.current)
            .background(if (enabled) EbtColors.SurfaceHigh else EbtColors.Surface, shape)
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
        content = { content() },
    )
}

/**
 * Teclado numerico para importes. Trabaja sobre texto porque el cajero teclea
 * "1", "10", "100" y el punto decimal se escribe una sola vez.
 */
@Composable
fun PosAmountKeypad(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    allowDecimal: Boolean = true,
) {
    fun append(digit: String) {
        val next = when {
            digit == "." && (!allowDecimal || value.contains('.')) -> return
            digit == "." && value.isEmpty() -> "0."
            value == "0" && digit != "." -> digit
            else -> value + digit
        }
        // Tope duro: importes de taquilla, no de tesoreria.
        if (next.length > 9) return
        val decimals = next.substringAfter('.', "")
        if (decimals.length > 2) return
        onValueChange(next)
    }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
        listOf(
            listOf("1", "2", "3"),
            listOf("4", "5", "6"),
            listOf("7", "8", "9"),
        ).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                row.forEach { key ->
                    PosKey(Modifier.weight(1f), onClick = { append(key) }) {
                        Text(key, style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            PosKey(Modifier.weight(1f), enabled = allowDecimal, onClick = { append(".") }) {
                Text(".", style = MaterialTheme.typography.headlineSmall, color = if (allowDecimal) EbtColors.Paper else EbtColors.Faint)
            }
            PosKey(Modifier.weight(1f), onClick = { append("0") }) {
                Text("0", style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
            }
            PosKey(Modifier.weight(1f), onClick = { onValueChange(value.dropLast(1)) }) {
                Icon(
                    Icons.AutoMirrored.Outlined.Backspace,
                    contentDescription = "Borrar",
                    tint = EbtColors.Paper,
                    modifier = Modifier.size(24.dp),
                )
            }
        }
    }
}

/** Cantidad de boletos en un renglon: menos, numero, mas. */
@Composable
fun PosCantidad(quantity: Int, max: Int, enabled: Boolean, onChange: (Int) -> Unit, modifier: Modifier = Modifier, nombre: String = "Cantidad") {
    val haptic = LocalHapticFeedback.current
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(nombre, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
        BotonCantidad(Icons.Outlined.Remove, "Quitar un boleto", enabled && quantity > 1, false) { onChange(quantity - 1) }
        Text(
            quantity.toString(),
            modifier = Modifier.widthIn(min = 64.dp).semantics { liveRegion = LiveRegionMode.Polite; contentDescription = if (quantity == 1) "1 boleto" else "$quantity boletos" },
            style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper, textAlign = TextAlign.Center,
        )
        BotonCantidad(Icons.Outlined.Add, "Agregar un boleto", enabled && quantity < max, true) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onChange(quantity + 1)
        }
    }
}

/** Lo mismo dentro de la tarjeta de un boleto: en cero solo esta el mas. */
@Composable
fun PosMasMenos(que: String, lleva: Int, tope: Int, enabled: Boolean, onSumar: (Int) -> Unit, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        if (lleva > 0) {
            BotonCantidad(Icons.Outlined.Remove, "Quitar $que", enabled, false, 46.dp) { onSumar(-1) }
            Text(
                lleva.toString(),
                modifier = Modifier.widthIn(min = 40.dp).semantics { liveRegion = LiveRegionMode.Polite; contentDescription = if (lleva == 1) "1 boleto" else "$lleva boletos" },
                style = MaterialTheme.typography.titleLarge, color = EbtColors.Paper, textAlign = TextAlign.Center,
            )
        }
        BotonCantidad(Icons.Outlined.Add, "Agregar $que", enabled && lleva < tope, true, 46.dp) { onSumar(1) }
    }
}

@Composable
private fun BotonCantidad(icon: ImageVector, descripcion: String, enabled: Boolean, lleno: Boolean, lado: Dp = 52.dp, onClick: () -> Unit) {
    val fondo = if (lleno && enabled) EbtColors.Silver else EbtColors.SurfaceHigh
    val tinta = if (!enabled) EbtColors.Faint else if (lleno) EbtColors.Ink else EbtColors.Paper
    Box(
        Modifier.size(lado).clip(CircleShape).background(fondo).clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, contentDescription = descripcion, tint = tinta, modifier = Modifier.size(24.dp)) }
}
