package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject

/** Una butaca que se puede elegir: [id] es la del inventario (la que se aparta); [mapaId], la del dibujo y el 3D. */
data class Butaca(
    val id: String,
    val mapaId: String,
    val fila: String,
    val numero: String,
    val punto: Punto,
    val libre: Boolean,
) {
    /** «Fila A · 12». */
    val nombre: String get() = if (fila.isBlank()) "Lugar $numero" else "Fila $fila · $numero"
}

/** Un boleto de `GET /inventory/:eventId/availability`. */
data class BoletoLugar(val ofertaId: String, val asientoId: String?, val fila: String?, val numero: String?, val libre: Boolean)

/** Liga las butacas dibujadas con los boletos del inventario (sin Android: se prueba en la JVM). */
object LectorButacas {

    fun boletos(raw: JSONObject): List<BoletoLugar> {
        val arr = raw.optJSONArray("tickets") ?: JSONArray()
        return (0 until arr.length()).mapNotNull { i ->
            val t = arr.optJSONObject(i) ?: return@mapNotNull null
            BoletoLugar(
                t.optString("offerId"), texto(t, "seatId"), texto(t, "row"), texto(t, "seatNumber"),
                t.optString("status") == "AVAILABLE",
            )
        }
    }

    /**
     * Butacas de la zona de [ofertaId]. Vacío si sus boletos no están numerados: esa zona se vende por cantidad y no
     * se ofrece elegir. Una butaca dibujada sin boleto no se puede vender y sale ocupada.
     */
    fun leer(mapa: JSONObject?, ofertas: List<Oferta>, ofertaId: String, boletos: List<BoletoLugar>): List<Butaca> {
        val suyos = boletos.filter { it.ofertaId == ofertaId && it.asientoId != null }
        if (suyos.isEmpty()) return emptyList()
        val porId = suyos.associateBy { it.asientoId }
        val porLugar = suyos.associateBy { llave(it.fila, it.numero) }
        val res = ArrayList<Butaca>()
        var ligadas = 0
        val secciones = mapa?.optJSONArray("sections") ?: return emptyList()
        for (i in 0 until secciones.length()) {
            val s = secciones.optJSONObject(i) ?: continue
            if (LectorMapa.ofertaDe(s.optString("slug"), s.optString("name"), ofertas)?.id != ofertaId) continue
            val asientos = s.optJSONArray("seats") ?: continue
            for (j in 0 until asientos.length()) {
                val a = asientos.optJSONObject(j) ?: continue
                val x = a.optDouble("x", Double.NaN)
                val y = a.optDouble("y", Double.NaN)
                if (!x.isFinite() || !y.isFinite()) continue
                val mapaId = a.optString("id")
                val fila = texto(a, "row").orEmpty()
                val numero = numero(a)
                val b = porId[mapaId] ?: porLugar[llave(fila, numero)]
                if (b != null) ligadas++
                res += Butaca(b?.asientoId ?: mapaId, mapaId, fila, numero, Punto(x, y), b?.libre == true)
            }
        }
        return if (ligadas == 0) emptyList() else res
    }

    /** «A-12» → «12»; si el dibujo trae `number`, ese. */
    private fun numero(a: JSONObject): String =
        texto(a, "number") ?: a.optString("label").substringAfterLast('-').trim()

    private fun llave(fila: String?, numero: String?) = "${fila?.trim()?.uppercase().orEmpty()}|${numero?.trim()?.uppercase().orEmpty()}"

    private fun texto(o: JSONObject, k: String): String? = if (o.isNull(k)) null else o.optString(k).takeIf { it.isNotBlank() }

    /** La butaca bajo el dedo: la más cercana dentro de [radio] (unidades del mapa). */
    fun cercana(butacas: List<Butaca>, p: Punto, radio: Double): Butaca? =
        butacas.minByOrNull { distancia2(it.punto, p) }?.takeIf { distancia2(it.punto, p) <= radio * radio }

    /** Separación típica entre lugares vecinos: con ella se decide el tamaño del punto y si hay que acercarse. */
    fun separacion(butacas: List<Butaca>): Double {
        if (butacas.size < 2) return 1.0
        val muestra = butacas.filterIndexed { i, _ -> i % (butacas.size / 40 + 1) == 0 }
        val ds = muestra.map { a -> butacas.filter { it !== a }.minOf { distancia2(it.punto, a.punto) } }.sorted()
        return kotlin.math.sqrt(ds[ds.size / 2]).coerceAtLeast(0.001)
    }

    private fun distancia2(a: Punto, b: Punto): Double = (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)
}
