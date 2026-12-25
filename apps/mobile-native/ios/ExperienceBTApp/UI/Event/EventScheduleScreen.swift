import SwiftUI

struct ScheduleUiState: Equatable, Sendable {
    var load = LoadState()
    var schedule: EventSchedule?
    var hub: EventHub?
    var saving = false
    var saveError: String?
}

/// Fechas, ventanas de venta y fases.
///
/// Se piden dos rutas porque ninguna basta sola: `events/schedule/events/{id}`
/// trae fases y conflictos, y el hub trae las fechas y las ventanas del evento
/// (el DTO `EventSchedule` no modela el objeto `event` que envuelve la respuesta
/// de la primera).
final class EventScheduleViewModel: ObservableObject {

    @Published private(set) var state = ScheduleUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        await load(eventId: eventId, initial: true)
    }

    @MainActor
    func load(eventId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            let hub = try await repository.hub(eventId: eventId)
            let schedule = try? await repository.schedule(eventId: eventId)
            state.load = .idle
            state.hub = hub
            state.schedule = schedule
        } catch {
            state.load = LoadState(error)
        }
    }

    /// - Returns: `true` si el cambio quedó guardado.
    @MainActor
    func reschedule(eventId: String, startsAtIso: String, reason: String) async -> Bool {
        state.saving = true
        state.saveError = nil
        do {
            try await repository.reschedule(eventId: eventId, startsAtIso: startsAtIso, reason: reason)
            // La fecha vive también en el bootstrap (tarjetas del hub): se
            // refresca para que la lista de eventos no quede desfasada.
            await AuthRepository.shared.refreshBootstrapQuietly()
            state.saving = false
            await load(eventId: eventId, initial: false)
            return true
        } catch {
            state.saving = false
            state.saveError = error.toUserMessage()
            return false
        }
    }

    func clearSaveError() {
        state.saveError = nil
    }
}

