package mx.experiencebt.boletos.data.cliente

import mx.experiencebt.boletos.ui.theme.Marca
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale

/** Fila de la cartelera (`GET /discovery/events`, por Host): lo que pinta la tarjeta de un evento. */
data class EventoResumen(
    val id: String,
    val slug: String,
    val titulo: String,
    val descripcion: String?,
    /** `bannerImage` > `image`; ya absoluta contra el host. */
    val imagen: String?,
    /** `image` (cartel vertical) si existe; si no, la del banner. */
    val cartel: String?,
    /** `posterAspect` («4:5», «2:3», «1:1»…) → ancho/alto; 0.8 por omisión. */
    val proporcion: Float,
    val inicia: Instant?,
    val termina: Instant?,
    val estado: String,
    val venta: VentaResumen,
    val categoria: String?,
    val moneda: String,
    val precioMin: Double?,
    val sede: String?,
    val ciudad: String?,
    val organizacion: String?,
    /** Suma de `remainingQuantity` de las ofertas; null si no vienen ofertas. */
    val restantes: Int?,
    val host: String,
    /** Dueño del evento en la app ExperienceBT (`tenant`); null en la app de un cliente. */
    val cliente: ClienteEvento? = null,
    /** `timezone` del evento («America/Cancun»): sus fechas se dicen en la hora de su ciudad. */
    val zona: String? = null,
) {
    val reloj: FechasEn get() = Fechas.en(zona)

    /** «sáb 25 abr · Auditorio Metropolitano». */
    val renglon: String get() = listOfNotNull(inicia?.let { reloj.diaCorto(it) }, sede?.takeIf { it.isNotBlank() }).joinToString(" · ")
}

/** Cliente de un evento de la cartelera general: dónde se compra y con qué marca. */
data class ClienteEvento(val host: String, val slug: String, val nombre: String, val logoUrl: String?, val marca: Marca?)

data class VentaResumen(
    val estado: String,
    val puedeComprar: Boolean,
    /** `sale.message`: el aviso del promotor manda sobre el texto de la pastilla. */
    val mensaje: String?,
    val siguienteCambio: Instant?,
    val cuentaRegresiva: Instant?,
    val requiereCodigo: Boolean,
    /** Cuándo abre la venta, si aún no abre y se sabe. */
    val abre: Instant? = null,
)

data class Facetas(val ciudades: List<Pair<String, Int>>, val categorias: List<Pair<String, Int>>)

enum class TonoVenta { Exito, Acento, Neutro, Error }

/** Pastilla de venta de una tarjeta o detalle (ronda 9 §1.3). Null = no se enseña (PAST). */
data class PastillaVenta(val texto: String, val tono: TonoVenta)

object Cartelera {
    /** Categorías de la API en es-MX, en el orden de los chips. */
    val CATEGORIAS: Map<String, String> = linkedMapOf(
        "MUSIC" to "Conciertos",
        "SPORTS" to "Deportes",
        "THEATER" to "Teatro",
        "COMEDY" to "Comedia",
        "STANDUP" to "Stand-up",
        "CONFERENCE" to "Conferencias",
        "WORKSHOP" to "Talleres",
        "FESTIVAL" to "Festivales",
        "FAMILY" to "Familiar",
        "CINEMA" to "Cine",
        "OTHER" to "Más",
    )

    /** Boletos que quedan por debajo de esto → «Últimos boletos» (la API no da el aforo; ver ronda 9 §1.3). */
    const val ULTIMOS = 20

    fun categoria(clave: String?): String? = clave?.uppercase()?.let { CATEGORIAS[it] }

    /**
     * Inicio del cliente (ronda 9 §1.3): la bandera `app.inicio` manda (`evento` | `cartelera`); si no, por conteo
     * de la cartelera: 1 evento → el héroe de ese evento (como la Feria hoy), 2 o más → cartelera. Sin cartelera
     * conocida (primer arranque sin red), el evento de la ficha.
     */
    fun esCartelera(bandera: String?, eventos: List<EventoResumen>?): Boolean = when (bandera) {
        "cartelera" -> true
        "evento" -> false
        else -> (eventos?.size ?: 0) >= 2
    }

