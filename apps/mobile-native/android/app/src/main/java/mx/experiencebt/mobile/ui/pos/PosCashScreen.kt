package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosZReport
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtKpi
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.components.EbtPaneles
import mx.experiencebt.mobile.ui.components.LocalAncho

data class PosCashUiState(
    val loadingReports: Boolean = false,
    val reports: List<PosZReport> = emptyList(),
    val reportsError: String? = null,
    val reportsForbidden: Boolean = false,
    val reportsOffline: Boolean = false,
    val retiro: AvisoDeCaja? = null,
    val cierre: AvisoDeCaja? = null,
)

/** El resultado de un retiro o de un cierre; se pinta junto a su boton, no arriba de la pantalla. */
data class AvisoDeCaja(val texto: String, val esError: Boolean)

/** Historial de cortes. El resumen en vivo vive en el estado del turno. */
class PosCashViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val _state = MutableStateFlow(PosCashUiState())
    val state: StateFlow<PosCashUiState> = _state.asStateFlow()

    private var loaded = false

    fun loadReports(organizationId: String?, force: Boolean = false) {
        if (loaded && !force) return
        loaded = true
        _state.value = _state.value.copy(loadingReports = true, reportsError = null, reportsForbidden = false, reportsOffline = false)
        viewModelScope.launch {
            runCatching { repo.zReports(organizationId) }
                .onSuccess { _state.value = _state.value.copy(loadingReports = false, reports = it) }
                .onFailure {
                    _state.value = _state.value.copy(
                        loadingReports = false,
                        reportsForbidden = it.isForbidden(),
                        reportsOffline = it.isOffline(),
                        reportsError = if (it.isForbidden() || it.isOffline()) null else it.toUserMessage(),
                    )
                }
        }
    }

    fun avisarRetiro(texto: String, esError: Boolean) {
        _state.value = _state.value.copy(retiro = AvisoDeCaja(texto, esError))
    }

    fun avisarCierre(error: String?) {
        _state.value = _state.value.copy(cierre = error?.let { AvisoDeCaja(it, esError = true) })
    }
}

/**
 * Caja: lo que hay, lo que sale y el cierre.
 *
 * El cierre pide conteo real y PIN de gerente. El PIN se valida contra el
 * servidor ANTES de cerrar, para que un dedo mal puesto no deje el turno a
 * medias.
 */
