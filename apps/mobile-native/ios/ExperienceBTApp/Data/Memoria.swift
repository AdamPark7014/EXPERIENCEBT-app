import Foundation

/// Lo último que se vio, solo en memoria: volver a una pantalla la pinta al instante y la red la actualiza después.
/// Espejo de `Memoria.kt`. Se borra al salir de la sesión, para que la siguiente persona no vea lo de la anterior.
final class Memoria: @unchecked Sendable {

    static let shared = Memoria()

    private var vistos: [String: Any] = [:]
    private let candado = NSLock()

    func guardar(_ valor: Any, en clave: String) {
        candado.lock()
        defer { candado.unlock() }
        vistos[clave] = valor
    }

    func leer<T>(_ clave: String, como tipo: T.Type = T.self) -> T? {
        candado.lock()
        defer { candado.unlock() }
        return vistos[clave] as? T
    }

    func olvidar() {
        candado.lock()
        defer { candado.unlock() }
        vistos.removeAll()
    }
}