    fun pastilla(v: VentaResumen, restantes: Int?, reloj: FechasEn = Fechas): PastillaVenta? {
        val estado = v.estado.uppercase()
        if (estado == "PAST") return null
        val base = when (estado) {
            "ON_SALE" -> PastillaVenta("A la venta", TonoVenta.Exito)
            "PRESALE" -> PastillaVenta("Preventa", TonoVenta.Acento)
            "ANNOUNCED", "DRAFT" -> PastillaVenta(v.abre?.let { "Venta el " + reloj.diaMes(it) } ?: "Muy pronto", TonoVenta.Neutro)
            "PAUSED" -> PastillaVenta("Venta en pausa", TonoVenta.Neutro)
            "CLOSED" -> PastillaVenta("Venta cerrada", TonoVenta.Neutro)
            "CANCELLED" -> PastillaVenta("Cancelado", TonoVenta.Error)
            else -> if (v.puedeComprar) PastillaVenta("A la venta", TonoVenta.Exito) else PastillaVenta("Muy pronto", TonoVenta.Neutro)
        }
        val mensaje = v.mensaje?.trim()?.takeIf { it.isNotEmpty() }
        if (mensaje != null) return base.copy(texto = PaginaTienda.palabras(mensaje, 5))
        if (v.puedeComprar && restantes != null && restantes in 1..ULTIMOS) return PastillaVenta("Últimos boletos", TonoVenta.Acento)
        if (v.puedeComprar && restantes == 0) return PastillaVenta("Agotado", TonoVenta.Neutro)
        return base
    }

    fun leerEventos(arr: JSONArray, host: String): List<EventoResumen> =
        (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.let { o -> runCatching { leerEvento(o, host) }.getOrNull() } }

    /** `tenant` de `/marketplace/events`. */
    private fun leerCliente(t: JSONObject): ClienteEvento? {
        val host = t.texto("host").lowercase().takeIf { it.isNotBlank() } ?: return null
        val b = t.optJSONObject("brand")
        return ClienteEvento(
            host = host, slug = t.texto("slug"), nombre = t.texto("name"), logoUrl = absoluta(t.texto("logoUrl"), host),
            marca = b?.texto("primary")?.takeIf { it.isNotBlank() }?.let { p ->
                Marca(p, b.texto("secondary").ifBlank { p }, b.texto("accent").takeIf { it.isNotBlank() })
            },
        )
    }

    /** Categorías con cuántos eventos hay de cada una, de la más llena a la más vacía. */
    fun facetasDe(eventos: List<EventoResumen>): Facetas {
        fun contar(claves: List<String>) = claves.groupingBy { it }.eachCount().toList().sortedByDescending { it.second }
        return Facetas(contar(eventos.mapNotNull { it.ciudad }), contar(eventos.mapNotNull { it.categoria?.uppercase() }.filter { it in CATEGORIAS }))
    }

    /** [hostApp] es el host que contestó; en la cartelera general cada fila trae el de su cliente. */
    fun leerEvento(o: JSONObject, hostApp: String): EventoResumen {
        val cliente = o.optJSONObject("tenant")?.let { leerCliente(it) }
        val host = cliente?.host ?: hostApp
        val venta = o.optJSONObject("sale") ?: JSONObject()
        val ofertas = o.optJSONArray("offers")
        val restantes = ofertas?.let { a -> (0 until a.length()).sumOf { a.optJSONObject(it)?.optInt("remainingQuantity", 0) ?: 0 } }
        val banner = absoluta(o.texto("bannerImage"), host)
        val imagen = absoluta(o.texto("image"), host)
        val sede = o.optJSONObject("venue")
        return EventoResumen(
            id = o.getString("id"),
            slug = o.getString("slug"),
            titulo = o.getString("title"),
            descripcion = o.texto("description").takeIf { it.isNotBlank() },
            imagen = banner ?: imagen,
            cartel = imagen ?: banner,
            proporcion = proporcion(o.texto("posterAspect")),
            zona = o.texto("timezone").takeIf { it.isNotBlank() },
            inicia = instante(o, "startsAt"),
            termina = instante(o, "endsAt"),
            estado = o.texto("status"),
            venta = leerVenta(venta).let { it.copy(abre = apertura(it.estado, instante(o, "salesStartAt"), it.siguienteCambio)) },
            categoria = o.texto("category").takeIf { it.isNotBlank() },
            moneda = o.texto("currency").ifBlank { "MXN" },
            precioMin = o.texto("minPrice").toDoubleOrNull(),
            sede = sede?.texto("name")?.takeIf { it.isNotBlank() },
            ciudad = sede?.texto("city")?.takeIf { it.isNotBlank() },
            organizacion = o.optJSONObject("organization")?.texto("name")?.takeIf { it.isNotBlank() },
            restantes = restantes,
            host = host,
            cliente = cliente,
        )
    }

    /** Cuándo abre una venta que aún no abre: la fecha del evento o, si no viene, su próximo cambio. Null si ya pasó. */
    fun apertura(estado: String, ventaInicia: Instant?, siguienteCambio: Instant?, ahora: Instant = Instant.now()): Instant? =
        (ventaInicia ?: siguienteCambio).takeIf { estado.uppercase() in POR_ABRIR }?.takeIf { it.isAfter(ahora) }

