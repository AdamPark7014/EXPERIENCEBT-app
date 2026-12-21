package mx.experiencebt.boletos.data.cliente

import kotlin.math.roundToInt

/**
 * Encuadre de una imagen del evento: qué punto no se puede cortar y si es foto o cartel. Viaja en el fragmento de la
 * URL (`…webp#foco=62,30&tipo=cartel&color=b3131b`); mismo contrato que `packages/shared/src/encuadre.ts`.
 */
data class Encuadre(
    /** La imagen sin el fragmento: la que se baja y la llave de la caché. */
    val src: String,
    /** Punto que siempre queda a la vista, en % de la imagen. */
    val x: Int = 50,
    val y: Int = 50,
    /** Trae letras: se enseña completo, sin recortar y sin texto encima. */
    val cartel: Boolean = false,
    /** Color del borde del cartel (0xRRGGBB) para rellenar a los lados. */
    val color: Int? = null,
    /** La URL traía un encuadre válido. */
    val conocido: Boolean = false,
) {
    companion object {
        private val COLOR = Regex("[0-9a-f]{6}")

        fun leer(url: String): Encuadre {
            val i = url.indexOf('#')
            if (i < 0) return Encuadre(url)
            val src = url.substring(0, i)
            val q = url.substring(i + 1).split('&').associate { it.substringBefore('=') to it.substringAfter('=', "") }
            val foco = q["foco"].orEmpty().split(',')
            val x = porciento(foco.getOrNull(0)) ?: return Encuadre(src)
            val y = porciento(foco.getOrNull(1)) ?: return Encuadre(src)
            val color = q["color"].orEmpty().removePrefix("#").lowercase().takeIf { COLOR.matches(it) }
            return Encuadre(src, x, y, cartel = q["tipo"] == "cartel", color = color?.toInt(16), conocido = true)
        }

        /**
         * Cuánto se corta antes del borde visible en un eje: el foco queda al centro de la [caja] y se detiene en las
         * orillas de la imagen ya escalada ([tam]). Si la imagen no llena la caja, queda centrada (valor negativo).
         */
        fun corte(foco: Int, tam: Int, caja: Int): Int =
            if (tam <= caja) (tam - caja) / 2 else (foco / 100f * tam - caja / 2f).roundToInt().coerceIn(0, tam - caja)

        private fun porciento(t: String?): Int? =
            t?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() }?.roundToInt()?.coerceIn(0, 100)
    }
}
