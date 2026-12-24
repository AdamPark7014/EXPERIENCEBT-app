import Combine
import Foundation

/// Un escaneo de la cola que ya se resolvió contra el servidor.
struct QueueReplayEvent: Identifiable, Equatable, Sendable {
    let opId: String
    let label: String
    let verdict: ScanVerdict
    let message: String
    let queuedAt: Date
    let at: Date

    var id: String { opId }

    init(
        opId: String,
        label: String,
        verdict: ScanVerdict,
        message: String,
        queuedAt: Date,
        at: Date = Date()
    ) {
        self.opId = opId
        self.label = label
        self.verdict = verdict
        self.message = message
        self.queuedAt = queuedAt
        self.at = at
    }
}

/// Un escaneo que el servidor rechazó al sincronizar y ya no se reintenta.
struct DiscardedScan: Identifiable, Equatable, Sendable {
    let opId: String
    let label: String
    let reason: String
    let queuedAt: Date
    let at: Date

    var id: String { opId }

    init(opId: String, label: String, reason: String, queuedAt: Date, at: Date = Date()) {
        self.opId = opId
        self.label = label
        self.reason = reason
        self.queuedAt = queuedAt
        self.at = at
    }
}

/// Reproduce la cola de escaneos cuando vuelve la red. Espejo de
/// `ScanQueueSync.kt`.
///
/// Tres reglas que no se negocian:
///   1. Se reenvía con la MISMA `Idempotency-Key`. El servidor deduplica y
///      responde `replayed=true`; eso es éxito, no un segundo ingreso.
///   2. En orden de captura. La puerta es una secuencia: entrada, salida,
///      reingreso. Reenviarlas desordenadas produce presencia falsa.
///   3. Un solo reproductor a la vez. Dos pasadas simultáneas con la misma clave
///      son la forma más fácil de duplicar un ingreso. Aquí lo garantiza el
///      aislamiento en el hilo principal más la bandera `isReplaying`.
///
/// Un rechazo de negocio (400/403/404/409/422) NO se reintenta: el boleto no
/// entró y reintentarlo mil veces no lo va a cambiar. Se descarta con registro
/// para que el operador lo vea en Actividad.
///
/// La clase no lleva `@MainActor` —las vistas la observan con `@ObservedObject`
/// y eso obliga a que `shared` sea accesible sin aislamiento, igual que
/// `NetworkMonitor` y `SyncStatusBus`—; lo llevan sus métodos, que es donde de
/// verdad importa: todo lo que muta estado publicado corre en el hilo principal.
final class ScanQueueSync: ObservableObject {

    static let shared = ScanQueueSync()

    private static let maxAttempts = 6
    private static let discardCodes: Set<Int> = [400, 403, 404, 409, 422]
    private static let discardLimit = 50
    /// La API admite 60 lecturas por minuto: seis esperas cubren la ventana.
    private static let rateLimitWaitNanos: UInt64 = 15_000_000_000

    @Published private(set) var isReplaying = false
    @Published private(set) var discarded: [DiscardedScan] = []

    private var listeners: [UUID: (QueueReplayEvent) -> Void] = [:]
    private var cancellables: Set<AnyCancellable> = []
    private var installed = false
    private var lastSyncAt: Double?
    private var lastError: String?

    private init() {}

    /// Idempotente: se llama al entrar a la puerta y sobra llamarlo de nuevo.
    func install() {
        guard !installed else { return }
        installed = true
        publish()

        NetworkMonitor.shared.$isOnline
            .removeDuplicates()
            .sink { online in
                Task { @MainActor in
                    ScanQueueSync.shared.publish()
                    if online { await ScanQueueSync.shared.replay() }
                }
            }
            .store(in: &cancellables)

        NotificationCenter.default.publisher(for: OfflineQueue.changed)
            .sink { _ in
                Task { @MainActor in ScanQueueSync.shared.publish() }
            }
            .store(in: &cancellables)
    }

    /// Reintento manual desde la barra de estado.
    func requestSync() {
        Task { @MainActor in await self.replay() }
    }

    // MARK: Escuchas

    /// Registra un interesado en los resultados del reenvío. Devuelve el testigo
    /// con el que darse de baja: sin eso, cada vez que se monta la puerta se
    /// acumularía otra escucha viva sobre el mismo singleton.
    func addListener(_ handler: @escaping (QueueReplayEvent) -> Void) -> UUID {
        let token = UUID()
        listeners[token] = handler
        return token
    }

    func removeListener(_ token: UUID) {
        listeners.removeValue(forKey: token)
    }

    @MainActor
    private func emit(_ event: QueueReplayEvent) {
        for handler in listeners.values { handler(event) }
    }

    // MARK: Reenvío