    private val POR_ABRIR = setOf("ANNOUNCED", "PRESALE", "DRAFT")

    fun leerVenta(v: JSONObject): VentaResumen = VentaResumen(
        estado = v.texto("state"),
        puedeComprar = v.optBoolean("canPurchase", false),
        mensaje = v.texto("message").takeIf { it.isNotBlank() },
        siguienteCambio = instante(v, "nextChangeAt"),
        cuentaRegresiva = instante(v, "countdownTo"),
        requiereCodigo = v.optBoolean("requiresCode", false),
    )

    fun leerFacetas(o: JSONObject): Facetas = Facetas(
        ciudades = o.lista("cities").map { it.texto("name") to it.optInt("count") }.filter { it.first.isNotBlank() && it.second > 0 },
        categorias = o.lista("categories").map { it.texto("key").uppercase() to it.optInt("count") }
            .filter { it.second > 0 && it.first in CATEGORIAS },
    )

    /**
     * «Para ti» (ronda 9 §3.5): la cartelera cargada ordenada por lo que el comprador ya mostró que le gusta, sin
     * IA ni red. Señales, todas de este teléfono: eventos guardados ([guardados], llaves `host|slug`) y eventos de su
     * cartera ([comprados], mismas llaves). De cada uno se toman su categoría y su organizador; un evento suma 2 por
     * categoría y 3 por organizador (o host) que coincidan. Fuera: lo ya guardado o comprado, lo que ya pasó o se
     * canceló. Con menos de [minimo] eventos con señal no hay sección (mejor nada que una fila de relleno).
     */
    fun paraTi(
        eventos: List<EventoResumen>,
        guardados: Set<String>,
        comprados: Set<String>,
        limite: Int = 8,
        minimo: Int = 2,
    ): List<EventoResumen> {
        fun llave(e: EventoResumen) = e.host.lowercase() + "|" + e.slug
        val conocidos = guardados + comprados
        val semillas = eventos.filter { llave(it) in conocidos }
        if (semillas.isEmpty()) return emptyList()
        val categorias = semillas.mapNotNull { it.categoria?.uppercase() }.toSet()
        val organizadores = semillas.map { (it.organizacion ?: it.host).lowercase() }.toSet()
        // Con un solo organizador en toda la cartelera (un cliente) el organizador no distingue nada.
        val variosOrganizadores = eventos.map { (it.organizacion ?: it.host).lowercase() }.toSet().size > 1
        val puntuados = eventos.asSequence()
            .filter { llave(it) !in conocidos }
            .filter { it.venta.estado.uppercase() !in setOf("PAST", "CANCELLED") && it.estado.uppercase() != "CANCELLED" }
            .map { e ->
                var puntos = 0
                if (e.categoria?.uppercase() in categorias) puntos += 2
                if (variosOrganizadores && (e.organizacion ?: e.host).lowercase() in organizadores) puntos += 3
                e to puntos
            }
            .filter { it.second > 0 }
            .toList()
        if (puntuados.size < minimo) return emptyList()
        // Empate: lo que se puede comprar ya, luego lo más próximo; el orden de la API decide al final.
        return puntuados
            .withIndex()
            .sortedWith(
                compareByDescending<IndexedValue<Pair<EventoResumen, Int>>> { it.value.second }
                    .thenByDescending { it.value.first.venta.puedeComprar }
                    .thenBy { it.value.first.inicia ?: Instant.MAX }
                    .thenBy { it.index },
            )
            .map { it.value.first }
            .take(limite)
    }

    /** Página siguiente: sin `nextCursor` en la API, si llegaron [limite] filas se pide otra con `cursor = última.id`. */
    fun cursorSiguiente(pagina: List<EventoResumen>, limite: Int): String? =
        if (pagina.size >= limite) pagina.lastOrNull()?.id else null

    /** «4:5» → 0.8. */
    fun proporcion(texto: String): Float {
        val p = texto.split(':', '/', 'x')
        val a = p.getOrNull(0)?.trim()?.toFloatOrNull()
        val b = p.getOrNull(1)?.trim()?.toFloatOrNull()
        return if (a != null && b != null && a > 0 && b > 0) (a / b).coerceIn(0.5f, 1.8f) else 0.8f
    }

    /** URL relativa (`/api/v1/tenant/assets/…`) → absoluta contra el host. `res:` (copia empaquetada) se queda. */
    fun absoluta(url: String?, host: String): String? {
        val u = url?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        return when {
            u.startsWith("https://") || u.startsWith("res:") -> u
            u.startsWith("http://") -> "https://" + u.removePrefix("http://")
            u.startsWith("//") -> "https:$u"
            u.startsWith("/") -> "https://$host$u"
            else -> "https://$host/$u"
        }
    }

