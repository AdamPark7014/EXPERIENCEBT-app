package mx.experiencebt.boletos.data

import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

/**
 * Entrar con Google en la pestaña del sistema (nunca en un WebView: Google lo bloquea y no compartiría la sesión del
 * teléfono). La API vuelve a la app con un boleto de un solo uso que solo sirve con el [verificador] que nació aquí
 * (PKCE): si otra app se quedara con el regreso, no podría usarlo.
 */
object AccesoExterno {
    /** Regreso a la app: `<applicationId>://cuenta?ticket=…` o `?error=…`. */
    sealed interface Regreso {
        data class Boleto(val ticket: String) : Regreso
        data class Fallo(val motivo: String) : Regreso
    }

    fun verificador(): String = b64(ByteArray(32).also { SecureRandom().nextBytes(it) })

    fun reto(verificador: String): String =
        b64(MessageDigest.getInstance("SHA-256").digest(verificador.toByteArray(Charsets.US_ASCII)))

    fun url(apiBase: String, proveedor: String, appId: String, verificador: String): String =
        "$apiBase/auth/oauth/$proveedor/start?return_to=" + URLEncoder.encode("$appId://cuenta", "UTF-8") +
            "&code_challenge=" + reto(verificador)

    fun leer(enlace: String, appId: String): Regreso? {
        val u = runCatching { URI(enlace) }.getOrNull() ?: return null
        if (!u.scheme.equals(appId, ignoreCase = true) || u.host != "cuenta") return null
        val q = u.rawQuery.orEmpty().split('&').mapNotNull {
            val (k, v) = it.split('=', limit = 2).takeIf { x -> x.size == 2 } ?: return@mapNotNull null
            k to URLDecoder.decode(v, "UTF-8")
        }.toMap()
        q["ticket"]?.takeIf { it.matches(Regex("[A-Za-z0-9_-]{32,128}")) }?.let { return Regreso.Boleto(it) }
        return Regreso.Fallo(q["error"].orEmpty())
    }

    fun mensaje(motivo: String): String? = when (motivo) {
        // Cerrar la ventana de Google es una decisión, no un error.
        "cancelado" -> null
        "no_disponible" -> "Este acceso no está disponible ahora. Entra con tu correo."
        else -> "No pudimos confirmar tu cuenta. Inténtalo otra vez o entra con tu correo."
    }

    private fun b64(b: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(b)
}
