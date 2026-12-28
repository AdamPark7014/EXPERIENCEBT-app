import Foundation

/// Un cliente de la plataforma como alcance de consulta.
struct ScopeOrg: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
}

/// Cliente sobre el que trabaja la consola ahora mismo. Espejo de
/// `PlatformScope.kt`.
///
/// Vive fuera de las pantallas porque lo comparten cinco: Inicio, Órdenes,
/// Liquidaciones, Reportes y Auditoría. Cambiarlo en una lo cambia en todas, que
/// es justo lo que espera quien opera la plataforma: «enséñame lo de este
/// cliente» y todo el tablero le sigue.
///
/// `nil` significa «sin cliente elegido»: vale para lo que la API resuelve sola
/// (cuando el token ya trae organización) y es lo que dispara el aviso de
/// «elige un cliente» cuando no.
final class PlatformScope: ObservableObject {

    static let shared = PlatformScope()

    @Published private(set) var orgs: [ScopeOrg] = []
    @Published private(set) var selected: String?
    /// Lo que se escribió en el buscador de módulos y se busca en Ventas. Se toma una vez.
    var ventaBuscada: String?

    private var boundUserId: String?

    private init() {}

    /// Ata el alcance a la cuenta que abrió la consola. Si entra otra persona en
    /// el mismo dispositivo, no hereda el cliente que dejó elegido la anterior.
    func bind(userId: String?) {
        guard userId != boundUserId else { return }
        boundUserId = userId
        orgs = []
        selected = nil
    }

    /// Semilla sin red: las organizaciones que ya vienen en el bootstrap.
    func seed(events: [EventCard]) {
        guard !events.isEmpty else { return }
        merge(events.map { ScopeOrg(id: $0.organization.id, name: $0.organization.name) })
    }

    /// Lista real de clientes, cuando `admin/platform/clients` ya respondió.
    func merge(_ incoming: [ScopeOrg]) {
        guard !incoming.isEmpty else { return }
        var byId: [String: ScopeOrg] = [:]
        for org in orgs { byId[org.id] = org }
        for org in incoming where !org.id.isEmpty { byId[org.id] = org }
        orgs = byId.values.sorted { $0.name.lowercased() < $1.name.lowercased() }
    }

    func select(_ organizationId: String?) {
        selected = organizationId
    }

    func name(of organizationId: String?) -> String? {
        guard let organizationId else { return nil }
        return orgs.first { $0.id == organizationId }?.name
    }

    /// Al cerrar sesión: la siguiente cuenta no hereda el alcance de la anterior.
    func reset() {
        boundUserId = nil
        orgs = []
        selected = nil
    }
}
