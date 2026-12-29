package mx.experiencebt.boletos.data

import android.content.Context
import java.net.URLDecoder
import java.text.Normalizer

/**
 * De dónde llegó el comprador: `?de=instagram` (o `utm_source`) del enlace con que se abrió la app. Se guarda 7 días por
 * cliente, gana el último, y viaja en la orden como `source`. Mismas reglas que la tienda (apps/web/lib/origen.ts).
 */
class Origen(ctx: Context) {
    private val prefs = ctx.getSharedPreferences("origen", Context.MODE_PRIVATE)

    fun anotar(host: String, enlace: String, ahora: Long = System.currentTimeMillis()) {
        val de = deEnlace(enlace) ?: return
        prefs.edit().putString(host, "$ahora $de").apply()
    }

    fun de(host: String, ahora: Long = System.currentTimeMillis()): String? = vigente(prefs.getString(host, null), ahora)

    companion object {
        private const val VIVE_MS = 7 * 86_400_000L

        fun vigente(guardado: String?, ahora: Long): String? {
            val desde = guardado?.substringBefore(' ')?.toLongOrNull() ?: return null
            return guardado.substringAfter(' ').takeIf { it.isNotBlank() && ahora - desde < VIVE_MS }
        }

        fun deEnlace(enlace: String): String? {
            val q = enlace.substringAfter('?', "").substringBefore('#').split('&').associate { it.substringBefore('=') to it.substringAfter('=', "") }
            val crudo = q["de"].orEmpty().ifEmpty { q["utm_source"].orEmpty() }
            return limpio(runCatching { URLDecoder.decode(crudo, "UTF-8") }.getOrDefault(""))
        }

        private fun limpio(t: String): String? = Normalizer.normalize(t, Normalizer.Form.NFD)
            .replace(Regex("[\\u0300-\\u036f]"), "").lowercase().replace(Regex("[^a-z0-9]+"), "-").take(40).trim('-').ifEmpty { null }
    }
}
