import Foundation
import Network

/// Estado de la red. Espejo de `NetworkMonitor.kt`.
///
/// En puerta y en taquilla no se puede fingir que hay red: el operador tiene que
/// ver en todo momento si lo que escanea sale al servidor o se queda en la cola.
final class NetworkMonitor: ObservableObject {

    static let shared = NetworkMonitor()

    @Published private(set) var isOnline = true

    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "mx.experiencebt.network")
    private var started = false

    private init() {}

    func start() {
        guard !started else { return }
        started = true
        monitor.pathUpdateHandler = { path in
            let online = path.status == .satisfied
            Task { @MainActor in
                NetworkMonitor.shared.apply(online: online)
            }
        }
        monitor.start(queue: queue)
    }

    private func apply(online: Bool) {
        guard isOnline != online else { return }
        isOnline = online
        SyncStatusBus.shared.update { status in
            var next = status
            next.state = online ? (status.pending > 0 ? .syncing : .online) : .offline
            return next
        }
    }
}
