import Foundation

/// Una línea del historial de la sesión.
struct ScanEntry: Identifiable, Equatable, Sendable {
    let id: String
    let at: Date
    let label: String
    var verdict: ScanVerdict
    var message: String
    let direction: String
}

struct ScanCounters: Equatable, Sendable {
    var admitted = 0
    var denied = 0
    var duplicates = 0
    var queued = 0

    mutating func bump(_ verdict: ScanVerdict, replayed: Bool) {
        switch verdict {
        case .admitted, .exited:
            admitted += 1
            if replayed { duplicates += 1 }
        case .offlineQueued:
            queued += 1
        default:
            denied += 1
        }
    }
}

/// Lo que se pinta a pantalla completa ~1.2 s después de cada intento.
struct ScanFlash: Equatable, Sendable {
    let id: Int
    let verdict: ScanVerdict
    let message: String
    let direction: String
    var ticket: ScannedTicket?
    var clientMs: Int?
    var serverMs: Int?
}

struct AccessUiState: Equatable, Sendable {
    var loading = true
    var error: String?
    /// No se pudieron leer las zonas por falta de red. Se puede escanear igual:
    /// la cola aguanta.
    var zonesOffline = false
    var forbidden = false
    var zones: [ZoneOption] = []
    var zoneRequired = false
    var zoneId: String?
    var station = ""
    var direction = AccessDirection.entry
    var torch = false
    var sound = true
    var submitting = false
    var flash: ScanFlash?
    var history: [ScanEntry] = []
    var counters = ScanCounters()

    var zoneName: String? { zones.first { $0.id == zoneId }?.name }
    var needsZone: Bool { zoneRequired && zoneId == nil }
    var canScan: Bool { !forbidden && !needsZone }
    var isExit: Bool { direction == AccessDirection.exit }
}

/// Estado de la puerta: ajustes, zonas, escaneo y el historial de la sesión.
///
/// Vive en la raíz del módulo, no en cada pestaña: cambiar de Escanear a
/// Actividad no puede perder los contadores del turno. Espejo de
/// `AccessViewModel.kt`.
///
/// Solo lo asíncrono lleva `@MainActor` —igual que en `AuthRepository`—: así las
/// pantallas pueden llamar a los ajustes sin ceremonia y, aun así, ninguna
/// escritura de estado publicado cae fuera del hilo principal.
final class AccessViewModel: ObservableObject {

    @Published private(set) var state = AccessUiState()

    private let repository = AccessRepository()
    private var eventId = ""
    private var bound = false
    private var replayToken: UUID?

    /// Filtro anti-relectura: la cámara lee el mismo QR diez veces por segundo.
    private var lastCode: String?
    private var lastCodeAt = Date.distantPast
    private var duplicateCounted = false
    private var flashSeq = 0

    private static let dedupeWindow: TimeInterval = 2
    private static let historyLimit = 200
    private static let flashSeconds: UInt64 = 1_200_000_000

    // MARK: Ciclo de vida

    @MainActor
    func bind(eventId: String, defaultStation: String) async {
        if bound && self.eventId == eventId { return }
        bound = true
        self.eventId = eventId
        ScanQueueSync.shared.install()
        if replayToken == nil {
            replayToken = ScanQueueSync.shared.addListener { [weak self] event in
                self?.mergeReplay(event)
            }
        }
        let settings = ScanPrefs.load(eventId: eventId, defaultStation: defaultStation)
        state.zoneId = settings.zoneId
        state.station = settings.station
        state.direction = settings.direction
        state.torch = settings.torch
        state.sound = settings.sound
        await loadZones()
    }

    /// Se llama al desmontar la puerta. El singleton de la cola sobrevive a esta
    /// pantalla: dejar la escucha colgada acumularía una copia del historial por
    /// cada vez que se abre.
    func unbind() {
        if let token = replayToken {
            ScanQueueSync.shared.removeListener(token)
            replayToken = nil
        }
    }

    @MainActor
    func reload() async {
        await loadZones()
    }

    @MainActor
    private func loadZones() async {
        guard !eventId.isEmpty else {
            state.loading = false
            return
        }
        state.loading = true
        state.error = nil
        state.zonesOffline = false
        do {
            let snapshot = try await repository.zones(eventId: eventId)
            let kept = state.zoneId.flatMap { id in
                snapshot.zones.contains { $0.id == id } ? id : nil
            }
            // Con una sola zona no hay nada que elegir: se toma y se recuerda.
            let single = snapshot.zones.count == 1 ? snapshot.zones[0].id : nil
            let chosen = kept ?? single
            let changed = chosen != nil && chosen != state.zoneId
            state.loading = false
            state.forbidden = false
            state.zones = snapshot.zones
            state.zoneRequired = snapshot.zoneRequired
            state.zoneId = chosen
            if changed { ScanPrefs.setZone(eventId: eventId, zoneId: chosen) }
        } catch {
            state.loading = false
            if error.isForbidden {
                state.forbidden = true
            } else if error.isOffline {
                state.zonesOffline = true
            } else {
                state.error = error.toUserMessage(fallback: "No se pudieron cargar las zonas.")
            }
        }
    }

    // MARK: Ajustes

    func setZone(_ zoneId: String?) {
        state.zoneId = zoneId
        ScanPrefs.setZone(eventId: eventId, zoneId: zoneId)
    }

    func setStation(_ station: String) {
        state.station = station
        ScanPrefs.setStation(eventId: eventId, station: station)
    }

    func setDirection(_ direction: String) {
        let value = AccessDirection.normalized(direction)
        state.direction = value
        ScanPrefs.setDirection(value)
    }

    func toggleTorch() {
        state.torch.toggle()
        ScanPrefs.setTorch(state.torch)
    }

