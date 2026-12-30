package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.AuthResponse
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.EventoPublico
import mx.experiencebt.mobile.core.model.LoginRequest
import mx.experiencebt.mobile.core.model.RefreshRequest
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

/** Sin token (se llama por `ApiClient.public`). */
@JvmSuppressWildcards
interface AuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @POST("auth/refresh")
    suspend fun refresh(@Body body: RefreshRequest): AuthResponse

    /** Cartelera publica: trae la foto que un evento sin cartel hereda de la pagina de su cliente. */
    @GET("marketplace/events")
    suspend fun cartelera(@Query("limit") limit: Int = 60): List<EventoPublico>
}

/** Con token. */
@JvmSuppressWildcards
interface SessionApi {
    @GET("mobile/bootstrap")
    suspend fun bootstrap(): BootstrapResponse

    @POST("auth/logout")
    suspend fun logout(): ResponseBody

    /** Deja abierta esta sesion y cierra las demas. */
    @POST("auth/change-password")
    suspend fun cambiarContrasena(@Body body: Map<String, String>): ResponseBody

    @POST("auth/sessions/revoke-all")
    suspend fun revokeAll(): ResponseBody
}
