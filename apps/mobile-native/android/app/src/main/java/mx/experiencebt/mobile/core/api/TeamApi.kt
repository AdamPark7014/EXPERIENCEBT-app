package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.CreateTeamMemberRequest
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.model.TeamMember
import mx.experiencebt.mobile.core.model.UpdateScopeRequest
import mx.experiencebt.mobile.core.model.UpsertAssignmentRequest
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

/** Usuarios, roles personalizados y alcance por evento: rutas bajo `mobile/`. */
@JvmSuppressWildcards
interface TeamApi {
    @GET("mobile/permissions/catalog")
    suspend fun catalog(): PermissionCatalog

    @GET("mobile/team")
    suspend fun list(
        @Query("organizationId") organizationId: String? = null,
        @Query("eventId") eventId: String? = null,
    ): List<TeamMember>

    @POST("mobile/team")
    suspend fun create(@Body body: CreateTeamMemberRequest): TeamMember

    @PUT("mobile/team/{userId}/scope")
    suspend fun updateScope(@Path("userId") userId: String, @Body body: UpdateScopeRequest): TeamMember

    @PUT("mobile/team/{userId}/events/{eventId}")
    suspend fun upsertAssignment(
        @Path("userId") userId: String,
        @Path("eventId") eventId: String,
        @Body body: UpsertAssignmentRequest,
    ): TeamMember

    @DELETE("mobile/team/{userId}/events/{eventId}")
    suspend fun removeAssignment(
        @Path("userId") userId: String,
        @Path("eventId") eventId: String,
        @Query("organizationId") organizationId: String? = null,
    ): TeamMember

    @GET("mobile/roles")
    suspend fun roles(@Query("organizationId") organizationId: String? = null): ResponseBody

    @POST("mobile/roles")
    suspend fun createRole(@Body body: Map<String, Any?>): ResponseBody

    @PUT("mobile/roles/{roleId}")
    suspend fun updateRole(@Path("roleId") roleId: String, @Body body: Map<String, Any?>): ResponseBody

    @DELETE("mobile/roles/{roleId}")
    suspend fun deleteRole(@Path("roleId") roleId: String, @Query("organizationId") organizationId: String? = null): ResponseBody
}
