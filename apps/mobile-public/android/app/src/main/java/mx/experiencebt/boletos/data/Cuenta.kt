package mx.experiencebt.boletos.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import java.time.Instant
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Cuenta del comprador (ola 3 §3.1): con ella sus compras aparecen en cualquier teléfono. Solo se guarda el refresh
 * (30 días, rota en cada uso); el access de 15 min vive en memoria.
 */
data class Sesion(
    val correo: String,
    val nombre: String,
    val refresh: String,
    val verificada: Boolean = false,
    val conClave: Boolean = true,
    /** Tipo de cuenta de la API; una sesión guardada antes de este campo lo recibe al actualizarse. */
    val rol: String = "CUSTOMER",
) {
    val puesto: Puesto get() = Puesto.de(rol)

    fun aJson(): JSONObject = JSONObject().put("correo", correo).put("nombre", nombre).put("refresh", refresh).put("verificada", verificada)
        .put("conClave", conClave).put("rol", rol)

    companion object {
        fun deJson(o: JSONObject): Sesion? {
            val refresh = o.optString("refresh").takeIf { it.isNotBlank() } ?: return null
            return Sesion(o.optString("correo"), o.optString("nombre"), refresh, o.optBoolean("verificada", false), o.optBoolean("conClave", true), o.optString("rol").ifBlank { "CUSTOMER" })
        }

        /** Respuesta de `/auth/login|register|refresh` en modo nativo. */
        fun deApi(o: JSONObject, anterior: Sesion? = null): Sesion? {
            val refresh = o.optStringOrNull("refreshToken") ?: return null
            val u = o.optJSONObject("user")
            val correo = u?.optStringOrNull("email") ?: anterior?.correo ?: ""
            val nombre = listOfNotNull(u?.optStringOrNull("firstName"), u?.optStringOrNull("lastName")?.takeIf { it != "-" })
                .joinToString(" ").ifBlank { anterior?.nombre ?: "" }
            val verificada = if (u != null && u.has("emailVerified")) u.optBoolean("emailVerified") else anterior?.verificada ?: false
            return Sesion(correo, nombre, refresh, verificada, anterior?.conClave ?: true, u?.optStringOrNull("role") ?: anterior?.rol ?: "CUSTOMER")
        }
    }
}

/**
 * Guarda la sesión cifrada con una llave del Keystore de Android (AES-GCM, no sale del teléfono). Si la app se
 * restaura en otro teléfono desde un respaldo, la llave no viaja: la sesión no se puede leer y se pide entrar otra vez.
 */
class BovedaSesion(context: Context) {
    private val prefs = context.getSharedPreferences("cuenta", Context.MODE_PRIVATE)

    fun leer(): Sesion? = runCatching {
        val raw = prefs.getString("sesion", null) ?: return null
        val (iv, datos) = raw.split(':').map { Base64.decode(it, Base64.NO_WRAP) }
        val c = Cipher.getInstance(TRANSFORMACION)
        c.init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, iv))
        Sesion.deJson(JSONObject(String(c.doFinal(datos), Charsets.UTF_8)))
    }.getOrNull()

    fun guardar(s: Sesion) {
        runCatching {
            val c = Cipher.getInstance(TRANSFORMACION)
            c.init(Cipher.ENCRYPT_MODE, llave())
            val datos = c.doFinal(s.aJson().toString().toByteArray(Charsets.UTF_8))
            val raw = Base64.encodeToString(c.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(datos, Base64.NO_WRAP)
            prefs.edit().putString("sesion", raw).apply()
        }
    }

    fun borrar() {
        prefs.edit().remove("sesion").remove("ligadas").remove("trabajo").apply()
    }

    /** Último `mobile/bootstrap`, para que la cuenta de trabajo abra sin señal. */
    var trabajo: JSONObject?
        get() = prefs.getString("trabajo", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
        set(v) { prefs.edit().putString("trabajo", v?.toString()).apply() }

    /** Compras que ya se ligaron a la cuenta: no se vuelven a mandar. */
    var ligadas: Set<String>
        get() = prefs.getStringSet("ligadas", emptySet())?.toSet().orEmpty()
        set(v) { prefs.edit().putStringSet("ligadas", v).apply() }

    private fun llave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    private companion object {
        const val ALIAS = "sesion-cuenta"
        const val TRANSFORMACION = "AES/GCM/NoPadding"
    }
}

object ComprasCuenta {
    /**
     * Lee `GET /orders/mine` como órdenes de la cartera. Se saltan las que no traen host o llave, y las de hosts
     * que esta build no abre.
     */
    fun leer(arr: JSONArray, ahoraMs: Long, permitido: (String) -> Boolean): List<OrdenGuardada> =
        (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val host = o.optStringOrNull("host")?.lowercase()?.takeIf(permitido) ?: return@mapNotNull null
            val id = o.optStringOrNull("publicId") ?: return@mapNotNull null
            val token = o.optStringOrNull("capabilityToken") ?: return@mapNotNull null
            val ev = o.optJSONObject("event")
            fun fecha(j: JSONObject?, k: String) = j?.optStringOrNull(k)?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
            OrdenGuardada(
                host = host,
                publicId = id,
                token = token,
                titulo = ev?.optStringOrNull("title") ?: "Tu compra",
                estado = o.optString("status"),
                codigos = emptyList(),
                guardadaEn = ahoraMs,
                creadaEn = fecha(o, "createdAt"),
                eventoSlug = ev?.optStringOrNull("slug"),
                zona = ev?.optStringOrNull("timezone"),
                inicia = fecha(ev, "startsAt"),
                termina = fecha(ev, "endsAt"),
            )
        }
}
