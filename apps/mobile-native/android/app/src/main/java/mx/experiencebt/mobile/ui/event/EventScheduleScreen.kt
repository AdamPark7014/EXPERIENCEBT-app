package mx.experiencebt.mobile.ui.event

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.model.EventSchedule
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.parseInstant
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Fechas, ventanas de venta y fases.
 *
 * Se piden dos rutas porque ninguna basta sola: `events/schedule/events/{id}`
 * trae fases y conflictos, y el hub trae las fechas y las ventanas del evento
 * (el DTO `EventSchedule` no modela el objeto `event` que envuelve la respuesta
 * de la primera, ver notas del handoff).
 */

data class ScheduleUiState(
    val load: LoadState = LoadState(),
    val schedule: EventSchedule? = null,
    val hub: EventHub? = null,
    val saving: Boolean = false,
    val saveError: String? = null,
    val savedAt: Long? = null,
)

class EventScheduleViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val auth = AuthRepository.get(app.applicationContext)
    private val _state = MutableStateFlow(ScheduleUiState())
    val state: StateFlow<ScheduleUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, initial = true)
    }

    fun refresh(eventId: String) = load(eventId, initial = false)

    private fun load(eventId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val hub = repo.hub(eventId)
                val schedule = try { repo.schedule(eventId) } catch (e: Exception) { null }
                _state.update { it.copy(load = LoadState.Idle, hub = hub, schedule = schedule) }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }

    fun reschedule(eventId: String, startsAtIso: String, reason: String, onDone: () -> Unit) {
        _state.update { it.copy(saving = true, saveError = null) }
        viewModelScope.launch {
            try {
                repo.reschedule(eventId, startsAtIso, reason)
                // La fecha vive tambien en el bootstrap (tarjetas del hub): se
                // refresca para que la lista de eventos no quede desfasada.
                auth.refreshBootstrapQuietly()
                _state.update { it.copy(saving = false, savedAt = System.currentTimeMillis()) }
                onDone()
                load(eventId, initial = false)
            } catch (e: Exception) {
                _state.update { it.copy(saving = false, saveError = e.toUserMessage()) }
            }
        }
    }

    fun clearSaveError() = _state.update { it.copy(saveError = null) }
}

