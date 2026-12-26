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

/// El veredicto a la vista. No detiene la lectura: el siguiente código distinto
/// lo reemplaza.
struct ScanFlash: Equatable, Sendable {
    let id: Int
    let verdict: ScanVerdict
    let message: String
    var ticket: ScannedTicket?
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
    /// Ya se eligió en este evento, aunque sea «Todo el recinto».
    var zonaElegida = false
    var station = ""
    var direction = AccessDirection.entry
    var torch = false
    var sound = true
    var submitting = false
    /// Lecturas formadas detrás de la que se está validando.
    var enEspera = 0
    var flash: ScanFlash?
    var history: [ScanEntry] = []
    var counters = ScanCounters()

    var zoneName: String? { zones.first { $0.id == zoneId }?.name }
    var needsZone: Bool { zoneRequired && zoneId == nil }
    /// Hay varias puertas y nadie ha dicho cuál es esta.
    var pideZona: Bool { needsZone || (zones.count > 1 && !zonaElegida) }
    /// «Puerta norte», «Todo el recinto» o lo que falta por elegir.
    var puerta: String {
        zoneName ?? (needsZone ? "Elige la zona" : (station.isEmpty ? "Todo el recinto" : station))
    }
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

    /// Qué se manda y qué no. Toda lectura pasa por aquí, en el hilo principal.
    private var regla = LecturaContinua()
    private var flashSeq = 0

    private static let historyLimit = 200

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
        state.zonaElegida = settings.zonaElegida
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
            let lost = chosen == nil && state.zoneId != nil
            state.loading = false
            state.forbidden = false
            state.zones = snapshot.zones
            state.zoneRequired = snapshot.zoneRequired
            state.zoneId = chosen
            // La zona guardada ya no existe: hay que volver a preguntar.
            if chosen != nil { state.zonaElegida = true } else if lost { state.zonaElegida = false }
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

    /// `nil` es una elección: todo el recinto.
    func setZone(_ zoneId: String?) {
        state.zoneId = zoneId
        state.zonaElegida = true
        ScanPrefs.setZone(eventId: eventId, zoneId: zoneId)
        regla.olvidarVistas()
    }

    func setStation(_ station: String) {
        state.station = station
        ScanPrefs.setStation(eventId: eventId, station: station)
    }

    func setDirection(_ direction: String) {
        let value = AccessDirection.normalized(direction)
        guard value != state.direction else { return }
        state.direction = value
        ScanPrefs.setDirection(value)
        regla.olvidarVistas()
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

    /// Lectura de la cámara. Llega hasta 30 veces por segundo con el mismo
    /// código: aquí no se publica nada salvo que la lectura cuente.
    func onCode(_ raw: String) {
        guard state.canScan, let lectura = lectura(raw) else { return }
        atender(regla.leer(lectura))
    }

    /// Captura manual: el operador teclea el código impreso del boleto.
    func submitManual(_ code: String) {
        guard state.canScan, let lectura = lectura(code) else { return }
        atender(regla.teclear(lectura))
    }

    private func lectura(_ crudo: String) -> Lectura? {
        let codigo = crudo.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !codigo.isEmpty else { return nil }
        return Lectura(
            codigo: codigo,
            zona: state.zoneId,
            estacion: state.station,
            sentido: state.direction,
            leidoEn: Date()
        )
    }

    private func atender(_ decision: LecturaContinua.Decision) {
        switch decision {
        case .enviar(let lectura):
            enviar(lectura)
        case .espera:
            state.enEspera = regla.formadas.count
        case .repetida:
            state.counters.duplicates += 1
        case .ignorar:
            break
        }
    }

    /// Manda una lectura. Solo la llama la regla, que garantiza que no haya otra
    /// en camino; el veredicto anterior se quita aquí para que nunca parezca del
    /// boleto que apenas se está validando.
    private func enviar(_ lectura: Lectura) {
        // El QR de la app trae un JSON firmado: viaja CRUDO al servidor, que es
        // quien lo verifica. Lo que no empieza por llave es un código impreso.
        let esQr = lectura.codigo.hasPrefix("{")
        let etiqueta = esQr ? "Código QR" : lectura.codigo
        let clave = UUID().uuidString
        state.flash = nil
        state.submitting = true
        state.enEspera = regla.formadas.count

        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                let result = try await self.repository.scan(
                    eventId: self.eventId,
                    qrPayload: esQr ? lectura.codigo : nil,
                    ticketCode: esQr ? nil : lectura.codigo,
                    zoneId: lectura.zona,
                    station: lectura.estacion,
                    direction: lectura.sentido,
                    idempotencyKey: clave,
                    readAt: lectura.leidoEn
                )
                self.regla.terminar(result.outcome.verdict.paraLaRegla, ahora: Date())
                self.applyResult(result, fallbackLabel: etiqueta, entryId: clave, direction: lectura.sentido)
                if let scanId = result.outcome.scanId, let clientMs = result.clientMs, !result.replayed {
                    Task { await self.repository.reportLatency(scanId: scanId, clientMs: clientMs) }
                }
            } catch {
                self.regla.terminar(.fallo, ahora: Date())
                self.applyFailure(error, label: etiqueta, direction: lectura.sentido)
            }
            await self.seguir()
        }
    }

    /// Pasa a la que está formada. Como se leyó antes de este veredicto, primero
    /// se deja ver: un rechazo tapado a los 100 ms es una persona que se cuela.
    @MainActor
    private func seguir() async {
        guard !regla.formadas.isEmpty else { return }
        let pausa: UInt64 = state.flash?.verdict.pasa == true ? 400_000_000 : 1_200_000_000
        try? await Task.sleep(nanoseconds: pausa)
        guard let siguiente = regla.siguiente() else { return }
        enviar(siguiente)
    }

    private func applyResult(_ result: ScanResult, fallbackLabel: String, entryId: String, direction: String) {
        let outcome = result.outcome
        let code = outcome.ticket?.code?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        mostrar(outcome.verdict, outcome.message, ticket: outcome.ticket)
        state.counters.bump(outcome.verdict, replayed: result.replayed)
        anotar(
            ScanEntry(
                id: entryId,
                at: outcome.at,
                label: code.isEmpty ? fallbackLabel : code,
                verdict: outcome.verdict,
                message: outcome.message,
                direction: outcome.verdict == .exited ? AccessDirection.exit : direction
            )
        )
    }

    /// Solo llega aquí lo que el repositorio no supo absorber: 403 y sesión
    /// muerta. Todo rechazo de negocio ya viene clasificado en `ScanOutcome`.
    private func applyFailure(_ error: Error, label: String, direction: String) {
        if error.isForbidden {
            regla.vaciar()
            state.submitting = false
            state.enEspera = 0
            state.flash = nil
            state.forbidden = true
            return
        }
        let message = error.toUserMessage(fallback: "No se pudo validar el boleto.")
        mostrar(.error, message)
        state.counters.denied += 1
        anotar(ScanEntry(id: UUID().uuidString, at: Date(), label: label, verdict: .error, message: message, direction: direction))
    }

    private func mostrar(_ verdict: ScanVerdict, _ message: String, ticket: ScannedTicket? = nil) {
        flashSeq += 1
        state.submitting = false
        state.flash = ScanFlash(id: flashSeq, verdict: verdict, message: message, ticket: ticket)
    }

    private func anotar(_ entry: ScanEntry) {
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
        guard let flash = state.flash, flash.id == id else { return }
        try? await Task.sleep(nanoseconds: flash.verdict.aLaVista)
        guard !Task.isCancelled, state.flash?.id == id else { return }
        state.flash = nil
    }
}
