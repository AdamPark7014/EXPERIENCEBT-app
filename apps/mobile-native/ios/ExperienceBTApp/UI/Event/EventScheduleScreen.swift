import SwiftUI

struct ScheduleUiState: Equatable, Sendable {
    var load = LoadState()
    var schedule: EventSchedule?
    var hub: EventHub?
    var saving = false
    var saveError: String?
    var hecho: String?
    /// El recinto tiene otro compromiso ese día: solo entonces se ofrece cambiar de todos modos.
    var choca = false
    /// A cuántos les llegaría el aviso. `nil` mientras se cuenta.
    var compradores: Int?
    var sinContar = false
}

private func enPersonas(_ n: Int) -> String { n == 1 ? "1 persona" : "\(EbtFormat.int(n)) personas" }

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
        state.hub = Memoria.shared.leer("hub:\(eventId)")
        state.schedule = Memoria.shared.leer("fechas:\(eventId)")
        await load(eventId: eventId, initial: true)
    }

    @MainActor
    func load(eventId: String, initial: Bool) async {
        state.load = LoadState(loading: initial && state.hub == nil, refreshing: !initial)
        do {
            // A la vez: en fila, las fechas esperaban dos vueltas al servidor.
            let api = repository
            async let fases = try? api.schedule(eventId: eventId)
            let hub = try await api.hub(eventId: eventId)
            let schedule = await fases
            state.load = .idle
            state.hub = hub
            if let schedule {
                state.schedule = schedule
                Memoria.shared.guardar(schedule, en: "fechas:\(eventId)")
            }
        } catch {
            state.load = LoadState(error)
        }
    }

    /// Se cuenta al abrir la hoja, no antes: el número que se confirma es el de ese momento.
    @MainActor
    func contar(eventId: String) async {
        state.compradores = nil
        state.sinContar = false
        state.hecho = nil
        clearSaveError()
        let personas = try? await repository.compradores(eventId: eventId)
        state.compradores = personas
        state.sinContar = personas == nil
    }

    /// - Returns: `true` si el cambio quedó guardado.
    @MainActor
    func reschedule(eventId: String, startsAtIso: String, reason: String, avisar: Bool, aunqueChoque: Bool) async -> Bool {
        let api = repository
        return await guardar(eventId: eventId, listo: "Fecha cambiada", avisar: avisar) {
            try await api.reschedule(eventId: eventId, startsAtIso: startsAtIso, reason: reason, avisar: avisar, aunqueChoque: aunqueChoque)
        }
    }

    @MainActor
    func cancelar(eventId: String, reason: String, avisar: Bool) async -> Bool {
        let api = repository
        return await guardar(eventId: eventId, listo: "Evento cancelado y ventas cerradas", avisar: avisar) {
            try await api.cancelar(eventId: eventId, reason: reason, avisar: avisar)
        }
    }

    @MainActor
    private func guardar(eventId: String, listo: String, avisar: Bool, cambio: () async throws -> Void) async -> Bool {
        guard !state.saving else { return false }
        state.saving = true
        state.saveError = nil
        do {
            try await cambio()
            // La fecha vive también en el bootstrap (tarjetas del hub): se
            // refresca para que la lista de eventos no quede desfasada.
            await AuthRepository.shared.refreshBootstrapQuietly()
            state.saving = false
            state.hecho = avisar ? "\(listo). Avisando a \(enPersonas(state.compradores ?? 0))." : "\(listo)."
            await load(eventId: eventId, initial: false)
            return true
        } catch {
            state.saving = false
            state.saveError = error.toUserMessage()
            if let api = error as? ApiError, case .http(let codigo, _) = api { state.choca = codigo == 409 } else { state.choca = false }
            return false
        }
    }

    func clearSaveError() {
        state.saveError = nil
        state.choca = false
    }
}