struct EventScheduleScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventScheduleViewModel()
    @State private var showReschedule = false

    private var state: ScheduleUiState { viewModel.state }
    private var eventMap: JsonObject { state.hub?.event ?? [:] }
    private var canWrite: Bool { event.can("event:write") }

    private var timeZone: TimeZone {
        TimeZone(identifier: JsonMaps.str(eventMap, "timezone")) ?? EbtFormat.timeZone
    }

    private var startsAt: String {
        JsonMaps.optionalStr(eventMap, "startsAt") ?? event.startsAt ?? ""
    }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.hub != nil,
            what: "las fechas de este evento",
            onRetry: { Task { await viewModel.load(eventId: event.id, initial: false) } }
        ) {
            content
        }
        .task(id: event.id) { await viewModel.bind(eventId: event.id) }
        .sheet(isPresented: $showReschedule) {
            RescheduleSheet(
                currentStartsAt: startsAt,
                timeZone: timeZone,
                working: state.saving,
                error: state.saveError,
                onDismiss: {
                    showReschedule = false
                    viewModel.clearSaveError()
                },
                onConfirm: { iso, reason in
                    Task {
                        if await viewModel.reschedule(eventId: event.id, startsAtIso: iso, reason: reason) {
                            showReschedule = false
                        }
                    }
                }
            )
        }
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                datesCard
                windowsSection
                phasesSection
                conflictsSection
                actionsSection
                ConsoleNote("Cambiar ventanas de venta o fases no está disponible desde la app: se hace en la consola web.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(eventId: event.id, initial: false) }
    }

    private var datesCard: some View {
        let statusRaw = JsonMaps.str(eventMap, "status")
        let status = statusRaw.isEmpty ? event.status : statusRaw
        let duration = JsonMaps.int(eventMap, "durationMinutes")
        let rescheduledFrom = JsonMaps.optionalStr(eventMap, "rescheduledFrom")
        let note = JsonMaps.optionalStr(eventMap, "scheduleNote")

        return EbtCard {
            EbtSectionHeader("Fechas", subtitle: "Horario del evento") {
                EbtChip(EbtFormat.eventStatusLabel(status), tone: EbtFormat.statusTone(status))
            }
            DataRow("Inicio", EbtFormat.eventDate(startsAt) ?? "Sin definir")
            DataRow("Fin", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "endsAt")) ?? "Sin definir")
            DataRow("Apertura de puertas", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "doorsAt")) ?? "Sin definir")
            DataRow("Duración", duration.map { "\($0) minutos" } ?? "Sin definir")
            DataRow("Zona horaria", EbtFormat.timeZoneLabel(timeZone.identifier))
            if let rescheduledFrom {
                DataRow("Fecha anterior", EbtFormat.eventDate(rescheduledFrom) ?? rescheduledFrom)
            }
            if let note {
                DataRow("Nota", note)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var windowsSection: some View {
        let announce = JsonMaps.optionalStr(eventMap, "announceAt")
        let publish = JsonMaps.optionalStr(eventMap, "publishAt")
        let salesStart = JsonMaps.optionalStr(eventMap, "salesStartAt")
        let salesEnd = JsonMaps.optionalStr(eventMap, "salesEndAt")

        if announce == nil && publish == nil && salesStart == nil && salesEnd == nil {
            ConsoleNote("Este evento no tiene ventanas de venta configuradas. Se definen desde la consola web; la API móvil solo las muestra.")
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            EbtCard {
                EbtSectionHeader("Ventanas de venta", subtitle: "Cuándo se anuncia, publica y vende")
                DataRow("Anuncio", EbtFormat.eventDate(announce) ?? "Sin definir")
                DataRow("Publicación automática", EbtFormat.eventDate(publish) ?? "Sin definir")
                DataRow("Inicio de venta", EbtFormat.eventDate(salesStart) ?? "Sin definir")
                DataRow("Cierre de venta", EbtFormat.eventDate(salesEnd) ?? "Sin definir")
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    @ViewBuilder
    private var phasesSection: some View {
        let phases = state.schedule?.phases ?? []
        EbtSectionHeader("Fases de venta", subtitle: phases.isEmpty ? nil : "\(phases.count) fases")
            .padding(.horizontal, EbtDimens.gutter)
        if phases.isEmpty {
            ConsoleNote("Sin fases de venta. Todo el inventario se vende bajo la ventana general del evento.")
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ForEach(Array(phases.enumerated()), id: \.offset) { _, phase in
                PhaseCard(phase: phase)
                    .padding(.horizontal, EbtDimens.gutter)
            }
        }
    }

    @ViewBuilder
    private var conflictsSection: some View {
        let conflicts = state.schedule?.conflicts ?? []
        if !conflicts.isEmpty {
            EbtSectionHeader("Conflictos de agenda", subtitle: "El recinto tiene otro compromiso en esa franja")
                .padding(.horizontal, EbtDimens.gutter)
            ForEach(Array(conflicts.enumerated()), id: \.offset) { _, conflict in
                EbtCard {
                    EbtChip(conflictLabel(JsonMaps.str(conflict, "kind")), tone: .warning)
                    Text(JsonMaps.str(conflict, "message"))
                        .font(.subheadline)
                        .foregroundStyle(EbtColors.paper)
                        .padding(.top, 6)
                    if let at = EbtFormat.eventDate(JsonMaps.optionalStr(conflict, "startsAt")) {
                        Text(at)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        }
    }

    @ViewBuilder
    private var actionsSection: some View {
        if canWrite {
            EbtPrimaryButton("Reprogramar evento") { showReschedule = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Solo puedes consultar las fechas: reprogramar exige el permiso event:write.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func conflictLabel(_ kind: String) -> String {
        switch kind.uppercased() {
        case "DUPLICATE": return "Misma hora"
        case "VENUE_OVERLAP": return "Traslape de recinto"
        case "TURNAROUND": return "Sin margen entre eventos"
        case "BLACKOUT": return "Recinto bloqueado"
        case "": return "Conflicto"
        default: return prettifyKey(kind)
        }
    }
}

// MARK: - Fase

private struct PhaseCard: View {

    let phase: JsonObject

    var body: some View {
        EbtCard {
            EbtSectionHeader(name, subtitle: kindLabel) {
                let status = JsonMaps.str(phase, "status")
                EbtChip(statusLabel(status), tone: statusTone(status))
            }
            DataRow("Desde", EbtFormat.eventDate(JsonMaps.optionalStr(phase, "startsAt")) ?? "Sin definir")
            DataRow("Hasta", EbtFormat.eventDate(JsonMaps.optionalStr(phase, "endsAt")) ?? "Sin definir")
            let channels = JsonMaps.stringList(phase, "channels")
            if !channels.isEmpty {
                DataRow("Canales", channels.map(channelLabel).joined(separator: ", "))
            }
            if let maxPerOrder = JsonMaps.int(phase, "maxPerOrder") {
                DataRow("Máximo por orden", String(maxPerOrder))
            }
            if let allocation = JsonMaps.int(phase, "allocationPercent") {
                DataRow("Inventario reservado", "\(allocation) %")
            }
            if let discount = JsonMaps.num(phase, "discountPercent") {
                DataRow("Descuento", "\(Int(discount)) %")
            }
            if JsonMaps.optionalStr(phase, "code") != nil {
                DataRow("Acceso", "Requiere código")
            }
            if let notes = JsonMaps.optionalStr(phase, "notes") {
                DataRow("Notas", notes)
            }
        }
    }

    private var name: String {
        let raw = JsonMaps.str(phase, "name")
        return raw.isEmpty ? kindLabel : raw
    }

    private var kindLabel: String {
        switch JsonMaps.str(phase, "kind").uppercased() {
        case "PRESALE": return "Preventa"
        case "MEMBERS": return "Miembros"
        case "PUBLIC": return "Pública"
        case "LAST_MINUTE": return "Última hora"
        case "DOOR": return "En puerta"
        case "": return "Fase"
        default: return prettifyKey(JsonMaps.str(phase, "kind"))
        }
    }

    private func statusLabel(_ status: String) -> String {
        switch status.uppercased() {
        case "SCHEDULED": return "Programada"
        case "ACTIVE": return "Activa"
        case "ENDED": return "Terminada"
        case "CANCELLED": return "Cancelada"
        default: return EbtFormat.statusLabel(status)
        }
    }

    private func statusTone(_ status: String) -> EbtTone {
        switch status.uppercased() {
        case "ACTIVE": return .success
        case "SCHEDULED": return .info
        case "ENDED": return .neutral
        case "CANCELLED": return .danger
        default: return .neutral
        }
    }
}

// MARK: - Reprogramar

private struct RescheduleSheet: View {

    let currentStartsAt: String
    let timeZone: TimeZone
    let working: Bool
    let error: String?
    let onDismiss: () -> Void
    let onConfirm: (String, String) -> Void

    @State private var date: Date
    @State private var reason = ""
    @State private var confirming = false

    init(
        currentStartsAt: String,
        timeZone: TimeZone,
        working: Bool,
        error: String?,
        onDismiss: @escaping () -> Void,
        onConfirm: @escaping (String, String) -> Void
    ) {
        self.currentStartsAt = currentStartsAt
        self.timeZone = timeZone
        self.working = working
        self.error = error
        self.onDismiss = onDismiss
        self.onConfirm = onConfirm
        _date = State(initialValue: EbtFormat.parseDate(currentStartsAt) ?? Date())
    }

    private var reasonOk: Bool {
        let clean = reason.trimmingCharacters(in: .whitespacesAndNewlines)
        return !clean.isEmpty && clean.count <= 500
    }

    private var moved: Bool {
        guard let current = EbtFormat.parseDate(currentStartsAt) else { return true }
        return abs(current.timeIntervalSince(date)) >= 60
    }

    private var iso: String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.string(from: date)
    }

    var body: some View {
        if confirming {
            ConsoleFormSheet(
                title: "Confirmar reprogramación",
                confirmLabel: "Sí, reprogramar",
                working: working,
                onConfirm: { onConfirm(iso, reason.trimmingCharacters(in: .whitespacesAndNewlines)) },
                onDismiss: { if !working { confirming = false } }
            ) {
                Text("El evento pasa de \(EbtFormat.eventDate(currentStartsAt) ?? "sin fecha") a \(newDateLabel) (\(timeZone.identifier)).")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                Text("La API revisa conflictos con el recinto y deja el cambio en la auditoría con el motivo que escribiste.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        } else {
            ConsoleFormSheet(
                title: "Reprogramar evento",
                confirmLabel: "Continuar",
                isConfirmEnabled: reasonOk && moved,
                working: working,
                onConfirm: { confirming = true },
                onDismiss: onDismiss
            ) {
                Text("Fecha actual: \(EbtFormat.eventDate(currentStartsAt) ?? "sin definir")")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                DatePicker(
                    "Nueva fecha y hora",
                    selection: $date,
                    displayedComponents: [.date, .hourAndMinute]
                )
                .datePickerStyle(.graphical)
                .environment(\.timeZone, timeZone)
                .tint(EbtColors.silver)
                EbtTextField(
                    "Motivo",
                    text: $reason,
                    error: reason.count > 500 ? "El motivo no puede pasar de 500 caracteres" : nil,
                    hint: "Queda en la auditoría. Obligatorio."
                )
                if !moved {
                    Text("Elige una fecha u hora distinta a la actual.")
                        .font(.caption)
                        .foregroundStyle(EbtColors.warning)
                }
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        }
    }

    private var newDateLabel: String {
        let formatter = DateFormatter()
        formatter.locale = EbtFormat.locale
        formatter.timeZone = timeZone
        formatter.dateFormat = "EEEE d 'de' MMMM yyyy, HH:mm"
        return formatter.string(from: date)
    }
}
