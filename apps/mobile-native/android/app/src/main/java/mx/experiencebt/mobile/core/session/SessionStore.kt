package mx.experiencebt.mobile.core.session

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.net.ApiClient

/** Lo que hace falta para seguir autenticado. */
data class Session(
    val accessToken: String,
    val refreshToken: String?,
    val expiresAtEpochMs: Long,
    val userId: String,
    val email: String,
    val role: String,
    val organizationId: String?,
) {
    fun expiresWithin(ms: Long): Boolean = expiresAtEpochMs - System.currentTimeMillis() <= ms
}

/**
 * Sesion cifrada en disco.
 *
 * `EncryptedSharedPreferences` con degradacion a prefs planas: hay telefonos
 * con el Keystore roto donde `create` lanza, y no vamos a dejar a un cajero sin
 * entrar por eso. El bootstrap se guarda aparte, como JSON, para que el segundo
 * arranque pinte la pantalla sin esperar a la red.
 */
class SessionStore(context: Context) {

    private val prefs: SharedPreferences = openPrefs(context.applicationContext)
    private val bootAdapter = ApiClient.moshi.adapter(BootstrapResponse::class.java)

    fun load(): Session? {
        val token = prefs.getString(K_ACCESS, null) ?: return null
        val userId = prefs.getString(K_USER_ID, null) ?: return null
        return Session(
            accessToken = token,
            refreshToken = prefs.getString(K_REFRESH, null),
            expiresAtEpochMs = prefs.getLong(K_EXPIRES, 0L),
            userId = userId,
            email = prefs.getString(K_EMAIL, "") ?: "",
            role = prefs.getString(K_ROLE, "") ?: "",
            organizationId = prefs.getString(K_ORG, null),
        )
    }

    fun save(session: Session) {
        prefs.edit()
            .putString(K_ACCESS, session.accessToken)
            .putString(K_REFRESH, session.refreshToken)
            .putLong(K_EXPIRES, session.expiresAtEpochMs)
            .putString(K_USER_ID, session.userId)
            .putString(K_EMAIL, session.email)
            .putString(K_ROLE, session.role)
            .putString(K_ORG, session.organizationId)
            .apply()
    }

    fun token(): String? = prefs.getString(K_ACCESS, null)

    fun loadBootstrap(): BootstrapResponse? {
        val raw = prefs.getString(K_BOOT, null) ?: return null
        return runCatching { bootAdapter.fromJson(raw) }.getOrNull()
    }

    fun saveBootstrap(boot: BootstrapResponse) {
        prefs.edit().putString(K_BOOT, bootAdapter.toJson(boot)).apply()
    }

    /** Ultimos correos usados: en una tablet de taquilla se turnan varias personas. */
    fun recentEmails(): List<String> =
        prefs.getString(K_RECENT, "")?.split('\n')?.filter { it.isNotBlank() }.orEmpty()

    fun rememberEmail(email: String) {
        val list = (listOf(email) + recentEmails().filter { it != email }).take(5)
        prefs.edit().putString(K_RECENT, list.joinToString("\n")).apply()
    }

    fun clear() {
        val recent = prefs.getString(K_RECENT, null)
        prefs.edit().clear().apply()
        if (recent != null) prefs.edit().putString(K_RECENT, recent).apply()
    }

    private companion object {
        const val K_ACCESS = "access"
        const val K_REFRESH = "refresh"
        const val K_EXPIRES = "expires_at"
        const val K_USER_ID = "user_id"
        const val K_EMAIL = "email"
        const val K_ROLE = "role"
        const val K_ORG = "org"
        const val K_BOOT = "bootstrap_json"
        const val K_RECENT = "recent_emails"

        fun openPrefs(context: Context): SharedPreferences = try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                "ebt_session",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
            )
        } catch (_: Exception) {
            context.getSharedPreferences("ebt_session_fallback", Context.MODE_PRIVATE)
        }
    }
}
