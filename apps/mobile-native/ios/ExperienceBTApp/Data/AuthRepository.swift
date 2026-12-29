import Foundation

/// Login, bootstrap y cierre de sesion. Unico dueno de `SessionStore` de cara a
/// la interfaz. Espejo de `AuthRepository.kt`.
///
/// La clase no lleva `@MainActor` entera para que `shared` se pueda referenciar
/// desde el inicializador de una vista; los metodos que tocan estado publicado
/// si lo llevan, que es donde importa.
final class AuthRepository: ObservableObject {

    static let shared = AuthRepository()

    /// Ultimo bootstrap conocido (de disco o de red). Las pantallas lo observan.
    @Published private(set) var bootstrap: BootstrapResponse?
    @Published private(set) var isSignedIn: Bool

    private init() {
        bootstrap = SessionStore.shared.loadBootstrap()
        isSignedIn = SessionStore.shared.isSignedIn
    }

    // MARK: Entrada

    @MainActor
    @discardableResult
    func login(email: String, password: String, code: String? = nil) async throws -> BootstrapResponse {
        let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let auth = try await AuthApi.login(email: normalized, password: password, code: code)
        SessionStore.shared.persist(auth)
        SessionStore.shared.rememberEmail(normalized)
        isSignedIn = true
        return try await loadBootstrap()
    }

    /// Pide el bootstrap fresco y lo guarda. Lanza si falla; la pantalla decide
    /// si eso es un error a la vista o solo un refresco que no cuajo.
    @MainActor
    @discardableResult
    func loadBootstrap() async throws -> BootstrapResponse {
        var fresh = try await AuthApi.bootstrap()
        // Lo que ya se sabía de cada evento sigue a la vista mientras llega la cartelera.
        let previos = Dictionary((bootstrap?.events ?? []).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        // Sin `sale` o sin marca, la lista viene de una API anterior.
        let faltaCartelera = fresh.events.contains { $0.sale == nil || $0.organization.brand == nil }
        for i in fresh.events.indices {
            if let previo = previos[fresh.events[i].id] { fresh.events[i].completar(con: previo) }
        }
        guardar(fresh)
        if faltaCartelera { Task { await completarEventos() } }
        return fresh
    }

    /// Foto y venta de los eventos que la lista del equipo trajo sin ellas. Si falla no se nota: queda lo de antes.
    @MainActor
    private func completarEventos() async {
        guard let cartelera = try? await AuthApi.cartelera(), var actual = bootstrap else { return }
        let publicos = Dictionary(cartelera.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        for i in actual.events.indices {
            if let publico = publicos[actual.events[i].id] { actual.events[i].actualizar(con: publico) }
        }
        if actual != bootstrap { guardar(actual) }
    }

    @MainActor
    private func guardar(_ nuevo: BootstrapResponse) {
        SessionStore.shared.saveBootstrap(nuevo)
        bootstrap = nuevo
    }

    /// Refresco silencioso al volver a primer plano: nunca lanza.
    @MainActor
    func refreshBootstrapQuietly() async {
        _ = try? await loadBootstrap()
    }

    /// Renueva por adelantado si al token le quedan menos de tres minutos.
    func maybeRefresh() async {
        await TokenRefresher.shared.refreshIfExpiringSoon()
    }

    /// Sesión que presta la app de boletos: sin refresh, porque lo renueva ella.
    @MainActor
    func prestar(_ acceso: EquipoAcceso, correo: String, rol: String) {
        SessionStore.shared.save(
            EbtSession(
                accessToken: acceso.token,
                refreshToken: nil,
                expiresAtEpochMs: acceso.vence.timeIntervalSince1970 * 1000,
                userId: bootstrap?.user.id ?? "",
                email: correo,
                role: rol,
                organizationId: bootstrap?.organization?.id
            )
        )
        isSignedIn = true
    }

    // MARK: Salida

    @MainActor
    func logout() async {
        if SessionStore.shared.isSignedIn {
            // Si el servidor no contesta igual salimos: lo que no puede pasar es
            // que la tablet se quede con la sesion de quien acaba de irse.
            try? await AuthApi.logout()
        }
        dropSession()
    }

    /// Limpieza local cuando la API ya dijo que la sesion no vale.
    func dropSession() {
        SessionStore.shared.clear()
        Memoria.shared.olvidar()
        bootstrap = nil
        isSignedIn = false
    }

    // MARK: Consultas

    func recentEmails() -> [String] { SessionStore.shared.recentEmails() }

    var currentSession: EbtSession? { SessionStore.shared.session }
}
