import Foundation

/// Estado que la interfaz muestra siempre en puerta y taquilla.
/// Espejo de `SyncStatus.kt`.
enum SyncState: Sendable {
    case online, offline, syncing, synced
}

struct SyncStatus: Equatable, Sendable {
    var state: SyncState = .online
    var pending: Int = 0
    var lastSyncAt: Double?
    var lastError: String?
}

final class SyncStatusBus: ObservableObject {

    static let shared = SyncStatusBus()

    @Published private(set) var status = SyncStatus()

    private init() {}

    func update(_ transform: (SyncStatus) -> SyncStatus) {
        status = transform(status)
    }

    func markSynced() {
        status.state = status.pending > 0 ? .syncing : .synced
        status.lastSyncAt = Date().timeIntervalSince1970 * 1000
        status.lastError = nil
    }

    func markError(_ message: String) {
        status.lastError = message
    }

    /// Texto que pinta la barra fina de estado, ya resuelto aqui para que las
    /// tres pantallas que la usan digan lo mismo.
    var label: String {
        switch status.state {
        case .offline:
            return status.pending > 0
                ? "Sin conexión · \(status.pending) por enviar"
                : "Sin conexión"
        case .syncing:
            return "Sincronizando \(status.pending)…"
        case .synced:
            return "Todo sincronizado"
        case .online:
            return status.pending > 0 ? "\(status.pending) por enviar" : "En línea"
        }
    }
}