@Composable
fun PosCashScreen(shift: PosShiftViewModel, modifier: Modifier = Modifier) {
    val vm: PosCashViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()
    val summary = shiftState.summary

    var dropAmount by remember { mutableStateOf("") }
    var dropNote by remember { mutableStateOf("") }
    var counted by remember { mutableStateOf("") }
    var managerPin by remember { mutableStateOf("") }
    var confirmClose by remember { mutableStateOf(false) }

    LaunchedEffect(shiftState.organizationId) { vm.loadReports(shiftState.organizationId) }
    LaunchedEffect(Unit) { shift.refreshSummary() }

    val countedValue = counted.toDoubleOrNull()
    val variance = countedValue?.let { it - (summary?.expectedCash ?: 0.0) }

    val doble = LocalAncho.current.doble
    val historial = @Composable {
        Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
            // ------------------------------------------------------ historial
            EbtSectionHeader("Cortes anteriores", "Turnos ya cerrados en esta organización.")
            when {
                state.loadingReports -> EbtLoading("Cargando cortes…")
                state.reportsForbidden -> EbtChip("Tu cuenta no puede ver los cortes anteriores.", EbtTone.Warning)
                state.reportsOffline -> EbtChip("Sin conexión: los cortes anteriores se cargan con red.", EbtTone.Warning)
                state.reportsError != null -> EbtCard {
                    Text(state.reportsError!!, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtSecondaryButton(
                        "Reintentar",
                        onClick = { vm.loadReports(shiftState.organizationId, force = true) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                state.reports.isEmpty() -> EbtCard {
                    Text(
                        "Todavía no hay cortes cerrados.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = EbtColors.Muted,
                    )
                }
                else -> EbtCard(padding = 0.dp) {
                    state.reports.forEachIndexed { index, report ->
                        if (index > 0) EbtDivider()
                        ZReportRow(report)
                    }
                }
            }
            Spacer(Modifier.height(EbtDimens.Gutter))
        }
    }
    EbtPaneles(
        modifier,
        izquierda = {
            EbtSectionHeader(
                "Turno en curso",
                "Lo que debe haber en la caja ahora.",
                trailing = {
                    EbtTextButton("Actualizar", { shift.refreshSummary() })
                },
            )

            when {
                shiftState.summaryLoading && summary == null -> EbtLoading("Cargando el turno…")
                summary == null -> EbtCard {
                    Text(
                        shiftState.summaryError ?: "Todavía no hay datos del turno.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtPrimaryButton("Reintentar", onClick = { shift.refreshSummary() }, modifier = Modifier.fillMaxWidth())
                }
                else -> {
                    if (shiftState.summaryError != null) {
                        EbtChip(shiftState.summaryError!!, EbtTone.Warning)
                    }
                    EbtCifraPrincipal(
                        oscura = true,
                        label = "Efectivo esperado en caja",
                        value = formatMoneyCorto(summary.expectedCash),
                        datos = listOf(
                            "Fondo" to formatMoneyCorto(summary.openingCash),
                            "Cobrado" to formatMoneyCorto(summary.cashSales),
                            "Retiros" to formatMoneyCorto(summary.dropsTotal),
                        ),
                    )
                    EbtCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                            EbtKpi("Total vendido", formatMoneyCorto(summary.revenue), Modifier.weight(1f))
                            EbtKpi("Con tarjeta", formatMoneyCorto(summary.cardSales), Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                            EbtKpi("Ventas", formatInt(summary.transactions), Modifier.weight(1f))
                            EbtKpi("Cortesías", formatInt(summary.compCount), Modifier.weight(1f))
                        }
                    }
                }
            }

            if (shiftState.pending > 0) {
                EbtCard {
                    Text(
                        "${shiftState.pending} ventas sin sincronizar",
                        style = MaterialTheme.typography.titleMedium,
                        color = EbtColors.Warning,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Se suman al resumen cuando se envíen. Hazlo antes de cerrar el turno.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    shiftState.pendingSales.take(5).forEach { pending ->
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        Text(
                            "Ref. ${pending.reference} · ${formatTime(pending.createdAt)} · ${pending.attempts} intentos",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Faint,
                        )
                        if (!pending.lastError.isNullOrBlank()) {
                            Text(pending.lastError, style = MaterialTheme.typography.labelSmall, color = EbtColors.Danger)
                        }
                    }
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtPrimaryButton(
                        text = "Sincronizar ahora",
                        onClick = { shift.retrySync() },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = shiftState.online,
                        loading = shiftState.syncing,
                    )
                }
            }

            if (doble) historial()
        },
        derecha = {
            // ------------------------------------------------------ retiro
            EbtSectionHeader("Retiro de efectivo", "Saca dinero de la caja sin cerrar el turno.")
            EbtCard {
                EbtTextField(
                    value = dropAmount,
                    onValueChange = { dropAmount = it.filter { c -> c.isDigit() || c == '.' } },
                    label = "Importe a retirar",
                    keyboardType = KeyboardType.Decimal,
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextField(
                    value = dropNote,
                    onValueChange = { dropNote = it },
                    label = "Motivo (opcional)",
                    imeAction = ImeAction.Done,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtPrimaryButton(
                    text = "Registrar retiro",
                    onClick = {
                        val amount = dropAmount.toDoubleOrNull()
                        if (amount == null || amount <= 0.0) {
                            vm.avisarRetiro("Escribe un importe mayor a cero.", true)
                        } else {
                            shift.cashDrop(amount, dropNote) { error ->
                                if (error == null) {
                                    dropAmount = ""
                                    dropNote = ""
                                }
                                vm.avisarRetiro(error ?: "Retiro de ${formatMoney(amount)} registrado.", error != null)
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !shiftState.busy,
                    loading = shiftState.busy,
                )
                state.retiro?.let {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Aviso(it.texto, it.esError)
                }
            }

            // ------------------------------------------------------ cierre Z
            EbtSectionHeader("Cierre de turno", "Cuenta el efectivo y cierra con el PIN de gerencia.")
            EbtCard {
                EbtTextField(
                    value = counted,
                    onValueChange = { counted = it.filter { c -> c.isDigit() || c == '.' } },
                    label = "Efectivo contado",
                    keyboardType = KeyboardType.Decimal,
                    hint = summary?.let { "Esperado: ${formatMoney(it.expectedCash)}" },
                )
                if (variance != null) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtChip(
                        when {
                            variance > 0.009 -> "Sobrante de ${formatMoney(variance)}"
                            variance < -0.009 -> "Faltante de ${formatMoney(-variance)}"
                            else -> "Caja cuadrada"
                        },
                        when {
                            variance > 0.009 -> EbtTone.Info
                            variance < -0.009 -> EbtTone.Danger
                            else -> EbtTone.Success
                        },
                    )
                }
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextField(
                    value = managerPin,
                    onValueChange = { managerPin = it.filter { c -> c.isDigit() }.take(16) },
                    label = "PIN de gerente",
                    password = true,
                    keyboardType = KeyboardType.NumberPassword,
                    imeAction = ImeAction.Done,
                    hint = "Obligatorio si la diferencia pasa el límite de la organización.",
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                if (!confirmClose) {
                    EbtDangerButton(
                        text = "Cerrar turno",
                        onClick = { confirmClose = true },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = countedValue != null && !shiftState.busy,
                    )
                } else {
                    Text(
                        if (shiftState.pending > 0) {
                            "Hay ${shiftState.pending} ventas sin sincronizar. Si cierras ahora, se enviarán cuando vuelva la red, pero no entrarán en este corte."
                        } else {
                            "Se cerrará el turno con ${formatMoney(countedValue)} contados. No se puede deshacer."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Warning,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                        EbtDangerButton(
                            text = "Sí, cerrar",
                            onClick = {
                                val value = countedValue ?: return@EbtDangerButton
                                shift.closeShift(value, managerPin) { _, error ->
                                    confirmClose = false
                                    if (error == null) {
                                        counted = ""
                                        managerPin = ""
                                        vm.loadReports(shiftState.organizationId, force = true)
                                    }
                                    vm.avisarCierre(error)
                                }
                            },
                            modifier = Modifier.weight(1f),
                            enabled = !shiftState.busy,
                        )
                        EbtSecondaryButton("Cancelar", onClick = { confirmClose = false }, modifier = Modifier.weight(1f))
                    }
                }
                state.cierre?.let {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Aviso(it.texto, it.esError)
                }
            }

            if (!doble) historial()
        },
    )
}

@Composable
private fun ZReportRow(report: PosZReport) {
    val subtitle = listOfNotNull(
        report.transactions?.let { "$it ventas" },
        report.closingCash?.let { "contado ${formatMoney(it)}" },
    ).joinToString(" · ")
    EbtRow(
        title = formatMoney(report.revenue),
        subtitle = subtitle.takeIf { it.isNotBlank() },
        meta = listOfNotNull(
            report.terminalName,
            report.endedAt?.let { "${formatDay(it).orEmpty()} ${formatTime(it).orEmpty()}".trim() },
        ).joinToString(" · ").takeIf { it.isNotBlank() },
        trailing = {
            val variance = report.variance
            when {
                variance == null -> Unit
                variance > 0.009 -> EbtChip("Sobran ${formatMoneyCorto(variance)}", EbtTone.Info)
                variance < -0.009 -> EbtChip("Faltan ${formatMoneyCorto(-variance)}", EbtTone.Danger)
                else -> EbtChip("Cuadrado", EbtTone.Success)
            }
        },
    )
}
