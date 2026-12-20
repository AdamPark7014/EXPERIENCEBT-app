package mx.experiencebt.boletos.data

import org.json.JSONObject

/**
 * Códigos de la compra (ronda 9 §2.4). Hay dos y la API los trata distinto:
 *  - **Preventa** (`saleCode` en `POST /inventory/holds`): abre una fase con código (`sale.requiresCode`). Si no
 *    vale, el apartado responde 403.
 *  - **Promoción** (`promotionCode` en `POST /pricing/calculate-cart` y `POST /orders`): descuento; se valida antes
 *    con `POST /campaigns/validate-code`.
 */
object Codigo {
    /** `@MaxLength(64)` de `saleCode` y `promotionCode` en la API. */
    const val MAX = 64
    const val MIN = 3

    const val PREVENTA_INVALIDO = "El código no es válido para esta preventa."
    const val PROMO_INVALIDO = "El código no es válido o ya expiró."
    const val PROMO_SIN_RED = "No pudimos validar el código. Revisa tu señal e inténtalo de nuevo."

    private val permitido = Regex("[\\p{L}\\p{N}_.\\-]+")

    /** Sin espacios (el teclado los mete al pegar) y con el tope de la API. */
    fun limpio(texto: String): String = texto.replace(Regex("\\s+"), "").take(MAX)

    /** Se puede mandar: 3 a 64 letras, números, guion, guion bajo o punto. */
    fun valido(texto: String): Boolean {
        val c = limpio(texto)
        return c.length >= MIN && permitido.matches(c)
    }
}

/** Respuesta de `POST /campaigns/validate-code` (`{ valid, reason?, campaignName? }`). */
data class ValidacionCodigo(val valido: Boolean, val mensaje: String, val nombre: String? = null) {
    companion object {
        fun deApi(o: JSONObject): ValidacionCodigo {
            val valido = o.optBoolean("valid", false)
            val nombre = o.optStringOrNull("campaignName")
            if (valido) return ValidacionCodigo(true, nombre?.let { "Código aplicado: $it" } ?: "Código aplicado.", nombre)
            // La API manda «Código inválido», «Código agotado», «Evento no encontrado»: se dice en el tono de la app.
            val razon = o.optStringOrNull("reason")
            val mensaje = when {
                razon != null && razon.contains("agotado", ignoreCase = true) -> "Este código ya se agotó."
                else -> Codigo.PROMO_INVALIDO
            }
            return ValidacionCodigo(false, mensaje)
        }
    }
}
