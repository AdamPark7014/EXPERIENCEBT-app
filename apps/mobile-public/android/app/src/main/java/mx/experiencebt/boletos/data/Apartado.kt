package mx.experiencebt.boletos.data

import java.time.Duration
import java.time.Instant

/**
 * Lo que devuelve `POST /inventory/holds` (o `holds/best-available`) para una oferta: los ids del apartado, cuándo
 * vence (`expiresAt`) y, en zonas numeradas, los lugares que tocaron (`seats[]`).
 */
data class ApartadoOferta(val ids: List<String>, val expira: Instant?, val lugares: List<Lugar> = emptyList())

/** Un asiento apartado (`seats[]` de `holds/best-available`). */
data class Lugar(val seccion: String?, val fila: String?, val numero: String?)

/** «Sección B · Fila 4 · Asientos 11–12» (ronda 9 §2.2), sin Android. */
object Lugares {
    fun resumen(lugares: List<Lugar>): String? {
        if (lugares.isEmpty()) return null
        val grupos = lugares.groupBy { (it.seccion?.trim().orEmpty()) to (it.fila?.trim().orEmpty()) }
        return grupos.entries.joinToString("; ") { (llave, ls) ->
            val (seccion, fila) = llave
            val nums = ls.mapNotNull { it.numero?.trim()?.takeIf { n -> n.isNotEmpty() } }
            buildList {
                if (seccion.isNotEmpty()) add("Sección $seccion")
                if (fila.isNotEmpty()) add("Fila $fila")
                if (nums.isNotEmpty()) add((if (nums.size == 1) "Asiento " else "Asientos ") + numeros(nums))
            }.joinToString(" · ")
        }.takeIf { it.isNotBlank() }
    }

    /** «11–12» si son números seguidos; si no, «11, 14». */
    private fun numeros(nums: List<String>): String {
        val enteros = nums.map { it.toIntOrNull() }
        if (nums.size > 1 && enteros.all { it != null }) {
            val orden = enteros.filterNotNull().sorted()
            if (orden.zipWithNext().all { (a, b) -> b == a + 1 }) return "${orden.first()}–${orden.last()}"
            return orden.joinToString(", ")
        }
        return nums.joinToString(", ")
    }
}

/**
 * Apartado de una compra (ronda 9 §2.3): una línea por oferta (`offerId → holdIds`), la `sessionId` UUID de esta
 * compra (la que pide `DELETE /inventory/holds/:id?sessionId=`) y el vencimiento más próximo de sus apartados.
 */
data class Apartado(
    val lineas: Map<String, List<String>>,
    val sesion: String,
    val expira: Instant,
    /** Código de preventa (`saleCode`) con el que se apartó, o null. */
    val codigoVenta: String? = null,
    /** Lugares numerados que tocaron («Mejores lugares disponibles»); vacío en acceso general. */
    val lugares: List<Lugar> = emptyList(),
    /** Butacas que eligió la persona (ids del inventario); vacío si las eligió la API. */
    val elegidas: Set<String> = emptySet(),
) {
    val ids: List<String> get() = lineas.values.flatten()
    val cantidad: Int get() = ids.size

    /** Carrito que respalda: oferta → boletos. Sirve para reusar el apartado si se reabre la misma compra. */
    val carrito: Map<String, Int> get() = lineas.mapValues { it.value.size }.filterValues { it > 0 }
}

/** En qué punto va la cuenta del apartado. */
enum class FaseApartado {
    /** Más de 2 minutos. */
    VIGENTE,

    /** 2 minutos o menos: háptico y «Te quedan 2 minutos». */
    ULTIMOS,

    /** Ya venció: hoja «Se liberaron tus boletos». */
    VENCIDO,
}

/** Cuenta regresiva del apartado (ronda 9 §2.3), sin Android: se prueba en la JVM. */
object RelojApartado {
    /** Segundos antes del vencimiento en que se avisa («Te quedan 2 minutos»). */
    const val AVISO_S = 120L

    /** Lo que dura un apartado en la web (`HOLD_TTL_WEB_SECONDS` de la API) si la respuesta no trae `expiresAt`. */
    const val TTL_WEB_S = 900L

    /** Segundos que quedan, redondeados hacia arriba (14:32,4 se lee 14:33) y nunca negativos. */
    fun restantes(expira: Instant, ahora: Instant): Long {
        val ms = Duration.between(ahora, expira).toMillis()
        return if (ms <= 0) 0 else (ms + 999) / 1000
    }

    fun fase(restantes: Long): FaseApartado = when {
        restantes <= 0 -> FaseApartado.VENCIDO
        restantes <= AVISO_S -> FaseApartado.ULTIMOS
        else -> FaseApartado.VIGENTE
    }

    /** «14:32» (mono). Más de una hora no pasa con apartados de 15 min, pero se escribe «1:02:05». */
    fun reloj(segundos: Long): String {
        val s = segundos.coerceAtLeast(0)
        val h = s / 3600
        val m = (s % 3600) / 60
        val r = s % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, r) else "%d:%02d".format(m, r)
    }

    /** Texto de la barra superior: «Tus boletos están apartados» o, en los últimos 2 min, «Te quedan 2 minutos». */
    fun titulo(restantes: Long): String = when (fase(restantes)) {
        FaseApartado.ULTIMOS -> "Te quedan 2 minutos"
        FaseApartado.VENCIDO -> "Se liberaron tus boletos"
        FaseApartado.VIGENTE -> "Tus boletos están apartados"
    }

    /** Para el lector de pantalla: «Tus boletos están apartados. Quedan 14 minutos y 32 segundos.» */
    fun descripcion(restantes: Long): String {
        if (restantes <= 0) return "Se liberaron tus boletos."
        val m = restantes / 60
        val s = restantes % 60
        val partes = buildList {
            if (m > 0) add(if (m == 1L) "1 minuto" else "$m minutos")
            if (s > 0) add(if (s == 1L) "1 segundo" else "$s segundos")
        }
        return "Tus boletos están apartados. Quedan " + partes.joinToString(" y ") + "."
    }

    /**
     * Vencimiento de una compra con varias ofertas: el más próximo de sus apartados. Una API que no mande
     * `expiresAt` cae a [TTL_WEB_S] desde [ahora].
     */
    fun vencimiento(expiraciones: List<Instant?>, ahora: Instant): Instant =
        expiraciones.filterNotNull().minOrNull() ?: ahora.plusSeconds(TTL_WEB_S)
}
