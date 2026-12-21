package mx.experiencebt.boletos.ui.theme

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Colores del cliente con contraste garantizado (ronda 9 §4.2). Es el puerto **tal cual** de `hexToRgb`, `luminance`,
 * `contrastRatio`, `mix`, `saturation`, `ensureContrast` y la parte que usa la app de `autoThemeTokens`
 * (`packages/shared/src/storefront-page.ts`). Trabaja con cadenas `#rrggbb` para poder compararse, carácter por
 * carácter, con los vectores de la web (`src/test/resources/marca-vectores.json`). Sin Compose: se prueba en la JVM.
 */
object Contraste {
    private val HEX6 = Regex("^#?([0-9a-fA-F]{6})$")

    fun hexToRgb(hex: String?): IntArray? {
        val m = HEX6.find(hex?.trim() ?: return null) ?: return null
        val n = m.groupValues[1].toInt(16)
        return intArrayOf((n shr 16) and 255, (n shr 8) and 255, n and 255)
    }

    fun valido(hex: String?): Boolean = hexToRgb(hex) != null

    /** `Math.round` de JS: redondea .5 hacia arriba (también en negativos), igual que `Math.round(double)` de Java. */
    private fun redondeo(v: Double): Long = kotlin.math.floor(v + 0.5).toLong()

    fun rgbToHex(rgb: DoubleArray): String = "#" + rgb.joinToString("") { v ->
        redondeo(min(255.0, max(0.0, v))).toString(16).padStart(2, '0')
    }

