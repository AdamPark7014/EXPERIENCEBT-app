import Foundation

/// De que organizacion se habla y quien puede escribir. Espejo de `TeamScope.kt`.
///
/// La API exige `organizationId` explicito a las cuentas de plataforma
/// (`TenantScopeService.resolve`), asi que la app tiene que resolverlo antes de
/// llamar: del evento si venimos de su consola, de la organizacion del usuario
/// si la tiene, y si no, de la que el operador haya elegido.
enum TeamScope {

    /// Permiso que la API exige para toda escritura de equipo y roles.
    static let manage = "role:write"

    static func canManage(_ bootstrap: BootstrapResponse?) -> Bool {
        guard let bootstrap else { return false }
        return bootstrap.isPlatformOperator || bootstrap.permissions.contains(manage)
    }

    /// Organizaciones sobre las que este usuario puede trabajar.
    static func organizations(_ bootstrap: BootstrapResponse?) -> [OrgRef] {
        guard let bootstrap else { return [] }
        if let organization = bootstrap.organization {
            return [OrgRef(id: organization.id, name: organization.name, slug: organization.slug)]
        }
        var seen = Set<String>()
        return bootstrap.events
            .map(\.organization)
            .filter { seen.insert($0.id).inserted }
            .sorted { $0.name.lowercased() < $1.name.lowercased() }
    }

    /// Organizacion en la que operar: la del evento, la del usuario, la ultima
    /// elegida, o la primera disponible. Nil solo si no hay ninguna.
    static func resolveOrganizationId(_ bootstrap: BootstrapResponse?, eventId: String?) -> String? {
        if let eventId,
           let event = bootstrap?.events.first(where: { $0.id == eventId }),
           !event.organization.id.isEmpty {
            return event.organization.id
        }
        if let own = bootstrap?.organization?.id, !own.isEmpty { return own }
        let options = organizations(bootstrap)
        if let remembered = TeamOrgSelection.shared.current,
           options.contains(where: { $0.id == remembered }) {
            return remembered
        }
        return options.first?.id
    }

    static func events(_ bootstrap: BootstrapResponse?, organizationId: String?) -> [EventCard] {
        let all = bootstrap?.events ?? []
        guard let organizationId, !organizationId.isEmpty else { return all }
        return all.filter { $0.organization.id == organizationId }
    }

    static func organizationName(_ bootstrap: BootstrapResponse?, organizationId: String?) -> String? {
        guard let organizationId else { return bootstrap?.organization?.name }
        return organizations(bootstrap).first { $0.id == organizationId }?.name
            ?? bootstrap?.organization?.name
    }
}

/// Organizacion elegida a mano por un operador de plataforma.
///
/// Vive en memoria del proceso porque las firmas de las pantallas de detalle no
/// la reciben y sin ella un editor de roles no sabria a que cliente pertenece lo
/// que edita.
final class TeamOrgSelection: ObservableObject {

    static let shared = TeamOrgSelection()

    @Published private(set) var current: String?

    private init() {}

    func select(_ organizationId: String?) {
        let clean = organizationId?.trimmingCharacters(in: .whitespacesAndNewlines)
        current = (clean?.isEmpty ?? true) ? nil : clean
    }
}