@Composable
fun EventScheduleScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventScheduleViewModel = viewModel()
    val ui by vm.state.collectAsState()
    var showReschedule by remember { mutableStateOf(false) }

    LaunchedEffect(event.id) { vm.bind(event.id) }

    val eventMap = ui.hub?.event.orEmpty()
    val zone = remember(eventMap) {
        runCatching { ZoneId.of(JsonMaps.str(eventMap, "timezone")) }.getOrNull() ?: MexicoCity
    }
    val startsAt = JsonMaps.str(eventMap, "startsAt").ifBlank { event.startsAt.orEmpty() }
    val canWrite = event.can("event:write")

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.hub != null,
        what = "las fechas de este evento",
        onRetry = { vm.refresh(event.id) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id) }) {
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                item(key = "fechas") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            "Fechas",
                            "Horario del evento",
                            trailing = {
                                val st = JsonMaps.str(eventMap, "status").ifBlank { event.status }
                                EbtChip(eventStatusLabel(st), statusTone(st))
                            },
                        )
                        DataRow("Inicio", formatEventDate(startsAt) ?: "Sin definir")
                        DataRow("Fin", formatEventDate(JsonMaps.str(eventMap, "endsAt")) ?: "Sin definir")
                        DataRow("Apertura de puertas", formatEventDate(JsonMaps.str(eventMap, "doorsAt")) ?: "Sin definir")
                        val duration = JsonMaps.int(eventMap, "durationMinutes")
                        DataRow("Duración", if (duration != null) "$duration minutos" else "Sin definir")
                        DataRow("Zona horaria", mx.experiencebt.mobile.ui.util.timeZoneLabel(zone.id))
                        val rescheduledFrom = JsonMaps.str(eventMap, "rescheduledFrom")
                        if (rescheduledFrom.isNotBlank()) {
                            DataRow("Fecha anterior", formatEventDate(rescheduledFrom) ?: rescheduledFrom)
                        }
                        val note = JsonMaps.str(eventMap, "scheduleNote")
                        if (note.isNotBlank()) DataRow("Nota", note)
                    }
                }

                item(key = "ventanas") {
                    val announce = JsonMaps.str(eventMap, "announceAt")
                    val publish = JsonMaps.str(eventMap, "publishAt")
                    val salesStart = JsonMaps.str(eventMap, "salesStartAt")
                    val salesEnd = JsonMaps.str(eventMap, "salesEndAt")
                    if (listOf(announce, publish, salesStart, salesEnd).all { it.isBlank() }) {
                        ConsoleNote(
                            "Este evento no tiene ventanas de venta configuradas. Se definen desde la consola web; la API móvil solo las muestra.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    } else {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Ventanas de venta", "Cuándo se anuncia, publica y vende")
                            DataRow("Anuncio", formatEventDate(announce) ?: "Sin definir")
                            DataRow("Publicación automática", formatEventDate(publish) ?: "Sin definir")
                            DataRow("Inicio de venta", formatEventDate(salesStart) ?: "Sin definir")
                            DataRow("Cierre de venta", formatEventDate(salesEnd) ?: "Sin definir")
                        }
                    }
                }

                val phases = ui.schedule?.phases.orEmpty()
                item(key = "fases-header") {
                    EbtSectionHeader(
                        "Fases de venta",
                        if (phases.isEmpty()) null else "${phases.size} fases",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
                if (phases.isEmpty()) {
                    item(key = "fases-vacio") {
                        ConsoleNote(
                            "Sin fases de venta. Todo el inventario se vende bajo la ventana general del evento.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                } else {
                    items(phases) { phase -> PhaseCard(phase) }
                }

                val conflicts = ui.schedule?.conflicts.orEmpty()
                if (conflicts.isNotEmpty()) {
                    item(key = "conflictos-header") {
                        EbtSectionHeader(
                            "Conflictos de agenda",
                            "El recinto tiene otro compromiso en esa franja",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    items(conflicts) { conflict ->
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                                EbtChip(conflictLabel(JsonMaps.str(conflict, "kind")), EbtTone.Warning)
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(
                                JsonMaps.str(conflict, "message"),
                                style = MaterialTheme.typography.bodyMedium,
                                color = EbtColors.Paper,
                            )
                            val at = formatEventDate(JsonMaps.str(conflict, "startsAt"))
                            if (at != null) {
                                Text(at, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                            }
                        }
                    }
                }

                item(key = "acciones") {
                    if (canWrite) {
                        EbtPrimaryButton(
                            "Reprogramar evento",
                            { showReschedule = true },
                            Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth(),
                        )
                    } else {
                        ConsoleNote(
                            "Solo puedes consultar las fechas: reprogramar exige el permiso event:write.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "nota-api") {
                    ConsoleNote(
                        "Cambiar ventanas de venta o fases no está disponible desde la app: se hace en la consola web.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }

    if (showReschedule && canWrite) {
        RescheduleDialog(
            currentStartsAt = startsAt,
            zone = zone,
            working = ui.saving,
            error = ui.saveError,
            onDismiss = { showReschedule = false; vm.clearSaveError() },
            onConfirm = { iso, reason ->
                vm.reschedule(event.id, iso, reason) { showReschedule = false }
            },
        )
    }
}

private val MexicoCity: ZoneId = ZoneId.of("America/Mexico_City")

private fun conflictLabel(kind: String): String = when (kind.uppercase()) {
    "DUPLICATE" -> "Misma hora"
    "VENUE_OVERLAP" -> "Traslape de recinto"
    "TURNAROUND" -> "Sin margen entre eventos"
    "BLACKOUT" -> "Recinto bloqueado"
    "" -> "Conflicto"
    else -> kind.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private fun phaseKindLabel(kind: String): String = when (kind.uppercase()) {
    "PRESALE" -> "Preventa"
    "MEMBERS" -> "Miembros"
    "PUBLIC" -> "Pública"
    "LAST_MINUTE" -> "Última hora"
    "DOOR" -> "En puerta"
    "" -> "Fase"
    else -> kind.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private fun phaseStatusLabel(status: String): String = when (status.uppercase()) {
    "SCHEDULED" -> "Programada"
    "ACTIVE" -> "Activa"
    "ENDED" -> "Terminada"
    "CANCELLED" -> "Cancelada"
    else -> statusLabel(status)
}

private fun phaseStatusTone(status: String): EbtTone = when (status.uppercase()) {
    "ACTIVE" -> EbtTone.Success
    "SCHEDULED" -> EbtTone.Info
    "ENDED" -> EbtTone.Neutral
    "CANCELLED" -> EbtTone.Danger
    else -> EbtTone.Neutral
}

@Composable
private fun PhaseCard(phase: Map<String, Any?>) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader(
            JsonMaps.str(phase, "name").ifBlank { phaseKindLabel(JsonMaps.str(phase, "kind")) },
            phaseKindLabel(JsonMaps.str(phase, "kind")),
            trailing = {
                val st = JsonMaps.str(phase, "status")
                EbtChip(phaseStatusLabel(st), phaseStatusTone(st))
            },
        )
        DataRow("Desde", formatEventDate(JsonMaps.str(phase, "startsAt")) ?: "Sin definir")
        DataRow("Hasta", formatEventDate(JsonMaps.str(phase, "endsAt")) ?: "Sin definir")
        val channels = (phase["channels"] as? List<*>)?.filterIsInstance<String>().orEmpty()
        if (channels.isNotEmpty()) {
            DataRow("Canales", channels.joinToString(", ") { channelLabel(it) })
        }
        val maxPerOrder = JsonMaps.int(phase, "maxPerOrder")
        if (maxPerOrder != null) DataRow("Máximo por orden", maxPerOrder.toString())
        val allocation = JsonMaps.int(phase, "allocationPercent")
        if (allocation != null) DataRow("Inventario reservado", "$allocation %")
        val discount = JsonMaps.num(phase, "discountPercent")
        if (discount != null) DataRow("Descuento", "${discount.toInt()} %")
        if (JsonMaps.str(phase, "code").isNotBlank()) DataRow("Acceso", "Requiere código")
        val notes = JsonMaps.str(phase, "notes")
        if (notes.isNotBlank()) DataRow("Notas", notes)
    }
}

// --------------------------------------------------------------- reprogramar

private val dayLabel = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM yyyy", Locale("es", "MX"))

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RescheduleDialog(
    currentStartsAt: String,
    zone: ZoneId,
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (String, String) -> Unit,
) {
    val initial = remember(currentStartsAt, zone) {
        parseInstant(currentStartsAt)?.atZone(zone)?.toLocalDateTime() ?: LocalDateTime.now(zone)
    }
    var date by remember { mutableStateOf<LocalDate>(initial.toLocalDate()) }
    var hour by remember { mutableStateOf(initial.hour) }
    var minute by remember { mutableStateOf(initial.minute) }
    var reason by remember { mutableStateOf("") }
    var showDate by remember { mutableStateOf(false) }
    var showTime by remember { mutableStateOf(false) }
    var confirming by remember { mutableStateOf(false) }

    val newInstant = remember(date, hour, minute, zone) {
        date.atTime(hour, minute).atZone(zone).toInstant()
    }
    val reasonOk = reason.trim().length in 1..500
    val moved = remember(newInstant, currentStartsAt) {
        parseInstant(currentStartsAt)?.let { it != newInstant } ?: true
    }
    val timeText = String.format(Locale("es", "MX"), "%02d:%02d", hour, minute)

    if (confirming) {
        ConsoleDialog(
            title = "Confirmar reprogramación",
            confirmLabel = "Sí, reprogramar",
            working = working,
            onConfirm = { onConfirm(newInstant.toString(), reason.trim()) },
            onDismiss = { if (!working) confirming = false },
        ) {
            Text(
                "El evento pasa de ${formatEventDate(currentStartsAt) ?: "sin fecha"} a ${dayLabel.format(date)} a las $timeText (${zone.id}).",
                style = MaterialTheme.typography.bodyMedium,
                color = EbtColors.Paper,
            )
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "La API revisa conflictos con el recinto y deja el cambio en la auditoría con el motivo que escribiste.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
            if (error != null) {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
            }
        }
        return
    }

    ConsoleDialog(
        title = "Reprogramar evento",
        confirmLabel = "Continuar",
        confirmEnabled = reasonOk && moved,
        working = working,
        onConfirm = { confirming = true },
        onDismiss = onDismiss,
    ) {
        Text(
            "Fecha actual: ${formatEventDate(currentStartsAt) ?: "sin definir"}",
            style = MaterialTheme.typography.bodySmall,
            color = EbtColors.Muted,
        )
        Spacer(Modifier.height(EbtDimens.Gap))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtSecondaryButton(dayLabel.format(date), { showDate = true }, Modifier.weight(1.6f))
            EbtSecondaryButton(timeText, { showTime = true }, Modifier.weight(1f))
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtTextField(
            value = reason,
            onValueChange = { if (it.length <= 500) reason = it },
            label = "Motivo",
            hint = "Queda en la auditoría. Obligatorio.",
            error = if (reason.isNotEmpty() && !reasonOk) "El motivo no puede pasar de 500 caracteres" else null,
            singleLine = false,
        )
        if (!moved) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Elige una fecha u hora distinta a la actual.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Warning,
            )
        }
        if (error != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
        }
    }

    if (showDate) {
        val dpState = rememberDatePickerState(
            initialSelectedDateMillis = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
        )
        DatePickerDialog(
            onDismissRequest = { showDate = false },
            confirmButton = {
                TextButton(onClick = {
                    dpState.selectedDateMillis?.let { millis ->
                        date = Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
                    }
                    showDate = false
                }) { Text("Aceptar", color = EbtColors.Silver) }
            },
            dismissButton = {
                TextButton(onClick = { showDate = false }) { Text("Cancelar", color = EbtColors.Muted) }
            },
        ) {
            DatePicker(state = dpState)
        }
    }

    if (showTime) {
        val tpState = rememberTimePickerState(initialHour = hour, initialMinute = minute, is24Hour = true)
        AlertDialog(
            onDismissRequest = { showTime = false },
            title = { Text("Hora de inicio", color = EbtColors.Paper) },
            text = { TimeInput(state = tpState) },
            confirmButton = {
                TextButton(onClick = {
                    hour = tpState.hour
                    minute = tpState.minute
                    showTime = false
                }) { Text("Aceptar", color = EbtColors.Silver) }
            },
            dismissButton = {
                TextButton(onClick = { showTime = false }) { Text("Cancelar", color = EbtColors.Muted) }
            },
            containerColor = EbtColors.Surface,
            titleContentColor = EbtColors.Paper,
            textContentColor = EbtColors.Muted,
        )
    }
}
