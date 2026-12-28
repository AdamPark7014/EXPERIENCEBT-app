package mx.experiencebt.mobile.ui.pos

import androidx.compose.ui.platform.LocalContext
import android.provider.Settings
import android.os.Build
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.components.columna

/**
 * Alta de la terminal. Se pide una vez por dispositivo: despues la app entra
 * directa a vender. El nombre viene propuesto con el modelo real del aparato
 * para que en el corte se distinga "Tablet entrada" de "Mostrador 2".
 */
@Composable
fun PosTerminalSetupScreen(
    state: PosShiftUiState,
    onSubmit: (String, String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var name by remember { mutableStateOf(defaultTerminalName(context)) }
    var location by remember { mutableStateOf("") }
    var touched by remember { mutableStateOf(false) }

    val nameError = if (touched && name.isBlank()) "Ponle un nombre a esta terminal." else null
    val locationError = if (touched && location.isBlank()) "Indica dónde está colocada." else null

    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .columna(560.dp)
            .padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        EbtSectionHeader(
            "Da de alta esta terminal",
            "Es el primer paso en este dispositivo. Queda guardada y no se vuelve a pedir.",
        )
        EbtCard {
            EbtTextField(
                value = name,
                onValueChange = { name = it },
                label = "Nombre de la terminal",
                error = nameError,
                hint = if (nameError == null) "Así aparecerá en los cortes." else null,
                enabled = !state.busy,
            )
            Spacer(Modifier.height(EbtDimens.GapSmall))
            EbtTextField(
                value = location,
                onValueChange = { location = it },
                label = "Ubicación",
                error = locationError,
                hint = if (locationError == null) "Por ejemplo: Taquilla principal, Puerta norte." else null,
                enabled = !state.busy,
                imeAction = ImeAction.Done,
                onImeAction = {
                    touched = true
                    if (name.isNotBlank() && location.isNotBlank()) onSubmit(name, location)
                },
            )
        }
        if (state.actionError != null) {
            EbtCard {
                Text("No se pudo dar de alta", style = MaterialTheme.typography.titleMedium, color = EbtColors.Danger)
                Spacer(Modifier.height(4.dp))
                Text(state.actionError, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
        EbtPrimaryButton(
            text = "Dar de alta y continuar",
            onClick = {
                touched = true
                if (name.isNotBlank() && location.isNotBlank()) onSubmit(name, location)
            },
            modifier = Modifier.fillMaxWidth(),
            loading = state.busy,
        )
        Text(
            "La terminal se registra en ${state.brandName}. Si te equivocas, puedes cambiarla desde la pestaña Ajustes.",
            style = MaterialTheme.typography.bodySmall,
            color = EbtColors.Faint,
        )
    }
}

/**
 * Apertura de turno. El fondo de caja es lo unico que se pide: de ahi sale el
 * efectivo esperado del corte, y equivocarse aqui descuadra todo el dia.
 */
@Composable
fun PosOpenShiftScreen(
    state: PosShiftUiState,
    onOpen: (Double) -> Unit,
    onChangeTerminal: () -> Unit,
    onDismissReport: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var amount by remember { mutableStateOf("") }
    val value = amount.toDoubleOrNull() ?: 0.0
    val closed = state.lastZReport

    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .columna(560.dp)
            .padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        if (closed != null) {
            EbtCard {
                EbtEyebrow("Turno cerrado")
                Spacer(Modifier.height(4.dp))
                Text(
                    formatMoney(closed.revenue),
                    style = MaterialTheme.typography.headlineSmall,
                    color = EbtColors.Paper,
                )
                Text(
                    listOfNotNull(
                        closed.transactions?.let { "$it ventas" },
                        closed.closingCash?.let { "contado ${formatMoney(it)}" },
                        closed.variance?.let { v ->
                            when {
                                v > 0.009 -> "sobrante ${formatMoney(v)}"
                                v < -0.009 -> "faltante ${formatMoney(-v)}"
                                else -> "caja cuadrada"
                            }
                        },
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextButton("Entendido", onClick = onDismissReport)
            }
        }

        EbtSectionHeader("Abre tu turno", "Cuenta el fondo de caja antes de vender el primer boleto.")

        EbtCard {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    EbtEyebrow("Cajero")
                    Text(
                        state.cashierName.ifBlank { "Sin nombre" },
                        style = MaterialTheme.typography.titleMedium,
                        color = EbtColors.Paper,
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    EbtEyebrow("Terminal")
                    Text(
                        state.terminal?.name.orEmpty().ifBlank { "—" },
                        style = MaterialTheme.typography.bodyMedium,
                        color = EbtColors.Paper,
                    )
                    Text(
                        state.terminal?.location.orEmpty(),
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
            }
        }

        EbtCard {
            EbtEyebrow("Fondo de caja")
            Spacer(Modifier.height(4.dp))
            Text(
                formatMoney(value),
                style = MaterialTheme.typography.displaySmall,
                color = EbtColors.Paper,
            )
            Spacer(Modifier.height(EbtDimens.Gap))
            PosAmountKeypad(value = amount, onValueChange = { amount = it })
        }

        if (state.actionError != null) {
            EbtCard {
                Text("No se pudo abrir el turno", style = MaterialTheme.typography.titleMedium, color = EbtColors.Danger)
                Spacer(Modifier.height(4.dp))
                Text(state.actionError, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }

        EbtPrimaryButton(
            text = "Abrir turno con ${formatMoney(value)}",
            onClick = { onOpen(value) },
            modifier = Modifier.fillMaxWidth(),
            loading = state.busy,
        )
        EbtTextButton("Cambiar de terminal", onClick = onChangeTerminal, modifier = Modifier.fillMaxWidth())
    }
}

/** El nombre que el telefono trae en sus ajustes («Galaxy Tab A8»); el modelo de fabrica solo si no tiene. */
private fun defaultTerminalName(context: Context): String {
    val propio = runCatching { Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME) }.getOrNull()
    val aparato = propio?.trim()?.ifBlank { null } ?: Build.MODEL?.trim().orEmpty()
    return if (aparato.isBlank()) "Taquilla" else "Taquilla en $aparato"
}