    private fun instante(o: JSONObject, key: String): Instant? =
        o.texto(key).takeIf { it.isNotBlank() }?.let { runCatching { Instant.parse(it) }.getOrNull() }
}

/** Las fechas de un evento sin zona conocida se dicen en la hora del centro de México. */
object Fechas : FechasEn(ZoneId.of("America/Mexico_City")) {
    private val otras = java.util.concurrent.ConcurrentHashMap<String, FechasEn>()

    /** Las fechas en la hora de la ciudad del evento; una zona vacía o que no existe cae al centro de México. */
    fun en(zona: String?): FechasEn {
        if (zona.isNullOrBlank() || zona == ZONA.id) return this
        return otras.getOrPut(zona) { runCatching { ZoneId.of(zona) }.getOrNull()?.let(::FechasEn) ?: this }
    }
}

/** Fechas en la hora de una ciudad, con meses cortos fijos (no dependen del idioma ni de la zona del teléfono). */
open class FechasEn(val ZONA: ZoneId) {
    /**
     * Día en que «cuenta» un instante: lo que termina de madrugada (antes de las 6:00) es de la noche anterior.
     * La Feria cierra el 10 may a las 2:00 y su último día es el 9.
     */
    fun diaDe(i: Instant, esFin: Boolean = false): LocalDate {
        val z = i.atZone(ZONA)
        return if (esFin && z.hour < 6) z.toLocalDate().minusDays(1) else z.toLocalDate()
    }

    /** «22 abr – 9 may 2027» · «25 abr 2027» · «28 dic 2026 – 2 ene 2027». */
    fun rango(inicia: Instant?, termina: Instant?): String {
        val a = inicia?.let { diaDe(it) } ?: return ""
        val b = termina?.let { diaDe(it, esFin = true) }?.takeIf { !it.isBefore(a) } ?: a
        fun dm(d: LocalDate) = "${d.dayOfMonth} ${MESES[d.monthValue - 1]}"
        return when {
            a == b -> "${dm(a)} ${a.year}"
            a.year == b.year -> "${dm(a)} – ${dm(b)} ${b.year}"
            else -> "${dm(a)} ${a.year} – ${dm(b)} ${b.year}"
        }
    }

    /** «sáb 25 abr». */
    fun diaCorto(i: Instant): String {
        val d = i.atZone(ZONA)
        return "${DIAS[d.dayOfWeek.value - 1]} ${d.dayOfMonth} ${MESES[d.monthValue - 1]}"
    }

    /** «15 ene». */
    fun diaMes(i: Instant): String {
        val d = i.atZone(ZONA)
        return "${d.dayOfMonth} ${MESES[d.monthValue - 1]}"
    }

    /** «sáb 25 abr 2027 · 20:30». */
    fun diaYHora(i: Instant): String {
        val d: ZonedDateTime = i.atZone(ZONA)
        return "${diaCorto(i)} ${d.year} · " + String.format(Locale.ROOT, "%02d:%02d", d.hour, d.minute)
    }

    /** «Sáb 24 abr, 20:30». */
    fun corta(i: Instant): String = diaCorto(i).replaceFirstChar(Char::uppercase) + ", " + hora(i)

    /** «Sábado 20 de febrero, 20:00». */
    fun larga(i: Instant): String {
        val d = i.atZone(ZONA)
        return "${DIAS_LARGOS[d.dayOfWeek.value - 1]} ${d.dayOfMonth} de ${MESES_LARGOS[d.monthValue - 1]}, ${hora(i)}"
    }

    /** «15 de enero, 10:00». */
    fun apertura(i: Instant): String {
        val d = i.atZone(ZONA)
        return "${d.dayOfMonth} de ${MESES_LARGOS[d.monthValue - 1]}, ${hora(i)}"
    }

    /** «15 ene 2027, 10:03». */
    fun recibo(i: Instant): String = "${diaMes(i)} ${i.atZone(ZONA).year}, ${hora(i)}"

    /** «19:00». */
    fun hora(i: Instant): String {
        val d = i.atZone(ZONA)
        return String.format(Locale.ROOT, "%02d:%02d", d.hour, d.minute)
    }

    /** «2027-04-25» de la ficha (`lineup.entries[].date`) → «sáb 25 abr»; otro texto se deja igual. */
    fun deFicha(fecha: String): String {
        val d = runCatching { LocalDate.parse(fecha.trim()) }.getOrNull() ?: return fecha
        return "${DIAS[d.dayOfWeek.value - 1]} ${d.dayOfMonth} ${MESES[d.monthValue - 1]}"
    }
}

private val MESES = listOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
private val MESES_LARGOS = listOf(
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
)
private val DIAS_LARGOS = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
private val DIAS = listOf("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
