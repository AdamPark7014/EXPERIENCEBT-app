package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.platform.attempt
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.components.EbtHoja
import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.async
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
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.diasHasta
import mx.experiencebt.mobile.ui.util.duracion
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatTime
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
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.util.eventTone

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
        _state.value = ScheduleUiState(hub = repo.hubVisto(eventId), schedule = Memoria.leer("fechas:$eventId"))
        load(eventId, initial = true)
    }

    fun refresh(eventId: String) = load(eventId, initial = false)

    private fun load(eventId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial && it.hub == null, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                // A la vez: en fila, las fechas esperaban dos vueltas al servidor.
                coroutineScope {
                    val fases = async { attempt { repo.schedule(eventId) }.getOrNull() }
                    val hub = repo.hub(eventId)
                    val schedule = fases.await()
                    if (schedule != null) Memoria.guardar("fechas:$eventId", schedule)
                    _state.update { it.copy(load = LoadState.Idle, hub = hub, schedule = schedule ?: it.schedule) }
                }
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
    var showWindows by remember { mutableStateOf(false) }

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
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                val faltan = parseInstant(startsAt)?.takeIf { it.isAfter(Instant.now()) }?.let { diasHasta(it, zona = zone.id) }
                if (faltan != null) {
                    item(key = "cuenta", ancho = true) {
                        val duracionMin = JsonMaps.int(eventMap, "durationMinutes")
                        EbtCifraPrincipal(
                            label = if (faltan == 0) "Es el día del evento" else "Faltan para el evento",
                            value = when (faltan) { 0 -> "Hoy"; 1 -> "1 día"; else -> "${formatInt(faltan)} días" },
                            oscura = true,
                            datos = listOfNotNull(
                                formatTime(JsonMaps.str(eventMap, "doorsAt"), zone.id)?.let { "Puertas" to it },
                                formatTime(startsAt, zone.id)?.let { "Inicio" to it },
                                duracionMin?.let { "Duración" to duracion(it) },
                            ),
                            modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "fechas") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            "Fechas",
                            "Horario del evento",
                            trailing = {
                                val st = JsonMaps.str(eventMap, "status").ifBlank { event.status }
                                EbtChip(eventStatusLabel(event, st), eventTone(event, st))
                            },
                        )
                        DataRow("Inicio", formatEventDate(startsAt, zone.id) ?: "Sin definir")
                        DataRow("Fin", formatEventDate(JsonMaps.str(eventMap, "endsAt"), zone.id) ?: "Sin definir")
                        DataRow("Apertura de puertas", formatEventDate(JsonMaps.str(eventMap, "doorsAt"), zone.id) ?: "Sin definir")
                        val duration = JsonMaps.int(eventMap, "durationMinutes")
                        DataRow("Duración", if (duration != null) duracion(duration) else "Sin definir")
                        DataRow("Zona horaria", mx.experiencebt.mobile.ui.util.timeZoneLabel(zone.id))
                        val rescheduledFrom = JsonMaps.str(eventMap, "rescheduledFrom")
                        if (rescheduledFrom.isNotBlank()) {
                            DataRow("Fecha anterior", formatEventDate(rescheduledFrom, zone.id) ?: rescheduledFrom)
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
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            "Fechas de venta",
                            "Cuándo se anuncia, publica y vende",
                            trailing = { if (canWrite) EbtTextButton("Cambiar", { showWindows = true }) },
                        )
                        DataRow("Anuncio", formatEventDate(announce, zone.id) ?: "Sin definir")
                        DataRow("Publicación automática", formatEventDate(publish, zone.id) ?: "Sin definir")
                        DataRow("Inicio de venta", formatEventDate(salesStart, zone.id) ?: "Sin definir")
                        DataRow("Cierre de venta", formatEventDate(salesEnd, zone.id) ?: "Sin definir")
                    }
                }

                val phases = ui.schedule?.phases.orEmpty()
                item(key = "fases-header", ancho = true) {
                    EbtSectionHeader(
                        "Fases de venta",
                        if (phases.isEmpty()) null else "${phases.size} fases",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
                if (phases.isEmpty()) {
                    item(key = "fases-vacio", ancho = true) {
                        ConsoleNote(
                            "Sin fases de venta. Todo el inventario se vende bajo la ventana general del evento.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                } else {
                    items(phases) { phase -> PhaseCard(phase, zone) }
                }

                val conflicts = ui.schedule?.conflicts.orEmpty()
                if (conflicts.isNotEmpty()) {
                    item(key = "conflictos-header", ancho = true) {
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
                            val at = formatEventDate(JsonMaps.str(conflict, "startsAt"), zone.id)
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
                            "Tu cuenta puede ver las fechas, no cambiarlas.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

            }
        }
    }

    if (showWindows && canWrite) {
        VentanasDialog(event.id, eventMap, zone, onDismiss = { showWindows = false }, onSaved = { showWindows = false; vm.refresh(event.id) })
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

/** Una fase en tres lineas: como se llama, cuando corre y con que condiciones vende. */
@Composable
private fun PhaseCard(phase: Map<String, Any?>, zone: ZoneId) {
    val tipo = phaseKindLabel(JsonMaps.str(phase, "kind"))
    val nombre = JsonMaps.str(phase, "name").ifBlank { tipo }
    val desde = formatEventDate(JsonMaps.str(phase, "startsAt"), zone.id)
    val hasta = formatEventDate(JsonMaps.str(phase, "endsAt"), zone.id)
    val fechas = when {
        desde != null && hasta != null -> "Del ${desde.replaceFirstChar(Char::lowercase)} al ${hasta.replaceFirstChar(Char::lowercase)}"
        desde != null -> "Desde el ${desde.replaceFirstChar(Char::lowercase)}"
        hasta != null -> "Hasta el ${hasta.replaceFirstChar(Char::lowercase)}"
        else -> "Sin fechas"
    }
    val canales = (phase["channels"] as? List<*>)?.filterIsInstance<String>().orEmpty()
    val condiciones = listOfNotNull(
        tipo.takeIf { it != nombre },
        canales.joinToString(" y ") { channelLabel(it) }.ifBlank { null },
        JsonMaps.int(phase, "maxPerOrder")?.let { "hasta $it por orden" },
        JsonMaps.int(phase, "allocationPercent")?.let { "$it % del inventario" },
        JsonMaps.num(phase, "discountPercent")?.let { "${it.toInt()} % de descuento" },
        "con código".takeIf { JsonMaps.str(phase, "code").isNotBlank() },
        JsonMaps.str(phase, "notes").ifBlank { null },
    )
    EbtRow(
        title = nombre,
        subtitle = fechas,
        meta = condiciones.joinToString(" · ").ifBlank { null },
        trailing = {
            val st = JsonMaps.str(phase, "status")
            EbtChip(phaseStatusLabel(st), phaseStatusTone(st))
        },
    )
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
        EbtHoja(
            titulo = "Confirmar reprogramación",
            accion = "Sí, reprogramar",
            cargando = working,
            onAccion = { onConfirm(newInstant.toString(), reason.trim()) },
            onCerrar = { if (!working) confirming = false },
        ) {
            Text(
                "El evento pasa de ${formatEventDate(currentStartsAt, zone.id) ?: "sin fecha"} a ${dayLabel.format(date)} a las $timeText (hora de ${mx.experiencebt.mobile.ui.util.timeZoneLabel(zone.id)}).",
                style = MaterialTheme.typography.bodyMedium,
                color = EbtColors.Paper,
            )
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Revisamos que el recinto esté libre y guardamos el cambio con tu motivo.",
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

    EbtHoja(
        titulo = "Reprogramar evento",
        accion = "Continuar",
        activa = reasonOk && moved,
        cargando = working,
        onAccion = { confirming = true },
        onCerrar = onDismiss,
    ) {
        Text(
            "Fecha actual: ${formatEventDate(currentStartsAt, zone.id) ?: "sin definir"}",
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
