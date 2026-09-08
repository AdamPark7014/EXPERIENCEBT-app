package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/** Contratos de `/mobile/team` y `/mobile/permissions/catalog`. */
@JsonClass(generateAdapter = false)
data class PermissionCatalog(
    val permissions: List<PermissionEntry> = emptyList(),
    val roles: List<RoleEntry> = emptyList(),
)

@JsonClass(generateAdapter = false)
data class PermissionEntry(
    val key: String,
    val label: String,
    val group: String,
    val hint: String? = null,
)

@JsonClass(generateAdapter = false)
data class RoleEntry(
    val role: String,
    val label: String,
    val basePermissions: List<String> = emptyList(),
)

@JsonClass(generateAdapter = false)
data class PermissionPolicy(
    val grants: List<String> = emptyList(),
    val revokes: List<String> = emptyList(),
    val note: String? = null,
)

@JsonClass(generateAdapter = false)
data class TeamMember(
    val id: String,
    val email: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val role: String,
    val roleLabel: String? = null,
    val active: Boolean = true,
    val eventScoped: Boolean = false,
    val lastLogin: String? = null,
    val createdAt: String? = null,
    val basePermissions: List<String> = emptyList(),
    val policy: PermissionPolicy? = null,
    val permissions: List<String> = emptyList(),
    val events: List<MemberEvent> = emptyList(),
) {
    val displayName: String
        get() = listOfNotNull(firstName, lastName).joinToString(" ").ifBlank { email }
}

@JsonClass(generateAdapter = false)
data class MemberEvent(
    val eventId: String,
    val title: String? = null,
    val slug: String? = null,
    val startsAt: String? = null,
    val station: String? = null,
    val grants: List<String> = emptyList(),
    val revokes: List<String> = emptyList(),
    val permissions: List<String> = emptyList(),
)

@JsonClass(generateAdapter = false)
data class EventAssignmentInput(
    val eventId: String,
    val station: String? = null,
    val grants: List<String>? = null,
    val revokes: List<String>? = null,
)

@JsonClass(generateAdapter = false)
data class CreateTeamMemberRequest(
    val email: String,
    val password: String,
    val firstName: String,
    val lastName: String,
    val role: String,
    val eventScoped: Boolean? = null,
    val policy: PermissionPolicy? = null,
    val events: List<EventAssignmentInput>? = null,
    val organizationId: String? = null,
)

@JsonClass(generateAdapter = false)
data class UpdateScopeRequest(
    val eventScoped: Boolean? = null,
    val policy: PermissionPolicy? = null,
    val organizationId: String? = null,
)

@JsonClass(generateAdapter = false)
data class UpsertAssignmentRequest(
    val station: String? = null,
    val grants: List<String>? = null,
    val revokes: List<String>? = null,
    val organizationId: String? = null,
)
