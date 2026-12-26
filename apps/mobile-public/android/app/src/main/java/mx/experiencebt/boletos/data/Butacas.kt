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
    /** «D 25». */
    val corto: String get() = if (fila.isBlank()) "lugar $numero" else "$fila $numero"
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

    /**
     * Los [n] mejores lugares libres y juntos: cerca del escenario ([foco]) y de frente. Los puntos llegan con el escenario
     * arriba. Si no hay [n] seguidos en una fila, los más cercanos al mejor lugar.
     */
    fun mejores(butacas: List<Butaca>, n: Int, foco: Punto?): List<Butaca> = elegir(butacas, n, foco, null)

    /** El grupo de [n] juntos que incluye a [tocada]: tocar un lugar mueve ahí a todos. */
    fun mejoresCon(butacas: List<Butaca>, tocada: Butaca, n: Int, foco: Punto?): List<Butaca> = elegir(butacas, n, foco, tocada)

    private fun elegir(butacas: List<Butaca>, n: Int, foco: Punto?, tocada: Butaca?): List<Butaca> {
        val libres = butacas.filter { it.libre }
        if (n <= 0 || libres.isEmpty()) return emptyList()
        val f = foco ?: Punto(butacas.sumOf { it.punto.x } / butacas.size, butacas.minOf { it.punto.y } - separacion(butacas) * 8)
        fun costo(l: List<Butaca>): Double {
            val dx = l.sumOf { it.punto.x } / l.size - f.x
            val dy = l.sumOf { it.punto.y } / l.size - f.y
            val d = kotlin.math.hypot(dx, dy).coerceAtLeast(0.001)
            // De lado se ve peor que de frente; detrás del escenario, mucho peor.
            return d * (1 + 0.8 * kotlin.math.abs(dx) / d) * if (dy < 0) 3 else 1
        }
        val juntos = grupos(butacas, n).filter { g -> tocada == null || g.any { it.id == tocada.id } }.minByOrNull(::costo)
        if (juntos != null) return juntos
        val base = tocada?.takeIf { it.libre } ?: libres.minBy { costo(listOf(it)) }
        return libres.sortedBy { distancia2(it.punto, base.punto) }.take(n)
    }

    /** Cada tramo de [n] lugares libres seguidos en una fila, sin pasillo ni ocupado en medio. */
    private fun grupos(butacas: List<Butaca>, n: Int): List<List<Butaca>> {
        val paso = separacion(butacas)
        val junto = paso * paso * 3.24
        // La misma letra se repite en otros tramos y las filas pueden ir en curva: se sigue la fila de vecino en vecino.
        return butacas.groupBy { if (it.fila.isBlank()) "y" + kotlin.math.round(it.punto.y / paso) else it.fila.trim().uppercase() }.values.flatMap { fila ->
            val vecinos = fila.associate { a -> a.id to fila.filter { it.id != a.id && distancia2(it.punto, a.punto) <= junto } }
            val vistos = HashSet<String>()
            fila.sortedBy { vecinos.getValue(it.id).size }.flatMap { inicio ->
                val tramo = ArrayList<Butaca>()
                var x: Butaca? = inicio.takeIf { it.id !in vistos }
                while (x != null) {
                    vistos += x.id
                    tramo += x
                    x = vecinos.getValue(x.id).filter { it.id !in vistos }.minByOrNull { distancia2(it.punto, tramo.last().punto) }
                }
                tramo.windowed(n).filter { g -> g.all { it.libre } }
            }
        }
    }

    /** «VIP, fila D, 25 y 26»: la parte de los lugares; de varias filas, «D 25, E 3». */
    fun frase(butacas: List<Butaca>): String {
        val orden = butacas.sortedWith(compareBy<Butaca> { it.fila }.thenBy { it.numero.toIntOrNull() ?: 0 })
        val fila = orden.firstOrNull()?.fila.orEmpty()
        return if (fila.isNotBlank() && orden.all { it.fila == fila }) "fila $fila, ${enLista(orden.map { it.numero })}"
        else enLista(orden.map { it.corto })
    }

    /** «25, 26 y 27». */
    fun enLista(t: List<String>): String = if (t.size < 2) t.firstOrNull().orEmpty() else t.dropLast(1).joinToString(", ") + " y " + t.last()

    private fun distancia2(a: Punto, b: Punto): Double = (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)
}
