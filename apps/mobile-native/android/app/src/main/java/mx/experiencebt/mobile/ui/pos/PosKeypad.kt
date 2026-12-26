package mx.experiencebt.mobile.ui.pos

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatMoneyCorto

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
            .border(1.dp, EbtColors.Border, shape)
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

/** Atajos de billetes: lo que de verdad entrega la gente en una taquilla. */
@Composable
fun PosQuickAmounts(
    total: Double,
    onPick: (Double) -> Unit,
    modifier: Modifier = Modifier,
) {
    val suggestions = buildList {
        if (total > 0) add(total)
        listOf(50.0, 100.0, 200.0, 500.0, 1000.0).forEach { bill ->
            if (bill >= total && !contains(bill)) add(bill)
        }
    }.take(4)
    if (suggestions.isEmpty()) return
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
        suggestions.forEach { amount ->
            PosKey(Modifier.weight(1f), onClick = { onPick(amount) }) {
                Text(
                    formatMoneyCorto(amount),
                    style = MaterialTheme.typography.labelLarge,
                    color = EbtColors.Silver,
                    fontWeight = FontWeight.SemiBold,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

/** Cantidad de boletos: menos, numero enorme, mas, y saltos rapidos. */
@Composable
fun PosQuantityPad(
    quantity: Int,
    onQuantityChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    min: Int = 1,
    max: Int = 20,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PosKey(
                Modifier.weight(1f),
                enabled = quantity > min,
                onClick = { onQuantityChange((quantity - 1).coerceAtLeast(min)) },
            ) {
                Icon(
                    Icons.Outlined.Remove,
                    contentDescription = "Quitar un boleto",
                    tint = if (quantity > min) EbtColors.Paper else EbtColors.Faint,
                    modifier = Modifier.size(26.dp),
                )
            }
            Text(
                quantity.toString(),
                modifier = Modifier.weight(1.2f).heightIn(min = KeyHeight).padding(top = 10.dp),
                style = MaterialTheme.typography.displaySmall,
                color = EbtColors.Paper,
                textAlign = TextAlign.Center,
            )
            PosKey(
                Modifier.weight(1f),
                enabled = quantity < max,
                onClick = { onQuantityChange((quantity + 1).coerceAtMost(max)) },
            ) {
                Icon(
                    Icons.Outlined.Add,
                    contentDescription = "Agregar un boleto",
                    tint = if (quantity < max) EbtColors.Paper else EbtColors.Faint,
                    modifier = Modifier.size(26.dp),
                )
            }
        }
        Spacer(Modifier.height(2.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            listOf(1, 2, 4, 6).filter { it <= max }.forEach { shortcut ->
                PosKey(Modifier.weight(1f), onClick = { onQuantityChange(shortcut) }) {
                    Text(
                        shortcut.toString(),
                        style = MaterialTheme.typography.titleMedium,
                        color = if (shortcut == quantity) EbtColors.Silver else EbtColors.Muted,
                    )
                }
            }
        }
    }
}
