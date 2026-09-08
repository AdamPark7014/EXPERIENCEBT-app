package mx.experiencebt.mobile.core.api

import mx.experiencebt.mobile.core.model.AuthResponse
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.LoginRequest
import mx.experiencebt.mobile.core.model.RefreshRequest
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

/** Sin token (se llama por `ApiClient.public`). */
interface AuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @POST("auth/refresh")
    suspend fun refresh(@Body body: RefreshRequest): AuthResponse
}

/** Con token. */
interface SessionApi {
    @GET("mobile/bootstrap")
    suspend fun bootstrap(): BootstrapResponse

    @POST("auth/logout")
    suspend fun logout(): ResponseBody

    @POST("auth/sessions/revoke-all")
    suspend fun revokeAll(): ResponseBody
}
