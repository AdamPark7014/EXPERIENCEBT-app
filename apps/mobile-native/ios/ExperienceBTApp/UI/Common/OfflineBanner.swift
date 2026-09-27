import Combine
import SwiftUI

/// Barra de estado de red y de cola. Se pinta arriba del todo, siempre.
///
/// En puerta y taquilla el operador tiene que saber sin preguntar si lo que
/// acaba de escanear salio al servidor o se quedo guardado. Cuando no hay nada
/// que decir, la barra desaparece.
struct OfflineBanner: View {

    @ObservedObject private var network = NetworkMonitor.shared
    @State private var pending = 0

    var body: some View {
        Group {
            if !network.isOnline {
                EbtSyncBar(
                    pending > 0
                        ? "Sin conexión · \(pending) operaciones guardadas"
                        : "Sin conexión · los cambios se guardan en el dispositivo",
                    tone: .warning
                )
            } else if pending > 0 {
                EbtSyncBar("\(pending) operaciones por enviar", tone: .info)
            }
        }
        .task { pending = OfflineQueue.shared.pendingCount }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }
}
