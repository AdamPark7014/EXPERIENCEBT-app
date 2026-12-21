package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round

/** Punto en coordenadas del mapa (las mismas de `snapshotData`). */
data class Punto(val x: Double, val y: Double)

/** Rectángulo que encierra lo dibujado. */
data class Limites(val minX: Double, val minY: Double, val maxX: Double, val maxY: Double) {
    val ancho: Double get() = max(1.0, maxX - minX)
    val alto: Double get() = max(1.0, maxY - minY)

    fun con(p: Punto): Limites = Limites(min(minX, p.x), min(minY, p.y), max(maxX, p.x), max(maxY, p.y))

    /** El mismo rectángulo con un margen proporcional (que el contorno no quede pegado a la orilla). */
    fun conMargen(fraccion: Double): Limites {
        val mx = ancho * fraccion
        val my = alto * fraccion
        return Limites(minX - mx, minY - my, maxX + mx, maxY + my)
    }
}

/** Escenario (o cancha) del plano: `venue.stage` con `x, y` de la esquina, `width` y `depth` (por omisión 28 % del ancho). */
data class Escenario(val x: Double, val y: Double, val ancho: Double, val fondo: Double, val cancha: Boolean) {
    val centro: Punto get() = Punto(x + ancho / 2, y + fondo / 2)
}

enum class TipoZona { SENTADO, DE_PIE, MESAS }

/**
 * Zona vendible del mapa (puerto de `SaleZone` de `@boletera/shared`): una sección (o varios tramos) ligada a su
 * boleto por `Offer.zone === section.slug`.
 */
data class ZonaVenta(
    val zona: String,
    val ofertaId: String,
    val nombre: String,
    /** ARGB (0xFFRRGGBB) del color de la sección. */
    val color: Long,
    val tipo: TipoZona,
    val precio: Double,
    /** null cuando la API no manda el cupo. */
    val restantes: Int?,
    val agotada: Boolean,
    val centro: Punto,
    /** Un contorno por tramo (una zona en anillo tiene varios). */
    val contornos: List<List<Punto>>,
) {
    /** «Quedan 34» solo cuando quedan pocos (mismo corte que la web: 50). */
    val quedanPocos: Boolean get() = !agotada && restantes != null && restantes in 1..POCOS

    /** Tocar dentro de cualquiera de sus tramos. */
    fun contiene(p: Punto): Boolean = contornos.any { Geometria.dentro(p, it) }

    companion object {
        const val POCOS = 50
    }
}

/** El plano listo para pintar: zonas, escenario y el rectángulo que los encierra. */
data class MapaZonas(val zonas: List<ZonaVenta>, val escenario: Escenario?, val limites: Limites) {
    /** La zona bajo un punto del mapa; si dos se enciman, la de contorno más chico (la que se ve encima). */
    fun zonaEn(p: Punto): ZonaVenta? =
        zonas.filter { it.contiene(p) }.minByOrNull { z -> z.contornos.sumOf { Geometria.area(it) } }

    /** Lista bajo el plano: disponibles primero, luego por precio de mayor a menor. */
    val lista: List<ZonaVenta> get() = zonas.sortedWith(compareBy<ZonaVenta> { it.agotada }.thenByDescending { it.precio })
}

/** Geometría pura del plano (sin Android): envolvente, punto en polígono, área. */
object Geometria {
    /** Envolvente convexa (cadena monótona), antihoraria; igual que `convexHull` de la web. */
    fun envolvente(puntos: List<Punto>): List<Punto> {
        val pts = puntos.distinct().sortedWith(compareBy<Punto> { it.x }.thenBy { it.y })
        if (pts.size < 3) return pts
        fun cruz(o: Punto, a: Punto, b: Punto) = (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
        val abajo = ArrayList<Punto>()
        for (p in pts) {
            while (abajo.size >= 2 && cruz(abajo[abajo.size - 2], abajo[abajo.size - 1], p) <= 0) abajo.removeAt(abajo.size - 1)
            abajo.add(p)
        }
        val arriba = ArrayList<Punto>()
        for (i in pts.indices.reversed()) {
            val p = pts[i]
            while (arriba.size >= 2 && cruz(arriba[arriba.size - 2], arriba[arriba.size - 1], p) <= 0) arriba.removeAt(arriba.size - 1)
            arriba.add(p)
        }
        abajo.removeAt(abajo.size - 1)
        arriba.removeAt(arriba.size - 1)
        return abajo + arriba
    }

    /** Punto dentro del polígono (rayo par-impar). Con menos de 3 puntos, nunca. */
    fun dentro(p: Punto, poligono: List<Punto>): Boolean {
        if (poligono.size < 3) return false
        var dentro = false
        var j = poligono.size - 1
        for (i in poligono.indices) {
            val a = poligono[i]
            val b = poligono[j]
            if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) dentro = !dentro
            j = i
        }
        return dentro
    }

    fun area(poligono: List<Punto>): Double {
        if (poligono.size < 3) return 0.0
        var s = 0.0
        for (i in poligono.indices) {
            val a = poligono[i]
            val b = poligono[(i + 1) % poligono.size]
            s += a.x * b.y - b.x * a.y
        }
        return kotlin.math.abs(s) / 2
    }
}

