import Foundation

/// Renueva el access token, y lo hace de UNA en UNA.
///
/// Esto es un `actor` y no una funcion suelta por un motivo concreto: la API
/// detecta el reuso del refresh token y, cuando lo ve, revoca TODAS las sesiones
/// del usuario. Si diez peticiones caducan a la vez —lo normal en una consola
/// que carga seis paneles de golpe— y cada una dispara su renovacion, el cajero
/// se queda fuera en mitad de una fila.
///
/// El actor garantiza dos cosas:
///   1. Solo hay una renovacion viva; las demas esperan a la misma tarea.
///   2. Quien llega con un token que ya quedo viejo recibe el nuevo sin gastar
///      otra renovacion.
actor TokenRefresher {

    static let shared = TokenRefresher()

    private var inFlight: Task<String?, Never>?

    private init() {}

    /// - Parameter staleToken: el access token con el que fallo la peticion.
    /// - Returns: un token nuevo utilizable, o nil si la sesion esta muerta.
    func refresh(staleToken: String) async -> String? {
        // Otro hilo ya renovo mientras esperabamos el turno del actor.
        if let current = SessionStore.shared.accessToken, current != staleToken {
            return current
        }
        if let running = inFlight {
            return await running.value
        }
        let task = Task.detached(priority: .userInitiated) {
            await TokenRefresher.performRefresh()
        }
        inFlight = task
        let result = await task.value
        inFlight = nil
        return result
    }

    /// Renueva por adelantado si al token le quedan menos de `margin`
    /// milisegundos. Se llama al volver a primer plano.
    func refreshIfExpiringSoon(margin: Double = 3 * 60 * 1000) async {
        guard let session = SessionStore.shared.session, session.expiresWithin(margin) else { return }
        _ = await refresh(staleToken: session.accessToken)
    }

    private static func performRefresh() async -> String? {
        if let renovar = EquipoPuente.renovar {
            guard let acceso = await renovar() else { return nil }
            SessionStore.shared.renovarPrestado(acceso)
            return acceso.token
        }
        guard let session = SessionStore.shared.session,
              let refreshToken = session.refreshToken,
              !refreshToken.isEmpty else {
            return nil
        }
        guard let auth = try? await ApiClient.shared.refreshSession(refreshToken: refreshToken) else {
            return nil
        }
        SessionStore.shared.persist(auth)
        return auth.accessToken
    }
}
