import Foundation

/// Usuarios, permisos y alcance por evento sobre `TeamApi`. Espejo de
/// `TeamRepository.kt`.
///
/// Es un `actor` para poder cachear el catálogo de permisos sin carreras: no
/// cambia dentro de una sesión y las cinco pantallas de equipo lo piden nada más
/// abrirse. Sin caché, entrar a un usuario y volver serían dos descargas del
/// mismo JSON.
actor TeamRepository {

    static let shared = TeamRepository()

    private var catalogCache: PermissionCatalog?

    private init() {}

    func catalog(force: Bool = false) async throws -> PermissionCatalog {
        if !force, let cached = catalogCache { return cached }
        let fresh = try await TeamApi.catalog()
        catalogCache = fresh
        return fresh
    }

    func list(organizationId: String?, eventId: String?) async throws -> [TeamMember] {
        try await TeamApi.list(organizationId: nonBlank(organizationId), eventId: nonBlank(eventId))
    }

    func member(organizationId: String?, eventId: String?, userId: String) async throws -> TeamMember? {
        try await list(organizationId: organizationId, eventId: eventId).first { $0.id == userId }
    }

    func create(_ body: CreateTeamMemberRequest) async throws -> TeamMember {
        try await TeamApi.create(body)
    }

    func updateScope(userId: String, body: UpdateScopeRequest) async throws -> TeamMember {
        try await TeamApi.updateScope(userId: userId, body: body)
    }

    func upsertAssignment(userId: String, eventId: String, body: UpsertAssignmentRequest) async throws -> TeamMember {
        try await TeamApi.upsertAssignment(userId: userId, eventId: eventId, body: body)
    }

    func removeAssignment(userId: String, eventId: String, organizationId: String?) async throws -> TeamMember {
        try await TeamApi.removeAssignment(
            userId: userId,
            eventId: eventId,
            organizationId: nonBlank(organizationId)
        )
    }

    // MARK: Roles personalizados

    func roles(organizationId: String?) async throws -> [CustomRole] {
        try await TeamApi.roles(organizationId: nonBlank(organizationId))
    }

    func createRole(
        name: String,
        description: String?,
        permissions: [String],
        organizationId: String?
    ) async throws -> CustomRole {
        try await TeamApi.createRole(
            name: name,
            description: description,
            permissions: permissions,
            organizationId: nonBlank(organizationId)
        )
    }

    func updateRole(
        roleId: String,
        name: String,
        description: String?,
        permissions: [String],
        organizationId: String?
    ) async throws -> CustomRole {
        try await TeamApi.updateRole(
            roleId: roleId,
            name: name,
            description: description,
            permissions: permissions,
            organizationId: nonBlank(organizationId)
        )
    }

    func deleteRole(roleId: String, organizationId: String?) async throws {
        try await TeamApi.deleteRole(roleId: roleId, organizationId: nonBlank(organizationId))
    }

    private func nonBlank(_ value: String?) -> String? {
        let clean = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return clean.isEmpty ? nil : clean
    }
}
