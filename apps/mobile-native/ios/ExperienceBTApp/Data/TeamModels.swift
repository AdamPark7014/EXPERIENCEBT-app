import Foundation

/// Contratos de `mobile/team` y `mobile/permissions/catalog`.

struct PermissionCatalog: Codable, Equatable, Sendable {
    let permissions: [PermissionEntry]
    let roles: [RoleEntry]

    enum CodingKeys: String, CodingKey { case permissions, roles }

    init(permissions: [PermissionEntry] = [], roles: [RoleEntry] = []) {
        self.permissions = permissions
        self.roles = roles
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        permissions = container.value(.permissions, or: [])
        roles = container.value(.roles, or: [])
    }
}

struct PermissionEntry: Codable, Equatable, Identifiable, Hashable, Sendable {
    let key: String
    let label: String
    let group: String
    let hint: String?

    var id: String { key }

    enum CodingKeys: String, CodingKey { case key, label, group, hint }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        key = try container.decode(String.self, forKey: .key)
        label = container.value(.label, or: "")
        group = container.value(.group, or: "")
        hint = container.trimmed(.hint)
    }
}

struct RoleEntry: Codable, Equatable, Identifiable, Hashable, Sendable {
    let role: String
    let label: String
    let basePermissions: [String]

    var id: String { role }

    enum CodingKeys: String, CodingKey { case role, label, basePermissions }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        role = try container.decode(String.self, forKey: .role)
        label = container.value(.label, or: "")
        basePermissions = container.value(.basePermissions, or: [])
    }
}

struct PermissionPolicy: Codable, Equatable, Hashable, Sendable {
    let grants: [String]
    let revokes: [String]
    let note: String?

    enum CodingKeys: String, CodingKey { case grants, revokes, note }

    init(grants: [String] = [], revokes: [String] = [], note: String? = nil) {
        self.grants = grants
        self.revokes = revokes
        self.note = note
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        grants = container.value(.grants, or: [])
        revokes = container.value(.revokes, or: [])
        note = container.trimmed(.note)
    }
}

struct TeamMember: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let email: String
    let firstName: String?
    let lastName: String?
    let role: String
    let roleLabel: String?
    let active: Bool
    let eventScoped: Bool
    let lastLogin: String?
    let createdAt: String?
    let basePermissions: [String]
    let policy: PermissionPolicy?
    let permissions: [String]
    let events: [MemberEvent]

    enum CodingKeys: String, CodingKey {
        case id, email, firstName, lastName, role, roleLabel, active
        case eventScoped, lastLogin, createdAt, basePermissions, policy
        case permissions, events
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        email = container.value(.email, or: "")
        firstName = container.trimmed(.firstName)
        lastName = container.trimmed(.lastName)
        role = container.value(.role, or: "")
        roleLabel = container.trimmed(.roleLabel)
        active = container.value(.active, or: true)
        eventScoped = container.value(.eventScoped, or: false)
        lastLogin = container.trimmed(.lastLogin)
        createdAt = container.trimmed(.createdAt)
        basePermissions = container.value(.basePermissions, or: [])
        policy = container.value(PermissionPolicy.self, .policy)
        permissions = container.value(.permissions, or: [])
        events = container.value(.events, or: [])
    }

    var displayName: String {
        [firstName, lastName].joinedNonEmpty(separator: " ") ?? email
    }
}

struct MemberEvent: Codable, Equatable, Identifiable, Sendable {
    let eventId: String
    let title: String?
    let slug: String?
    let startsAt: String?
    let station: String?
    let grants: [String]
    let revokes: [String]
    let permissions: [String]

    var id: String { eventId }

    enum CodingKeys: String, CodingKey {
        case eventId, title, slug, startsAt, station, grants, revokes, permissions
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        eventId = try container.decode(String.self, forKey: .eventId)
        title = container.trimmed(.title)
        slug = container.trimmed(.slug)
        startsAt = container.trimmed(.startsAt)
        station = container.trimmed(.station)
        grants = container.value(.grants, or: [])
        revokes = container.value(.revokes, or: [])
        permissions = container.value(.permissions, or: [])
    }
}

struct EventAssignmentInput: Encodable, Sendable {
    let eventId: String
    var station: String?
    var grants: [String]?
    var revokes: [String]?
}

struct CreateTeamMemberRequest: Encodable, Sendable {
    let email: String
    let password: String
    let firstName: String
    let lastName: String
    let role: String
    var eventScoped: Bool?
    var policy: PermissionPolicy?
    var events: [EventAssignmentInput]?
    var organizationId: String?
}

struct UpdateScopeRequest: Encodable, Sendable {
    var eventScoped: Bool?
    var policy: PermissionPolicy?
    var organizationId: String?
}

struct UpsertAssignmentRequest: Encodable, Sendable {
    var station: String?
    var grants: [String]?
    var revokes: [String]?
    var organizationId: String?
}

/// Rol personalizado de la organizacion.
///
/// `mobile/roles` no tiene DTO en el contrato porque la respuesta se lee laxa;
/// aqui se le da forma una sola vez para que las pantallas trabajen con tipos.
struct CustomRole: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let description: String?
    let permissions: [String]
    let usersCount: Int

    init(id: String, name: String, description: String? = nil, permissions: [String] = [], usersCount: Int = 0) {
        self.id = id
        self.name = name
        self.description = description
        self.permissions = permissions
        self.usersCount = usersCount
    }

    init(json: JsonObject) {
        self.init(
            id: JsonMaps.str(json, "id"),
            name: JsonMaps.optionalStr(json, "name") ?? "Rol sin nombre",
            description: JsonMaps.optionalStr(json, "description"),
            permissions: JsonMaps.stringList(json, "permissions"),
            usersCount: JsonMaps.int(json, "usersCount", "users_count") ?? 0
        )
    }
}
