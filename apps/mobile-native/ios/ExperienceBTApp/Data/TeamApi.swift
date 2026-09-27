import Foundation

/// Usuarios, roles personalizados y alcance por evento: rutas bajo `mobile/`.
/// Espejo de `TeamApi.kt`.
enum TeamApi {

    static func catalog() async throws -> PermissionCatalog {
        let data = try await ApiClient.shared.get("mobile/permissions/catalog")
        return try ApiClient.decode(data)
    }

    static func list(organizationId: String? = nil, eventId: String? = nil) async throws -> [TeamMember] {
        let data = try await ApiClient.shared.get(
            "mobile/team",
            query: ["organizationId": organizationId, "eventId": eventId]
        )
        return try ApiClient.decodeList(data)
    }

    static func create(_ body: CreateTeamMemberRequest) async throws -> TeamMember {
        let data = try await ApiClient.shared.post("mobile/team", body: body)
        return try ApiClient.decode(data)
    }

    static func updateScope(userId: String, body: UpdateScopeRequest) async throws -> TeamMember {
        let data = try await ApiClient.shared.put("mobile/team/\(userId)/scope", body: body)
        return try ApiClient.decode(data)
    }

    static func upsertAssignment(
        userId: String,
        eventId: String,
        body: UpsertAssignmentRequest
    ) async throws -> TeamMember {
        let data = try await ApiClient.shared.put("mobile/team/\(userId)/events/\(eventId)", body: body)
        return try ApiClient.decode(data)
    }

    static func removeAssignment(
        userId: String,
        eventId: String,
        organizationId: String? = nil
    ) async throws -> TeamMember {
        let data = try await ApiClient.shared.delete(
            "mobile/team/\(userId)/events/\(eventId)",
            query: ["organizationId": organizationId]
        )
        return try ApiClient.decode(data)
    }

    // MARK: Roles personalizados

    static func roles(organizationId: String? = nil) async throws -> [CustomRole] {
        let data = try await ApiClient.shared.get("mobile/roles", query: ["organizationId": organizationId])
        return JsonMaps.toList(data)
            .map(CustomRole.init(json:))
            .filter { !$0.id.isEmpty }
            .sorted { $0.name.lowercased() < $1.name.lowercased() }
    }

    static func createRole(
        name: String,
        description: String?,
        permissions: [String],
        organizationId: String?
    ) async throws -> CustomRole {
        let data = try await ApiClient.shared.post(
            "mobile/roles",
            body: roleBody(name: name, description: description, permissions: permissions, organizationId: organizationId)
        )
        return CustomRole(json: JsonMaps.toObject(data))
    }

    static func updateRole(
        roleId: String,
        name: String,
        description: String?,
        permissions: [String],
        organizationId: String?
    ) async throws -> CustomRole {
        let data = try await ApiClient.shared.put(
            "mobile/roles/\(roleId)",
            body: roleBody(name: name, description: description, permissions: permissions, organizationId: organizationId)
        )
        return CustomRole(json: JsonMaps.toObject(data))
    }

    static func deleteRole(roleId: String, organizationId: String?) async throws {
        _ = try await ApiClient.shared.delete(
            "mobile/roles/\(roleId)",
            query: ["organizationId": organizationId]
        )
    }

    private static func roleBody(
        name: String,
        description: String?,
        permissions: [String],
        organizationId: String?
    ) -> JsonObject {
        var body: JsonObject = [
            "name": .string(name.trimmingCharacters(in: .whitespacesAndNewlines)),
            "description": .string(description?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""),
            "permissions": .array(Array(Set(permissions)).sorted().map { AnyJSON.string($0) })
        ]
        if let organizationId, !organizationId.isEmpty {
            body["organizationId"] = .string(organizationId)
        }
        return body
    }
}