struct EventScheduleScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventScheduleViewModel()
    @State private var showReschedule = false
    @State private var showWindows = false
    @State private var showCancel = false

    private var state: ScheduleUiState { viewModel.state }
    private var eventMap: JsonObject { state.hub?.event ?? [:] }
    private var canWrite: Bool { event.can("event:write") }
    private var cancelado: Bool { (JsonMaps.optionalStr(eventMap, "status") ?? event.status) == "CANCELLED" }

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
        .sheet(isPresented: $showWindows) {
            VentanasSheet(eventId: event.id, evento: eventMap, timeZone: timeZone) {
                showWindows = false
                await viewModel.load(eventId: event.id, initial: false)
            } onDismiss: { showWindows = false }
        }
        .sheet(isPresented: $showReschedule) {
            RescheduleSheet(
                currentStartsAt: startsAt,
                timeZone: timeZone,
                estado: state,
                onDismiss: {
                    showReschedule = false
                    viewModel.clearSaveError()
                },
                onEditar: { viewModel.clearSaveError() },
                onConfirm: { iso, reason, avisar, aunqueChoque in
                    Task {
                        if await viewModel.reschedule(eventId: event.id, startsAtIso: iso, reason: reason, avisar: avisar, aunqueChoque: aunqueChoque) {
                            showReschedule = false
                        }
                    }
                }
            )
            .task { await viewModel.contar(eventId: event.id) }
        }
        .sheet(isPresented: $showCancel) {
            CancelarHoja(
                estado: state,
                onDismiss: {
                    showCancel = false
                    viewModel.clearSaveError()
                },
                onConfirm: { reason, avisar in
                    Task {
                        if await viewModel.cancelar(eventId: event.id, reason: reason, avisar: avisar) { showCancel = false }
                    }
                }
            )
            .task { await viewModel.contar(eventId: event.id) }
        }
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                cuenta
                datesCard
                windowsSection
                phasesSection
                conflictsSection
                actionsSection
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(eventId: event.id, initial: false) }
    }

    @ViewBuilder
    private var cuenta: some View {
        if let inicio = EbtFormat.parseDate(startsAt), inicio > Date() {
            let faltan = EbtFormat.diasHasta(inicio, en: timeZone.identifier)
            EbtCifraPrincipal(
                label: faltan == 0 ? "Es el día del evento" : "Faltan para el evento",
                value: faltan == 0 ? "Hoy" : faltan == 1 ? "1 día" : "\(EbtFormat.int(faltan)) días",
                oscura: true,
                datos: [
                    EbtFormat.time(JsonMaps.optionalStr(eventMap, "doorsAt"), en: timeZone.identifier).map { EbtDato("Puertas", $0) },
                    EbtFormat.time(startsAt, en: timeZone.identifier).map { EbtDato("Inicio", $0) },
                    JsonMaps.int(eventMap, "durationMinutes").map { EbtDato("Duración", EbtFormat.duracion($0)) }
                ]
            )
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private var datesCard: some View {
        let statusRaw = JsonMaps.str(eventMap, "status")
        let status = statusRaw.isEmpty ? event.status : statusRaw
        let duration = JsonMaps.int(eventMap, "durationMinutes")
        let rescheduledFrom = JsonMaps.optionalStr(eventMap, "rescheduledFrom")
        let note = JsonMaps.optionalStr(eventMap, "scheduleNote")

        return EbtCard {
            EbtSectionHeader("Fechas", subtitle: "Horario del evento") {
                EbtChip(EbtFormat.eventStatusLabel(event, status: status), tone: EbtFormat.eventTone(event, status: status))
            }
            DataRow("Inicio", EbtFormat.eventDate(startsAt, en: timeZone.identifier) ?? "Sin definir")
            DataRow("Fin", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "endsAt"), en: timeZone.identifier) ?? "Sin definir")
            DataRow("Apertura de puertas", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "doorsAt"), en: timeZone.identifier) ?? "Sin definir")
            DataRow("Duración", duration.map { EbtFormat.duracion($0) } ?? "Sin definir")
            DataRow("Zona horaria", EbtFormat.timeZoneLabel(timeZone.identifier))
            if let rescheduledFrom {
                DataRow("Fecha anterior", EbtFormat.eventDate(rescheduledFrom, en: timeZone.identifier) ?? rescheduledFrom)
            }
            if let note {
                DataRow("Nota", note)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var windowsSection: some View {
        let announce = JsonMaps.optionalStr(eventMap, "announceAt")
        let publish = JsonMaps.optionalStr(eventMap, "publishAt")
        let salesStart = JsonMaps.optionalStr(eventMap, "salesStartAt")
        let salesEnd = JsonMaps.optionalStr(eventMap, "salesEndAt")

        return EbtCard {
            EbtSectionHeader("Fechas de venta", subtitle: "Cuándo se anuncia, publica y vende") {
                if canWrite { EbtTextButton("Cambiar") { showWindows = true } }
            }
            DataRow("Anuncio", EbtFormat.eventDate(announce, en: timeZone.identifier) ?? "Sin definir")
            DataRow("Publicación automática", EbtFormat.eventDate(publish, en: timeZone.identifier) ?? "Sin definir")
            DataRow("Inicio de venta", EbtFormat.eventDate(salesStart, en: timeZone.identifier) ?? "Sin definir")
            DataRow("Cierre de venta", EbtFormat.eventDate(salesEnd, en: timeZone.identifier) ?? "Sin definir")
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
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
                PhaseCard(phase: phase, timeZone: timeZone)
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
                    if let at = EbtFormat.eventDate(JsonMaps.optionalStr(conflict, "startsAt"), en: timeZone.identifier) {
                        Text(at)
                            .font(.footnote)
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
            VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                if let hecho = state.hecho {
                    Text(hecho).font(.subheadline).foregroundStyle(EbtColors.success)
                }
                if cancelado {
                    ConsoleNote("El evento está cancelado. Las compras en línea se devuelven desde Ventas.")
                } else {
                    EbtPrimaryButton("Reprogramar evento") { showReschedule = true }
                    EbtTextButton("Cancelar evento", color: EbtColors.danger) { showCancel = true }
                        .frame(maxWidth: .infinity)
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Tu cuenta puede ver las fechas, no cambiarlas.")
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
    let timeZone: TimeZone

    /// En tres líneas: cómo se llama, cuándo corre y con qué condiciones vende.
    var body: some View {
        EbtRow(title: name, subtitle: fechas, meta: condiciones.isEmpty ? nil : condiciones.joined(separator: " · ")) {
            let status = JsonMaps.str(phase, "status")
            EbtChip(statusLabel(status), tone: statusTone(status))
        }
    }

    private var fechas: String {
        let desde = EbtFormat.eventDate(JsonMaps.optionalStr(phase, "startsAt"), en: timeZone.identifier).map(enFrase)
        let hasta = EbtFormat.eventDate(JsonMaps.optionalStr(phase, "endsAt"), en: timeZone.identifier).map(enFrase)
        switch (desde, hasta) {
        case let (desde?, hasta?): return "Del \(desde) al \(hasta)"
        case let (desde?, nil): return "Desde el \(desde)"
        case let (nil, hasta?): return "Hasta el \(hasta)"
        default: return "Sin fechas"
        }
    }

    private func enFrase(_ fecha: String) -> String { fecha.prefix(1).lowercased() + fecha.dropFirst() }

    private var condiciones: [String] {
        let canales = JsonMaps.stringList(phase, "channels").map(channelLabel).joined(separator: " y ")
        let partes: [String?] = [
            kindLabel == name ? nil : kindLabel,
            canales.isEmpty ? nil : canales,
            JsonMaps.int(phase, "maxPerOrder").map { "hasta \($0) por orden" },
            JsonMaps.int(phase, "allocationPercent").map { "\($0) % del inventario" },
            JsonMaps.num(phase, "discountPercent").map { "\(Int($0)) % de descuento" },
            JsonMaps.optionalStr(phase, "code") == nil ? nil : "con código",
            JsonMaps.optionalStr(phase, "notes")
        ]
        return partes.compactMap { $0 }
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

// MARK: - Avisar y cancelar

private struct Opcion: View {

    let texto: String
    let nota: String
    @Binding var encendida: Bool

    var body: some View {
        Toggle(isOn: $encendida) {
            VStack(alignment: .leading, spacing: 2) {
                Text(texto).font(.body).foregroundStyle(EbtColors.paper)
                Text(nota).font(.footnote).foregroundStyle(EbtColors.muted)
            }
        }
        .tint(EbtColors.success)
    }
}

/// Manda correos de verdad: el número de personas siempre va a la vista antes de confirmar.
private struct AvisoACompradores: View {

    let estado: ScheduleUiState
    @Binding var avisar: Bool

    var body: some View {
        if estado.sinContar {
            ConsoleNote("No pudimos contar a los compradores, así que no se les avisará. Para avisarles, cierra y vuelve a intentar.", tone: .warning)
        } else if let n = estado.compradores {
            if n == 0 {
                Text("Nadie ha comprado todavía: no hay a quién avisar.").font(.footnote).foregroundStyle(EbtColors.muted)
            } else {
                Opcion(texto: "Avisar por correo a \(enPersonas(n)) con boleto", nota: "Les llega el motivo tal como lo escribiste.", encendida: $avisar)
                    .disabled(estado.saving)
            }
        } else {
            Text("Contando a los compradores…").font(.footnote).foregroundStyle(EbtColors.muted)
        }
    }
}

private struct CancelarHoja: View {

    let estado: ScheduleUiState
    let onDismiss: () -> Void
    let onConfirm: (String, Bool) -> Void

    @State private var reason = ""
    @State private var avisar = true

    private var limpio: String { reason.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        EbtHoja(
            titulo: "Cancelar evento",
            accion: "Sí, cancelar evento",
            activa: !limpio.isEmpty && limpio.count <= 500 && (estado.compradores != nil || estado.sinContar),
            cargando: estado.saving,
            peligro: true,
            error: estado.saveError,
            onAccion: { onConfirm(limpio, avisar && (estado.compradores ?? 0) > 0) },
            onCerrar: onDismiss
        ) {
            Text("Se cierra la venta en línea y en taquilla. No se puede deshacer. Después podrás devolver las compras en línea desde Ventas.")
                .font(.subheadline)
                .foregroundStyle(EbtColors.paper)
            EbtTextField(
                "Motivo",
                text: $reason,
                error: reason.count > 500 ? "El motivo no puede pasar de 500 caracteres" : nil,
                hint: "Obligatorio. Ej. el artista canceló su gira."
            )
            AvisoACompradores(estado: estado, avisar: $avisar)
        }
    }
}

// MARK: - Reprogramar

private struct RescheduleSheet: View {

    let currentStartsAt: String
    let timeZone: TimeZone
    let estado: ScheduleUiState
    let onDismiss: () -> Void
    let onEditar: () -> Void
    let onConfirm: (String, String, Bool, Bool) -> Void

    private var working: Bool { estado.saving }
    private var error: String? { estado.saveError }

    @State private var avisar = true
    @State private var aunqueChoque = false

    @State private var date: Date
    @State private var reason = ""
    @State private var confirming = false

    init(
        currentStartsAt: String,
        timeZone: TimeZone,
        estado: ScheduleUiState,
        onDismiss: @escaping () -> Void,
        onEditar: @escaping () -> Void,
        onConfirm: @escaping (String, String, Bool, Bool) -> Void
    ) {
        self.currentStartsAt = currentStartsAt
        self.timeZone = timeZone
        self.estado = estado
        self.onDismiss = onDismiss
        self.onEditar = onEditar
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
            EbtHoja(
                titulo: "Confirmar reprogramación",
                accion: "Sí, reprogramar",
                activa: estado.compradores != nil || estado.sinContar,
                cargando: working,
                onAccion: {
                    onConfirm(iso, reason.trimmingCharacters(in: .whitespacesAndNewlines), avisar && (estado.compradores ?? 0) > 0, aunqueChoque && estado.choca)
                },
                onCerrar: {
                    guard !working else { return }
                    confirming = false
                    // Otra fecha puede no chocar: el permiso de encimar no se hereda.
                    aunqueChoque = false
                    onEditar()
                }
            ) {
                Text("El evento pasa de \(EbtFormat.eventDate(currentStartsAt, en: timeZone.identifier) ?? "sin fecha") a \(newDateLabel) (hora de \(EbtFormat.timeZoneLabel(timeZone.identifier))).")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                Text("Los boletos vendidos sirven para la nueva fecha. Antes de guardar revisamos que el recinto esté libre.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                AvisoACompradores(estado: estado, avisar: $avisar)
                if let error {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.danger)
                }
                if estado.choca {
                    Opcion(texto: "Cambiar de todos modos", nota: "El recinto tendrá dos compromisos a la misma hora.", encendida: $aunqueChoque)
                        .disabled(working)
                }
            }
        } else {
            EbtHoja(
                titulo: "Reprogramar evento",
                accion: "Continuar",
                activa: reasonOk && moved,
                cargando: working,
                onAccion: { confirming = true },
                onCerrar: onDismiss
            ) {
                Text("Fecha actual: \(EbtFormat.eventDate(currentStartsAt, en: timeZone.identifier) ?? "sin definir")")
                    .font(.footnote)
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
                        .font(.footnote)
                        .foregroundStyle(EbtColors.warning)
                }
                if let error {
                    Text(error)
                        .font(.footnote)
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