    fun luminancia(hex: String): Double {
        val rgb = hexToRgb(hex) ?: intArrayOf(0, 0, 0)
        val c = rgb.map { v ->
            val x = v / 255.0
            if (x <= 0.03928) x / 12.92 else ((x + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    }

    fun razon(a: String, b: String): Double {
        val la = luminancia(a)
        val lb = luminancia(b)
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }

    fun mezcla(a: String, b: String, t: Double): String {
        val ra = hexToRgb(a) ?: intArrayOf(0, 0, 0)
        val rb = hexToRgb(b) ?: intArrayOf(0, 0, 0)
        return rgbToHex(DoubleArray(3) { i -> ra[i] + (rb[i] - ra[i]) * t })
    }

    /** Saturación HSL (0–1): distingue un color de marca de un gris. */
    fun saturacion(hex: String): Double {
        val rgb = (hexToRgb(hex) ?: intArrayOf(0, 0, 0)).map { it / 255.0 }
        val mx = rgb.max()
        val mn = rgb.min()
        if (mx == mn) return 0.0
        val l = (mx + mn) / 2
        return (mx - mn) / (if (l > 0.5) 2 - mx - mn else mx + mn)
    }

    /** Oscurece (o aclara) el color hasta llegar al contraste pedido contra [fondo]. */
    fun asegurar(color: String, fondo: String, minimo: Double): String {
        if (!valido(color)) return if (luminancia(fondo) > 0.5) "#111111" else "#ffffff"
        if (razon(color, fondo) >= minimo) return color.lowercase()
        val destino = if (luminancia(fondo) > 0.4) "#000000" else "#ffffff"
        // Mismo bucle que la web, con la misma suma flotante (0.05 + 0.05 + …), para dar el mismo paso.
        var t = 0.05
        while (t <= 1.0001) {
            val c = mezcla(color, destino, t)
            if (razon(c, fondo) >= minimo) return c
            t += 0.05
        }
        return destino
    }
}

/** Colores de marca como los da la API (`theme.primaryColor/secondaryColor/accentColor` o `brand.primary…`). */
data class Marca(val primario: String, val secundario: String, val acento: String?) {
    companion object {
        /** `brand.primary` por omisión de la API: un cliente sin personalizar, no una marca. */
        const val PRIMARIO_OMISION = "#1f2a5c"
    }
}

/**
 * Los papeles que la marca del cliente puede cambiar en la app (ronda 9 §4.2): solo el acento y lo que se deriva de él.
 * Neutros, semánticos, tipografía de interfaz y QR nunca cambian.
 */
data class TokensMarca(
    /** Botón primario, selección (tema claro). */
    val acento: String,
    val sobreAcento: String,
    /** El mismo tono aclarado para «negro de sala». */
    val acentoOscuro: String,
    val sobreAcentoOscuro: String,
    /** Enlaces y cifras resaltadas, ≥ 4.5:1 contra la superficie de cada tema. */
    val acentoTexto: String,
    val acentoTextoOscuro: String,
    /** Superficie del evento (héroe sin foto, cabecera del pase): plana, con texto blanco ≥ 9:1. */
    val profundo: String,
)

object TemaCliente {
    /** Coral de respaldo de la web cuando la marca solo trae grises. */
    const val CORAL = "#e8473b"

    // Superficies del canon de la ronda 6 (los neutros nunca se tiñen).
    const val FONDO_CLARO = "#f2f3f5"
    const val SUPERFICIE_CLARA = "#ffffff"
    const val FONDO_OSCURO = "#000000"
    const val SUPERFICIE_OSCURA = "#111316"

    /** Igual que la web: el primer color con saturación ≥ 0.28 entre acento → secundario → primario. */
    fun colorAccion(m: Marca): String? =
        listOf(m.acento ?: "", m.secundario, m.primario).firstOrNull { Contraste.valido(it) && Contraste.saturacion(it) >= 0.28 }

    /** Parte de `autoThemeTokens` que usa la web para el botón: `action` (seguro), `onAction`, `accentInk`, `deep`. */
    data class Web(val action: String, val onAction: String, val accentInk: String, val deep: String)

    fun web(m: Marca, oscuro: Boolean): Web {
        val primary = if (Contraste.valido(m.primario)) m.primario else Marca.PRIMARIO_OMISION
        val secondary = if (Contraste.valido(m.secundario)) m.secundario else primary
        val action = listOf(m.acento ?: "", secondary, primary)
            .firstOrNull { Contraste.valido(it) && Contraste.saturacion(it) >= 0.28 } ?: CORAL
        val bg = if (oscuro) Contraste.mezcla(primary, "#05060a", 0.86) else "#ffffff"
        val soft = if (oscuro) Contraste.mezcla(primary, "#05060a", 0.76) else Contraste.mezcla(primary, "#ffffff", 0.94)
        val deep = Contraste.asegurar(Contraste.mezcla(primary, "#05060a", if (oscuro) 0.55 else 0.35), "#ffffff", 9.0)
        val onAction = if (Contraste.razon(action, "#ffffff") >= 4.5) "#ffffff" else "#111111"
        val actionSafe = if (Contraste.razon(action, onAction) >= 4.5) action else Contraste.asegurar(action, onAction, 4.5)
        val accentInk = Contraste.asegurar(action, if (oscuro) bg else soft, 4.6)
        return Web(actionSafe, onAction, accentInk, deep)
    }

    /**
     * Tokens de la app (tabla de la ronda 9 §4.2). Null si la marca no trae ningún color con saturación: el casco
     * se queda con su acento neutro en vez del coral de la web (la web necesita color; la app no).
     */
    fun tokens(m: Marca): TokensMarca? {
        val accion = colorAccion(m) ?: return null
        val primario = if (Contraste.valido(m.primario)) m.primario else Marca.PRIMARIO_OMISION
        val claro = boton(accion.lowercase())
        val oscuroBase = Contraste.asegurar(accion, SUPERFICIE_OSCURA, 4.5)
        val oscuro = boton(oscuroBase, minimoBlanco = 4.5)
        return TokensMarca(
            acento = claro.first,
            sobreAcento = claro.second,
            acentoOscuro = oscuro.first,
            sobreAcentoOscuro = oscuro.second,
            acentoTexto = Contraste.asegurar(claro.first, SUPERFICIE_CLARA, 4.6),
            acentoTextoOscuro = Contraste.asegurar(oscuro.first, SUPERFICIE_OSCURA, 4.6),
            profundo = profundo(primario),
        )
    }

    /**
     * Botón ≥ 4.5:1 con su letra: blanca si el color llega a [minimoBlanco] contra blanco; si no, `#111111`. En claro
     * basta 3:1 (se oscurece un poco el botón); en oscuro 4.5, porque oscurecerlo lo apagaría contra el fondo.
     */
    fun boton(color: String, minimoBlanco: Double = 3.0): Pair<String, String> {
        val sobre = if (Contraste.razon(color, "#ffffff") >= minimoBlanco) "#ffffff" else "#111111"
        val seguro = if (Contraste.razon(color, sobre) >= 4.5) color else Contraste.asegurar(color, sobre, 4.5)
        return seguro to sobre
    }

    /** `deep` de la web en claro: `ensureContrast(mix(primary, #05060a, .35), #fff, 9)`. */
    fun profundo(primario: String): String =
        Contraste.asegurar(Contraste.mezcla(primario, "#05060a", 0.35), "#ffffff", 9.0)

    /** Anillo de foco: el acento si se ve (≥ 3:1) contra el fondo; si no, la tinta del texto. */
    fun foco(acento: String, fondo: String, texto: String): String =
        if (Contraste.razon(acento, fondo) >= 3.0) acento else texto
}