    /// - Returns: cuántas operaciones se enviaron en esta pasada.
    @MainActor
    @discardableResult
    func replay() async -> Int {
        guard !isReplaying else { return 0 }
        guard NetworkMonitor.shared.isOnline else {
            publish()
            return 0
        }
        let pending = OfflineQueue.shared.load()
            .filter { $0.kind == queueKindScan }
            .sorted { $0.createdAt < $1.createdAt }
        guard !pending.isEmpty else {
            publish()
            return 0
        }
        isReplaying = true
        lastError = nil
        publish()
        let sent = await drain(pending)
        isReplaying = false
        publish()
        return sent
    }

    @MainActor
    private func drain(_ pending: [QueuedOp]) async -> Int {
        var sent = 0
        var stop = false

        for op in pending {
            if stop { break }
            guard let request = replayRequest(op) else {
                discard(op, label: "Código QR", reason: "La operación guardada no se pudo leer")
                continue
            }
            var attempts = op.attempts
            var settled = false

            while !settled && !stop {
                do {
                    let response = try await AccessApi.scan(request, idempotencyKey: op.idempotencyKey)
                    OfflineQueue.shared.remove(ids: [op.id])
                    lastSyncAt = Date().timeIntervalSince1970 * 1000
                    sent += 1
                    settled = true
                    let exit = (response.direction ?? request.direction) == AccessDirection.exit
                    let message: String
                    if response.replayed == true {
                        message = "Ya estaba registrado en el servidor."
                    } else if exit {
                        message = "Salida registrada al sincronizar."
                    } else {
                        message = "Entrada registrada al sincronizar."
                    }
                    emit(
                        QueueReplayEvent(
                            opId: op.id,
                            label: label(of: request),
                            verdict: exit ? .exited : .admitted,
                            message: message,
                            queuedAt: Date(timeIntervalSince1970: op.createdAt / 1000)
                        )
                    )
                } catch {
                    if error.isOffline {
                        // Se cayó la red otra vez: el resto de la cola espera
                        // intacta y en orden.
                        keep(op, attempts: attempts + 1, error: "Sin conexión: pendiente de reenviar.")
                        stop = true
                        continue
                    }
                    let code = (error as? ApiError)?.httpCode ?? -1
                    if Self.discardCodes.contains(code) {
                        let outcome = classifyScanError(error)
                        discard(op, label: label(of: request), reason: outcome.message)
                        emit(
                            QueueReplayEvent(
                                opId: op.id,
                                label: label(of: request),
                                verdict: outcome.verdict,
                                message: outcome.message,
                                queuedAt: Date(timeIntervalSince1970: op.createdAt / 1000)
                            )
                        )
                        settled = true
                    } else if code == 401 {
                        keep(op, attempts: attempts, error: "Tu sesión expiró: la cola espera a que vuelvas a entrar.")
                        stop = true
                    } else {
                        attempts += 1
                        if attempts >= Self.maxAttempts {
                            keep(
                                op,
                                attempts: attempts,
                                error: error.toUserMessage(fallback: "El servidor no aceptó el reenvío.")
                            )
                            settled = true
                        } else {
                            try? await Task.sleep(nanoseconds: code == 429 ? Self.rateLimitWaitNanos : backoffNanos(attempts))
                        }
                    }
                }
            }
        }
        return sent
    }

    @MainActor
    private func keep(_ op: QueuedOp, attempts: Int, error: String) {
        lastError = error
        OfflineQueue.shared.upsert(
            QueuedOp(
                id: op.id,
                kind: op.kind,
                eventId: op.eventId,
                payloadJson: op.payloadJson,
                idempotencyKey: op.idempotencyKey,
                createdAt: op.createdAt,
                attempts: attempts,
                lastAttemptAt: Date().timeIntervalSince1970 * 1000,
                lastError: error
            )
        )
    }

    @MainActor
    private func discard(_ op: QueuedOp, label: String, reason: String) {
        OfflineQueue.shared.remove(ids: [op.id])
        lastError = reason
        let row = DiscardedScan(
            opId: op.id,
            label: label,
            reason: reason,
            queuedAt: Date(timeIntervalSince1970: op.createdAt / 1000)
        )
        discarded = Array(([row] + discarded).prefix(Self.discardLimit))
    }

    /// 0.5 s, 1 s, 2 s… con techo de 30 s.
    private func backoffNanos(_ attempts: Int) -> UInt64 {
        let shift = min(max(attempts, 1), 6)
        let millis = min(500 << (shift - 1), 30_000)
        return UInt64(millis) * 1_000_000
    }

    private func label(of request: ScanRequest?) -> String {
        let code = request?.ticketCode?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return code.isEmpty ? "Código QR" : code
    }

    private func publish() {
        let pending = OfflineQueue.shared.pendingCount
        let online = NetworkMonitor.shared.isOnline
        let state: SyncState
        if !online {
            state = .offline
        } else if isReplaying {
            state = .syncing
        } else if pending == 0 && lastSyncAt != nil {
            state = .synced
        } else {
            state = .online
        }
        let syncedAt = lastSyncAt
        let failure = lastError
        SyncStatusBus.shared.update { current in
            var next = current
            next.state = state
            next.pending = pending
            next.lastSyncAt = syncedAt
            next.lastError = failure
            return next
        }
    }
}