/**
 * Cómo se ve el plano en pantalla: escala y desplazamiento (pantalla = mapa × escala + d). [ajustar] centra el plano
 * en el lienzo; [gesto] aplica pellizco y arrastre alrededor del centro de los dedos.
 */
data class Encuadre(val escala: Double, val dx: Double, val dy: Double) {
    fun aPantalla(p: Punto): Punto = Punto(p.x * escala + dx, p.y * escala + dy)
    fun aMapa(x: Double, y: Double): Punto = Punto((x - dx) / escala, (y - dy) / escala)

    /** Encuadre base con el zoom del usuario ([zoom]) y su arrastre ([panX], [panY]) en pixeles. */
    fun con(zoom: Double, panX: Double, panY: Double): Encuadre = Encuadre(escala * zoom, dx * zoom + panX, dy * zoom + panY)

    /** Cuánto hay que mover para que el plano no se pierda fuera de la vista: lleno si es más grande, dentro si cabe. */
    fun sujetar(l: Limites, ancho: Double, alto: Double): Pair<Double, Double> {
        val a = aPantalla(Punto(l.minX, l.minY))
        fun eje(ini: Double, tam: Double, vista: Double) =
            (if (tam >= vista) ini.coerceIn(vista - tam, 0.0) else (vista - tam) / 2) - ini
        return eje(a.x, l.ancho * escala, ancho) to eje(a.y, l.alto * escala, alto)
    }

    companion object {
        const val ZOOM_MIN = 1.0

        /** Con cuánto zoom abre un plano de lugares: que quepan en el dedo ([minimo]) sin dejar de llenar el alto. */
        fun zoomInicial(l: Limites, paso: Double, ancho: Double, alto: Double, minimo: Double): Double {
            val e = ajustar(l, ancho, alto).escala
            return minOf(minimo / (paso * e), alto / (l.alto * e), ZOOM_MAX).coerceAtLeast(ZOOM_MIN)
        }
        const val ZOOM_MAX = 6.0

        fun ajustar(l: Limites, ancho: Double, alto: Double): Encuadre {
            val e = min(ancho / l.ancho, alto / l.alto).takeIf { it.isFinite() && it > 0 } ?: 1.0
            val dx = (ancho - l.ancho * e) / 2 - l.minX * e
            val dy = (alto - l.alto * e) / 2 - l.minY * e
            return Encuadre(e, dx, dy)
        }

        /**
         * Pellizco y arrastre: el punto bajo los dedos ([cx], [cy]) se queda quieto al hacer zoom. Devuelve
         * (zoom, panX, panY) nuevos; el zoom se queda entre [ZOOM_MIN] y [ZOOM_MAX] y en 1× no hay arrastre.
         */
        fun gesto(
            zoom: Double, panX: Double, panY: Double,
            cx: Double, cy: Double, factor: Double, movX: Double, movY: Double,
        ): Triple<Double, Double, Double> {
            val nuevo = (zoom * factor).coerceIn(ZOOM_MIN, ZOOM_MAX)
            if (nuevo <= ZOOM_MIN + 1e-6) return Triple(ZOOM_MIN, 0.0, 0.0)
            val r = nuevo / zoom
            val px = cx - (cx - panX) * r + movX
            val py = cy - (cy - panY) * r + movY
            return Triple(nuevo, px, py)
        }
    }
}

/** Lee `GET /inventory/:eventId/map` (el `snapshotData` publicado) y lo liga a las ofertas del evento. */
object LectorMapa {

    /** Llave normalizada (`normalizeZoneKey` de la web): minúsculas, sin acentos, guiones. */
    fun normalizar(valor: String): String =
        Normalizer.normalize(valor.trim().lowercase(), Normalizer.Form.NFD)
            .replace(Regex("\\p{M}+"), "")
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')

    /** Una zona partida en tramos repite el `slug` con `~2`, `~3`…: todos llevan al mismo boleto. */
    fun llaveSeccion(slug: String): String = slug.replace(Regex("~\\d+$"), "")

    /** Boleto de una sección: primero `zone == slug`, luego por nombre normalizado (`offerForSection`). */
    fun ofertaDe(slug: String, nombre: String, ofertas: List<Oferta>): Oferta? {
        val llave = llaveSeccion(slug)
        ofertas.firstOrNull { it.zona == llave }?.let { return it }
        val s = normalizar(llave)
        val n = normalizar(nombre)
        return ofertas.firstOrNull { o ->
            val z = normalizar(o.zona)
            val on = normalizar(o.nombre)
            z == s || z == n || (on.isNotEmpty() && (on == n || on == s))
        }
    }

    /** «#3b82f6», «#38f» o «#ff3b82f6» → ARGB. Otro formato: gris neutro. */
    fun color(texto: String?): Long {
        val h = texto?.trim()?.removePrefix("#").orEmpty()
        val hex = when (h.length) {
            3 -> h.map { "$it$it" }.joinToString("")
            6 -> h
            8 -> return h.toLongOrNull(16) ?: GRIS
            else -> return GRIS
        }
        return hex.toLongOrNull(16)?.let { 0xFF000000L or it } ?: GRIS
    }

