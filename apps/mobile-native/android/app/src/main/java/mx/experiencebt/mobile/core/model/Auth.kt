package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/**
 * Contrato de `POST /auth/login` y `POST /auth/refresh`.
 *
 * `refreshToken` y `expiresIn` solo vienen cuando la peticion lleva la cabecera
 * `X-Client-Platform: android`; para el navegador la API los omite. Por eso son
 * nullable aunque en la app siempre se esperen.
 */
@JsonClass(generateAdapter = false)
data class LoginRequest(
    val email: String,
    val password: String,
    /** Verificación en dos pasos: el código de su app o uno de respaldo. Solo va si la cuenta lo pide. */
    val code: String? = null,
)

@JsonClass(generateAdapter = false)
data class RefreshRequest(val refreshToken: String)

@JsonClass(generateAdapter = false)
data class AuthResponse(
    val accessToken: String,
    val refreshToken: String? = null,
    val expiresIn: Int? = null,
    val user: AuthUser,
)

@JsonClass(generateAdapter = false)
data class AuthUser(
    val id: String,
    val email: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val role: String,
    val organizationId: String? = null,
    val permissions: List<String> = emptyList(),
)
