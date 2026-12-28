package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.FechasEn
import mx.experiencebt.boletos.data.cliente.Momento
import java.time.Instant
import java.time.LocalTime

/** Lo que «Tu día» arma con los datos de la API. Lo que no viene no sale: aquí no se inventa nada. */
object TuDia {
    /** «Faltan 89 días», «Es mañana», «Es hoy», «En curso»; null si ya pasó o no se sabe cuándo es. */
    fun cuenta(inicia: Instant?, termina: Instant?, ahora: Instant, reloj: FechasEn = Fechas): String? {
        val hoy = reloj.diaDe(ahora)
        val primero = reloj.diaDe(inicia ?: return null)
        val ultimo = termina?.let { reloj.diaDe(it, esFin = true) }?.takeIf { !it.isBefore(primero) } ?: primero
        val dias = java.time.temporal.ChronoUnit.DAYS.between(hoy, primero)
        return when {
            dias > 1 -> "Faltan $dias días"
            dias == 1L -> "Es mañana"
            dias == 0L && primero == ultimo -> "Es hoy"
            !hoy.isAfter(ultimo) -> "En curso"
            else -> null
        }
    }

    fun variosDias(inicia: Instant?, termina: Instant?, reloj: FechasEn = Fechas): Boolean =
        inicia != null && termina != null && reloj.diaDe(termina, esFin = true).isAfter(reloj.diaDe(inicia))

    /**
     * Los momentos del día: el programa de la ficha si existe; si no, puertas, inicio y cierre de la base. [lugar] es
     * el del boleto guardado de este evento. En eventos de varios días no hay un solo horario que dibujar.
     */
    fun momentos(
        programa: List<Momento>, puertas: Instant?, inicia: Instant?, termina: Instant?, sede: String, lugar: String?,
        reloj: FechasEn = Fechas,
    ): List<Momento> {
        val conHora = programa.filter { it.hora.isNotBlank() }
        if (conHora.isNotEmpty()) return conHora
        if (inicia == null || variosDias(inicia, termina, reloj)) return emptyList()
        return buildList {
            if (puertas != null && puertas.isBefore(inicia)) {
                add(Momento(reloj.hora(puertas), "Abren puertas", lugar?.let { "Tu lugar: $it" }.orEmpty()))
            }
            add(Momento(reloj.hora(inicia), "Empieza el evento", sede))
            if (termina != null && termina.isAfter(inicia)) add(Momento(reloj.hora(termina), "Termina", ""))
        }
    }

    /** Qué momento va marcado: el que corre si es hoy; si no, el primero. */
    fun actual(momentos: List<Momento>, inicia: Instant?, ahora: Instant, reloj: FechasEn = Fechas): Int {
        if (inicia == null || reloj.diaDe(ahora) != reloj.diaDe(inicia)) return 0
        val ya = ahora.atZone(reloj.ZONA).toLocalTime()
        return momentos.indexOfLast { m -> hora(m.hora)?.let { !it.isAfter(ya) } == true }.coerceAtLeast(0)
    }

    private fun hora(t: String): LocalTime? =
        Regex("^(\\d{1,2}):(\\d{2})$").find(t.trim())?.destructured?.let { (h, m) ->
            runCatching { LocalTime.of(h.toInt(), m.toInt()) }.getOrNull()
        }

    enum class Tema(val titulo: String, private val claves: Regex) {
        Estacionar("Estacionar", Regex("estaciona|parking|valet|pensi[oó]n", RegexOption.IGNORE_CASE)),
        Comer("Comer", Regex("comida|comer|aliment|gastro|food|restaur|bebida|antojito|cafeter", RegexOption.IGNORE_CASE)),
        Acceso("Acceso", Regex("accesib|silla de ruedas|discapac|movilidad", RegexOption.IGNORE_CASE)),
        ;

        fun trata(titulo: String): Boolean = claves.containsMatchIn(titulo)
    }

    /** Lo que la ficha dice de cada tema, mirando el título de transporte y servicios (el detalle despista). */
    fun temas(transporte: List<Pair<String, String>>, servicios: List<Pair<String, String>>): Map<Tema, List<Pair<String, String>>> =
        Tema.entries.associateWith { t -> (transporte + servicios).filter { t.trata(it.first) } }.filterValues { it.isNotEmpty() }

    /** Transporte y servicios que ningún atajo enseña. */
    fun sinTema(lista: List<Pair<String, String>>): List<Pair<String, String>> = lista.filter { x -> Tema.entries.none { it.trata(x.first) } }
}

/** Avisos locales de un evento con boleto: un día antes y dos horas antes. */
object AvisosEvento {
    data class Aviso(val id: Int, val cuando: Instant, val titulo: String, val texto: String)

    /** Ids lejos de los de la apertura (1–3) y de los eventos guardados (10,000–1,010,000). */
    private const val BASE = 2_000_000

    fun de(ordenes: List<OrdenGuardada>, ahora: Instant): List<Aviso> = ordenes
        .filter { it.pagada }
        .mapNotNull { o -> o.iniciaEn?.let { o to it } }
        // Dos compras del mismo evento avisan una vez.
        .distinctBy { (o, i) -> o.titulo to i }
        .flatMap { (o, inicia) ->
            val base = BASE + (((o.titulo + "|" + inicia).hashCode() and 0x3FFFFFFF) % 1_000_000) * 2
            val hora = o.reloj.hora(inicia)
            listOf(
                Aviso(base, inicia.minusSeconds(24 * 3600), "Mañana: ${o.titulo}", "Empieza a las $hora. Tu QR ya está en Mis boletos y abre sin señal."),
                Aviso(base + 1, inicia.minusSeconds(2 * 3600), "Hoy: ${o.titulo}", "Empieza a las $hora. Ten tu QR a la mano para entrar."),
            )
        }
        .filter { it.cuando.isAfter(ahora) }
}
