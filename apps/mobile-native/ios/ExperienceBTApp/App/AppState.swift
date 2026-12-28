import Foundation

/// Destinos de la raiz. Espejo de `Routes` de Android:
///
///     login → hub ─┬─ platform                 (operador de plataforma)
///                  ├─ event/{id}[?module=…]    (consola del evento)
///                  ├─ access/{id}              (control de acceso)
///                  └─ pos/{id}                 (taquilla)
enum AppRoute: Equatable {
    case login
    case hub
    case platform
    case event(eventId: String, module: String?)
    case access(eventId: String)
    case pos(eventId: String)
}

/// Ruta viva de la app.
///
/// Cada superficie es una pantalla completa con su propia pila, y salir de una
/// vuelve al hub. No hay pila global a proposito: en Android "atras" desde el
/// hub tampoco puede devolverte al evento del que acabas de salir.
final class AppState: ObservableObject {

    @Published var route: AppRoute
    /// Se tocó «Acceso» o «Taquilla»: se abre la cámara o la venta. Quien entra por su perfil llega a su Inicio.
    private(set) var directo = false

    func abrirAcceso(_ eventId: String) {
        directo = true
        route = .access(eventId: eventId)
    }

    func abrirTaquilla(_ eventId: String) {
        directo = true
        route = .pos(eventId: eventId)
    }

    init() {
        route = AuthRepository.shared.isSignedIn ? .hub : .login
    }

    /// Tras el login, o al abrir con sesion guardada: aterrizaje por perfil.
    ///
    /// Un enlace profundo pendiente manda sobre el perfil: si alguien tocó
    /// `experiencebt://evento/x/acceso` es porque quiere ir ahí.
    func landAfterAuth() {
        if applyPendingDeepLink() { return }
        guard let bootstrap = AuthRepository.shared.bootstrap else {
            route = .hub
            return
        }
        directo = false
        switch SurfaceResolver.landing(bootstrap) {
        case .platform:
            route = .platform
        case .access(let eventId):
            route = .access(eventId: eventId)
        case .pos(let eventId):
            route = .pos(eventId: eventId)
        case .event(let eventId):
            // Sin módulo elegido: la lista completa, no el resumen.
            route = .event(eventId: eventId, module: "")
        case .eventsHub, .pickEvent, .nothing:
            // Con varios eventos o sin ninguno, el hub: ahí se elige, y ahí se
            // explica por qué no hay nada que elegir.
            route = .hub
        }
    }

    @discardableResult
    func applyPendingDeepLink() -> Bool {
        guard AuthRepository.shared.isSignedIn else { return false }
        guard let link = PendingDeepLink.shared.consume() else { return false }
        switch link {
        case .platform:
            route = .platform
        case .eventsHub:
            route = .hub
        case .event(let eventId, let module):
            route = .event(eventId: eventId, module: module)
        case .access(let eventId):
            abrirAcceso(eventId)
        case .pos(let eventId):
            abrirTaquilla(eventId)
        }
        return true
    }

    func goHub() {
        route = .hub
    }

    /// La sesion ya no vale: limpieza local y al login.
    @MainActor
    func goLogin() {
        AuthRepository.shared.dropSession()
        if let salir = EquipoPuente.salir { return salir() }
        route = .login
    }

    @MainActor
    func logout() async {
        // Dentro de la app de boletos la sesión es suya: ella la cierra en el servidor.
        if EquipoPuente.salir != nil { return goLogin() }
        await AuthRepository.shared.logout()
        route = .login
    }
}
