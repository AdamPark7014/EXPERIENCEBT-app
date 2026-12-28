import Foundation

/// Aritmetica de permisos, identica a la de la API (`effective-permissions.ts`):
///
///     base   = rol personalizado (si lo hay) | mapa del rol
///     org    = base + concedidos - retirados
///     evento = org  + concedidos_evento - retirados_evento
///
/// La app la repite para poder ENSENAR el resultado mientras el operador marca
/// casillas. Lo que se guarda siempre lo recalcula el servidor: esto es vista
/// previa, no autoridad. Espejo de `TeamPermissions.kt`.

struct PermissionGroupView: Identifiable, Equatable, Sendable {
    let label: String
    let entries: [PermissionEntry]
    var id: String { label }
}

enum PermissionOrigin: Sendable {
    case base, granted, revoked, absent
}

/// Politica en edicion: lo que se concede y lo que se retira sobre una base.
struct PolicyDraft: Equatable, Sendable {
    var grants: Set<String>
    var revokes: Set<String>

    static let empty = PolicyDraft()

    init(grants: Set<String> = [], revokes: Set<String> = []) {
        self.grants = grants
        self.revokes = revokes
    }

    init(policy: PermissionPolicy?) {
        self.init(grants: Set(policy?.grants ?? []), revokes: Set(policy?.revokes ?? []))
    }

    init(grants: [String], revokes: [String]) {
        self.init(grants: Set(grants), revokes: Set(revokes))
    }

    func effective(base: Set<String>) -> Set<String> {
        base.union(grants).subtracting(revokes)
    }

    /// Un solo interruptor por permiso. Retirar gana a conceder, igual que en la
    /// API: si el permiso viene de la base, apagarlo lo mete en `revokes`; si
    /// venia de una concesion, basta con retirar la concesion.
    func toggling(_ permission: String, base: Set<String>) -> PolicyDraft {
        var draft = self
        if effective(base: base).contains(permission) {
            draft.grants.remove(permission)
            if base.contains(permission) { draft.revokes.insert(permission) }
        } else {
            if draft.revokes.contains(permission) {
                draft.revokes.remove(permission)
                draft.grants.remove(permission)
            } else {
                draft.grants.insert(permission)
            }
        }
        return draft
    }

    func origin(of permission: String, base: Set<String>) -> PermissionOrigin {
        if revokes.contains(permission), base.contains(permission) || grants.contains(permission) {
            return .revoked
        }
        if grants.contains(permission), !base.contains(permission) { return .granted }
        if base.contains(permission) { return .base }
        return .absent
    }

    /// Deja los permisos efectivos exactamente iguales a los del conjunto dado.
    func matching<S: Sequence>(_ target: S, base: Set<String>) -> PolicyDraft where S.Element == String {
        let wanted = Set(target)
        return PolicyDraft(grants: wanted.subtracting(base), revokes: base.subtracting(wanted))
    }

    var isEmpty: Bool { grants.isEmpty && revokes.isEmpty }

    func toPolicy() -> PermissionPolicy {
        PermissionPolicy(grants: grants.sorted(), revokes: revokes.sorted())
    }
}

extension PermissionCatalog {

    /// Los permisos del catalogo agrupados, en el orden en que llegan del servidor.
    func groupedEntries() -> [PermissionGroupView] {
        var order: [String] = []
        var buckets: [String: [PermissionEntry]] = [:]
        for entry in permissions {
            let group = entry.group.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Otros" : entry.group
            if buckets[group] == nil {
                buckets[group] = []
                order.append(group)
            }
            buckets[group]?.append(entry)
        }
        return order.map { PermissionGroupView(label: $0, entries: buckets[$0] ?? []) }
    }

    func entry(of key: String) -> PermissionEntry? {
        permissions.first { $0.key == key }
    }

    func label(of key: String) -> String {
        entry(of: key)?.label ?? key
    }

    /// Los permisos de un rol en palabras: los dos primeros y cuántos más trae.
    static func enPalabras(_ claves: [String], catalogo: PermissionCatalog?) -> String {
        let nombres = claves.compactMap { catalogo?.entry(of: $0)?.label }.filter { !$0.isEmpty }
        guard !nombres.isEmpty else { return claves.count == 1 ? "1 permiso" : "\(claves.count) permisos" }
        let resto = claves.count - min(nombres.count, 2)
        return nombres.prefix(2).joined(separator: ", ") + (resto > 0 ? " y \(resto) más" : "")
    }

    func base(of role: String) -> Set<String>? {
        roles.first { $0.role == role }.map { Set($0.basePermissions) }
    }
}

/// De donde sale la base de un miembro.
///
/// El servidor manda `basePermissions` ya resuelto pero no dice si vino de un
/// rol personalizado. Se deduce comparando con la base del rol del catalogo,
/// que es exactamente lo que hace la API al componer la respuesta.
struct BaseOrigin: Equatable, Sendable {
    let isCustom: Bool
    let roleName: String?
}

func baseOrigin(of member: TeamMember, catalog: PermissionCatalog?, roles: [CustomRole]) -> BaseOrigin {
    guard let enumBase = catalog?.base(of: member.role) else {
        return BaseOrigin(isCustom: false, roleName: nil)
    }
    let base = Set(member.basePermissions)
    if base == enumBase { return BaseOrigin(isCustom: false, roleName: nil) }
    let matches = roles.filter { Set($0.permissions) == base }
    return BaseOrigin(isCustom: true, roleName: matches.count == 1 ? matches[0].name : nil)
}
