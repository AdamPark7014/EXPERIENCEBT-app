import Foundation

/// Operacion pendiente de enviar. Espejo de `QueuedOp` de Android.
///
/// Solo mutaciones criticas de puerta y taquilla: cada una lleva su
/// `idempotencyKey`, que es lo que hace seguro reintentar. El servidor deduplica
/// por esa clave en vez de admitir dos veces al mismo boleto.
struct QueuedOp: Codable, Identifiable, Equatable, Sendable {
    let id: String
    /// `scan` | `checkout` | `latency`
    let kind: String
    let eventId: String
    let payloadJson: String
    let idempotencyKey: String
    let createdAt: Double
    var attempts: Int
    var lastAttemptAt: Double?
    var lastError: String?
    /// El servidor contestó que no: espera a que alguien la resuelva, no se reintenta sola.
    var rejected: Bool
    /// Qué era y de cuánto, para reconocerla en la lista.
    let label: String?
    let total: Double?

    init(
        id: String = UUID().uuidString,
        kind: String,
        eventId: String,
        payloadJson: String,
        idempotencyKey: String = UUID().uuidString,
        createdAt: Double = Date().timeIntervalSince1970 * 1000,
        attempts: Int = 0,
        lastAttemptAt: Double? = nil,
        lastError: String? = nil,
        rejected: Bool = false,
        label: String? = nil,
        total: Double? = nil
    ) {
        self.id = id
        self.kind = kind
        self.eventId = eventId
        self.payloadJson = payloadJson
        self.idempotencyKey = idempotencyKey
        self.createdAt = createdAt
        self.attempts = attempts
        self.lastAttemptAt = lastAttemptAt
        self.lastError = lastError
        self.rejected = rejected
        self.label = label
        self.total = total
    }

    enum CodingKeys: String, CodingKey {
        case id, kind, eventId, payloadJson, idempotencyKey
        case createdAt, attempts, lastAttemptAt, lastError
        case rejected, label, total
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = container.value(.id, or: UUID().uuidString)
        kind = container.value(.kind, or: "scan")
        eventId = container.value(.eventId, or: "")
        payloadJson = container.value(.payloadJson, or: "{}")
        idempotencyKey = container.value(.idempotencyKey, or: UUID().uuidString)
        createdAt = container.value(.createdAt, or: Date().timeIntervalSince1970 * 1000)
        attempts = container.value(.attempts, or: 0)
        lastAttemptAt = container.value(Double.self, .lastAttemptAt)
        lastError = container.trimmed(.lastError)
        rejected = container.value(.rejected, or: false)
        label = container.trimmed(.label)
        total = container.value(Double.self, .total)
    }
}

/// Cola en un JSON dentro de Application Support. Espejo de `OfflineQueue.kt`.
///
/// Sin base de datos a proposito: son decenas de filas, no miles, y un archivo
/// se inspecciona y se depura sin herramientas. El aviso de cambio va por
/// `NotificationCenter` para que la barra de estado se entere sin acoplarse.
final class OfflineQueue: @unchecked Sendable {

    static let shared = OfflineQueue()

    static let changed = Notification.Name("mx.experiencebt.offline.queue.changed")

    private let lock = NSLock()
    private let file: URL

    private init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        let directory = base.appendingPathComponent("experiencebt", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        file = directory.appendingPathComponent("offline-queue.json")
    }

    func load() -> [QueuedOp] {
        lock.lock()
        defer { lock.unlock() }
        return readUnlocked()
    }

    var pendingCount: Int { load().count }

    func enqueue(_ op: QueuedOp) {
        mutate { $0 + [op] }
    }

    func upsert(_ op: QueuedOp) {
        mutate { current in
            var updated = current.filter { $0.id != op.id }
            updated.append(op)
            return updated
        }
    }

    func remove(ids: Set<String>) {
        mutate { $0.filter { !ids.contains($0.id) } }
    }

    func clear() {
        mutate { _ in [] }
    }

    // MARK: Interno

    private func mutate(_ transform: ([QueuedOp]) -> [QueuedOp]) {
        lock.lock()
        let updated = transform(readUnlocked())
        writeUnlocked(updated)
        lock.unlock()
        notify(count: updated.count)
    }

    private func readUnlocked() -> [QueuedOp] {
        guard let data = try? Data(contentsOf: file) else { return [] }
        return (try? JSONDecoder().decode([QueuedOp].self, from: data)) ?? []
    }

    private func writeUnlocked(_ items: [QueuedOp]) {
        if items.isEmpty {
            try? FileManager.default.removeItem(at: file)
            return
        }
        guard let data = try? JSONEncoder().encode(items) else { return }
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    private func notify(count: Int) {
        Task { @MainActor in
            NotificationCenter.default.post(name: OfflineQueue.changed, object: nil)
            SyncStatusBus.shared.update { status in
                var next = status
                next.pending = count
                return next
            }
        }
    }
}
