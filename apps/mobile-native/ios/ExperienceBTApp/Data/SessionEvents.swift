import Foundation

/// Senal global: la sesion ya no vale y no se pudo renovar. La raiz manda al
/// login. Espejo de `SessionEvents.kt`.
enum SessionEvents {

    static let expired = Notification.Name("mx.experiencebt.session.expired")

    /// Se puede llamar desde cualquier hilo; el aviso siempre llega en el
    /// principal, que es donde vive la interfaz que lo escucha.
    static func notifyExpired() {
        if Thread.isMainThread {
            NotificationCenter.default.post(name: expired, object: nil)
        } else {
            DispatchQueue.main.async {
                NotificationCenter.default.post(name: expired, object: nil)
            }
        }
    }
}
