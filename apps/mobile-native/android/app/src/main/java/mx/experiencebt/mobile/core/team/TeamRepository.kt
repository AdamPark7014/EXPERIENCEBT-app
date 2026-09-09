package mx.experiencebt.mobile.core.team

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.TeamApi
import mx.experiencebt.mobile.core.model.CreateTeamMemberRequest
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.model.TeamMember
import mx.experiencebt.mobile.core.model.UpdateScopeRequest
import mx.experiencebt.mobile.core.model.UpsertAssignmentRequest
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps

/**
 * Rol personalizado de la organizacion.
 *
 * `/mobile/roles` no tiene DTO en `core/model` porque la respuesta se lee laxa;
 * aqui se le da forma una sola vez para que las pantallas trabajen con tipos.
 */
data class CustomRole(
    val id: String,
    val name: String,
    val description: String? = null,
    val permissions: List<String> = emptyList(),
    val usersCount: Int = 0,
)

/**
 * Usuarios, permisos y alcance por evento sobre `TeamApi`.
 *
 * Singleton por proceso para que el catalogo de permisos —que no cambia dentro
 * de una sesion— se pida una vez y lo compartan las cinco pantallas de equipo.
 */
class TeamRepository private constructor() {

    private val api: TeamApi = ApiClient.service()

    @Volatile
    private var catalogCache: PermissionCatalog? = null

    suspend fun catalog(force: Boolean = false): PermissionCatalog = withContext(Dispatchers.IO) {
        if (!force) catalogCache?.let { return@withContext it }
        api.catalog().also { catalogCache = it }
    }

    suspend fun list(organizationId: String?, eventId: String?): List<TeamMember> = withContext(Dispatchers.IO) {
        api.list(organizationId.orNullIfBlank(), eventId.orNullIfBlank())
    }

    suspend fun member(organizationId: String?, eventId: String?, userId: String): TeamMember? =
        list(organizationId, eventId).firstOrNull { it.id == userId }

    suspend fun create(body: CreateTeamMemberRequest): TeamMember = withContext(Dispatchers.IO) {
        api.create(body)
    }

    suspend fun updateScope(userId: String, body: UpdateScopeRequest): TeamMember = withContext(Dispatchers.IO) {
        api.updateScope(userId, body)
    }

    suspend fun upsertAssignment(userId: String, eventId: String, body: UpsertAssignmentRequest): TeamMember =
        withContext(Dispatchers.IO) { api.upsertAssignment(userId, eventId, body) }

    suspend fun removeAssignment(userId: String, eventId: String, organizationId: String?): TeamMember =
        withContext(Dispatchers.IO) { api.removeAssignment(userId, eventId, organizationId.orNullIfBlank()) }

    // ------------------------------------------------------ roles personalizados

    suspend fun roles(organizationId: String?): List<CustomRole> = withContext(Dispatchers.IO) {
        JsonMaps.toList(api.roles(organizationId.orNullIfBlank()))
            .map { it.toCustomRole() }
            .filter { it.id.isNotBlank() }
            .sortedBy { it.name.lowercase() }
    }

    suspend fun createRole(
        name: String,
        description: String?,
        permissions: List<String>,
        organizationId: String?,
    ): CustomRole = withContext(Dispatchers.IO) {
        JsonMaps.toMap(api.createRole(roleBody(name, description, permissions, organizationId))).toCustomRole()
    }

    suspend fun updateRole(
        roleId: String,
        name: String,
        description: String?,
        permissions: List<String>,
        organizationId: String?,
    ): CustomRole = withContext(Dispatchers.IO) {
        JsonMaps.toMap(api.updateRole(roleId, roleBody(name, description, permissions, organizationId))).toCustomRole()
    }

    suspend fun deleteRole(roleId: String, organizationId: String?) {
        withContext(Dispatchers.IO) { api.deleteRole(roleId, organizationId.orNullIfBlank()).close() }
    }

    private fun roleBody(
        name: String,
        description: String?,
        permissions: List<String>,
        organizationId: String?,
    ): Map<String, Any?> {
        val body = LinkedHashMap<String, Any?>()
        body["name"] = name.trim()
        body["description"] = description?.trim().orEmpty()
        body["permissions"] = permissions.distinct().sorted()
        organizationId.orNullIfBlank()?.let { body["organizationId"] = it }
        return body
    }

    private fun Map<String, Any?>.toCustomRole(): CustomRole = CustomRole(
        id = JsonMaps.str(this, "id"),
        name = JsonMaps.str(this, "name").ifBlank { "Rol sin nombre" },
        description = JsonMaps.str(this, "description").takeIf { it.isNotBlank() },
        permissions = stringList("permissions"),
        usersCount = JsonMaps.int(this, "usersCount", "users_count") ?: 0,
    )

    private fun Map<String, Any?>.stringList(key: String): List<String> =
        (this[key] as? List<*>)?.mapNotNull { value -> (value as? String)?.trim()?.takeIf { it.isNotEmpty() } }.orEmpty()

    private fun String?.orNullIfBlank(): String? = this?.takeIf { it.isNotBlank() }

    companion object {
        @Volatile
        private var instance: TeamRepository? = null

        fun get(): TeamRepository =
            instance ?: synchronized(this) { instance ?: TeamRepository().also { instance = it } }
    }
}