    func setSound(_ enabled: Bool) {
        state.sound = enabled
        ScanPrefs.setSound(enabled)
    }

    // MARK: Escaneo

    private enum Gate {
        case accept, ignore, duplicate
    }

    /// Lectura de la cámara.
    func onCode(_ raw: String) {
        let code = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !code.isEmpty else { return }
        switch decide(code) {
        case .accept:
            submit(code)
        case .duplicate:
            state.counters.duplicates += 1
        case .ignore:
            break
        }
    }

    /// Captura manual: el operador teclea el código impreso del boleto.
    func submitManual(_ code: String) {
        let clean = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        lastCode = clean
        lastCodeAt = Date()
        duplicateCounted = false
        submit(clean)
    }

    private func decide(_ code: String) -> Gate {
        if state.submitting || state.flash != nil || !state.canScan { return .ignore }
        let now = Date()
        if code == lastCode, now.timeIntervalSince(lastCodeAt) < Self.dedupeWindow {
            // Ventana deslizante: mientras el mismo código siga delante de la
            // cámara no se reenvía, y solo cuenta un duplicado por ráfaga.
            lastCodeAt = now
            if duplicateCounted { return .ignore }
            duplicateCounted = true
            return .duplicate
        }
        lastCode = code
        lastCodeAt = now
        duplicateCounted = false
        return .accept
    }

    private func submit(_ code: String) {
        let readAt = Date()
        let zoneId = state.zoneId
        let station = state.station
        let direction = state.direction
        // El QR de la app trae un JSON firmado: viaja CRUDO al servidor, que es
        // quien lo verifica. Lo que no empieza por llave es un código impreso.
        let isQrJson = code.hasPrefix("{")
        let key = UUID().uuidString
        state.submitting = true

        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let result = try await self.repository.scan(
                    eventId: self.eventId,
                    qrPayload: isQrJson ? code : nil,
                    ticketCode: isQrJson ? nil : code,
                    zoneId: zoneId,
                    station: station,
                    direction: direction,
                    idempotencyKey: key,
                    readAt: readAt
                )
                self.applyResult(
                    result,
                    fallbackLabel: isQrJson ? "Código QR" : code,
                    entryId: key,
                    direction: direction
                )
                if let scanId = result.outcome.scanId, let clientMs = result.clientMs, !result.replayed {
                    Task { await self.repository.reportLatency(scanId: scanId, clientMs: clientMs) }
                }
            } catch {
                self.applyFailure(error, label: isQrJson ? "Código QR" : code)
            }
        }
    }

    private func applyResult(_ result: ScanResult, fallbackLabel: String, entryId: String, direction: String) {
        let outcome = result.outcome
        let code = outcome.ticket?.code?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let label = code.isEmpty ? fallbackLabel : code
        let entry = ScanEntry(
            id: entryId,
            at: outcome.at,
            label: label,
            verdict: outcome.verdict,
            message: outcome.message,
            direction: outcome.verdict == .exited ? AccessDirection.exit : direction
        )
        flashSeq += 1
        state.submitting = false
        state.flash = ScanFlash(
            id: flashSeq,
            verdict: outcome.verdict,
            message: outcome.message,
            direction: entry.direction,
            ticket: outcome.ticket,
            clientMs: result.clientMs,
            serverMs: outcome.serverMs
        )
        state.counters.bump(outcome.verdict, replayed: result.replayed)
        state.history = Array(([entry] + state.history).prefix(Self.historyLimit))
    }

    /// Solo llega aquí lo que el repositorio no supo absorber: 403 y sesión
    /// muerta. Todo rechazo de negocio ya viene clasificado en `ScanOutcome`.
    private func applyFailure(_ error: Error, label: String) {
        if error.isForbidden {
            state.submitting = false
            state.flash = nil
            state.forbidden = true
            return
        }
        let message = error.toUserMessage(fallback: "No se pudo validar el boleto.")
        flashSeq += 1
        state.submitting = false
        state.flash = ScanFlash(
            id: flashSeq,
            verdict: .error,
            message: message,
            direction: state.direction
        )
        state.counters.denied += 1
        let entry = ScanEntry(
            id: UUID().uuidString,
            at: Date(),
            label: label,
            verdict: .error,
            message: message,
            direction: state.direction
        )
        state.history = Array(([entry] + state.history).prefix(Self.historyLimit))
    }

    /// Un escaneo que estaba en cola ya se resolvió: la fila cambia de veredicto.
    private func mergeReplay(_ event: QueueReplayEvent) {
        if let index = state.history.firstIndex(where: { $0.id == event.opId }) {
            // Misma fila, mismo minuto de captura: solo cambia el veredicto.
            state.history[index].verdict = event.verdict
            state.history[index].message = event.message
            state.counters.queued = max(state.counters.queued - 1, 0)
            state.counters.bump(event.verdict, replayed: false)
        } else {
            let resolved = ScanEntry(
                id: event.opId,
                at: event.queuedAt,
                label: event.label,
                verdict: event.verdict,
                message: event.message,
                direction: event.verdict == .exited ? AccessDirection.exit : AccessDirection.entry
            )
            state.history = Array(([resolved] + state.history).prefix(Self.historyLimit))
            state.counters.bump(event.verdict, replayed: false)
        }
    }

    func dismissFlash() {
        state.flash = nil
    }

    /// Retira el veredicto solo cuando lleva su tiempo en pantalla y sigue
    /// siendo el mismo. Vive aquí, y no en la vista, para que la espera se
    /// resuelva en el hilo principal sin que la pantalla tenga que orquestarlo.
    @MainActor
    func autoDismissFlash(id: Int) async {
        try? await Task.sleep(nanoseconds: Self.flashSeconds)
        guard !Task.isCancelled, state.flash?.id == id else { return }
        state.flash = nil
    }
}