    private const val GRIS = 0xFF9AA2ADL

    private fun puntos(arr: JSONArray?): List<Punto> {
        if (arr == null) return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val p = arr.optJSONArray(i) ?: return@mapNotNull null
            val x = p.optDouble(0, Double.NaN)
            val y = p.optDouble(1, Double.NaN)
            if (x.isFinite() && y.isFinite()) Punto(x, y) else null
        }
    }

    private fun tipo(asientos: JSONArray): TipoZona {
        if (asientos.length() == 0) return TipoZona.DE_PIE
        val s = asientos.optJSONObject(0) ?: return TipoZona.SENTADO
        val meta = s.optJSONObject("metadata")
        if (meta?.optBoolean("standing", false) == true || s.optString("row") == "GA") return TipoZona.DE_PIE
        if (meta != null && meta.opt("table") is String) return TipoZona.MESAS
        return TipoZona.SENTADO
    }

    /**
     * Zonas vendibles (`readSeatMap` + `saleZonesFromMap`). Devuelve null si el mapa no sirve o si ninguna sección
     * está ligada a un boleto: entonces la compra cae a la lista de ofertas.
     */
    fun leer(raw: JSONObject?, ofertas: List<Oferta>): MapaZonas? {
        val secciones = raw?.optJSONArray("sections") ?: return null
        data class Acum(val oferta: Oferta, val nombre: String, val color: Long, val tipo: TipoZona, val pts: MutableList<Punto>, val contornos: MutableList<List<Punto>>)
        val porOferta = LinkedHashMap<String, Acum>()
        for (i in 0 until secciones.length()) {
            val s = secciones.optJSONObject(i) ?: continue
            val slug = s.optString("slug")
            if (slug.isBlank()) continue
            val asientos = s.optJSONArray("seats") ?: continue
            val forma = puntos(s.optJSONObject("shape")?.optJSONArray("points"))
            val deAsientos = (0 until asientos.length()).mapNotNull { j ->
                val a = asientos.optJSONObject(j) ?: return@mapNotNull null
                val x = a.optDouble("x", Double.NaN)
                val y = a.optDouble("y", Double.NaN)
                if (x.isFinite() && y.isFinite()) Punto(x, y) else null
            }
            // `readSeatMap`: una sección sin asientos ni contorno de 3 puntos no se dibuja.
            if (deAsientos.isEmpty() && forma.size < 3) continue
            val nombre = s.optString("name").ifBlank { slug }
            val oferta = ofertaDe(slug, nombre, ofertas) ?: continue
            val pts = deAsientos.ifEmpty { forma }
            val contorno = if (forma.size >= 3 && deAsientos.isEmpty()) forma else Geometria.envolvente(pts)
            val previo = porOferta[oferta.id]
            if (previo != null) {
                previo.pts.addAll(pts)
                previo.contornos.add(contorno)
                continue
            }
            porOferta[oferta.id] = Acum(
                oferta, oferta.nombre.trim().ifEmpty { nombre }, color(s.optString("color")), tipo(asientos),
                pts.toMutableList(), mutableListOf(contorno),
            )
        }
        if (porOferta.isEmpty()) return null
        val zonas = porOferta.values.map { a ->
            val cx = a.pts.sumOf { it.x } / max(1, a.pts.size)
            val cy = a.pts.sumOf { it.y } / max(1, a.pts.size)
            val o = a.oferta
            val restantes = o.restantes.coerceAtLeast(0)
            ZonaVenta(
                zona = o.zona, ofertaId = o.id, nombre = a.nombre, color = a.color, tipo = a.tipo, precio = o.precio,
                restantes = restantes, agotada = !o.disponible || restantes == 0,
                centro = Punto(round(cx * 10) / 10, round(cy * 10) / 10), contornos = a.contornos,
            )
        }
        val escenario = raw.optJSONObject("venue")?.optJSONObject("stage")?.let { st ->
            val ancho = st.optDouble("width", Double.NaN)
            val x = st.optDouble("x", Double.NaN)
            val y = st.optDouble("y", Double.NaN)
            if (!ancho.isFinite() || !x.isFinite() || !y.isFinite() || ancho <= 0) null
            else Escenario(x, y, ancho, st.optDouble("depth", ancho * 0.28).takeIf { it.isFinite() && it > 0 } ?: ancho * 0.28, st.optString("kind") == "field")
        }
        var l: Limites? = null
        fun suma(p: Punto) { l = l?.con(p) ?: Limites(p.x, p.y, p.x, p.y) }
        zonas.forEach { z -> z.contornos.forEach { c -> c.forEach(::suma) } }
        escenario?.let { suma(Punto(it.x, it.y)); suma(Punto(it.x + it.ancho, it.y + it.fondo)) }
        val limites = (l ?: return null).conMargen(0.04)
        return MapaZonas(zonas, escenario, limites)
    }
}
