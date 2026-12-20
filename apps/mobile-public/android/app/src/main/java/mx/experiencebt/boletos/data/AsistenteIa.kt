package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/**
 * «Pregúntale a {evento}» (ronda 9 §4.6, ola 3). La app manda la pregunta a `POST /assistant/ask`; si la API dice que
 * no (tope del mes, sin IA, sin red) contesta aquí mismo con la FAQ de la ficha y ofrece «Contactar soporte».
 */
object AsistenteIa {

    enum class Accion(val api: String, val texto: String) {
        AbrirBoleto("abrir_boleto", "Ver mi boleto"),
        Comprar("comprar", "Comprar boletos"),
        ComoLlegar("como_llegar", "Cómo llegar"),
        Contacto("contacto", "Contactar soporte"),
        Recuperar("recuperar", "Recuperar mis boletos"),
        ;

        companion object {
            fun deApi(v: String): Accion? = entries.firstOrNull { it.api == v }
        }
    }

    data class Boton(val accion: Accion, val publicId: String? = null)

    data class Turno(
        val deUsuario: Boolean,
        val texto: String,
        val botones: List<Boton> = emptyList(),
        /** La respuesta salió de la FAQ del teléfono, no de la IA. */
        val local: Boolean = false,
    )

    data class Respuesta(val texto: String, val botones: List<Boton>, val segura: Boolean)

    /** Códigos de la API que mandan a la búsqueda local en lugar de mostrar un error. */
    val CODIGOS_LOCALES = setOf("ASSISTANT_LIMIT", "ASSISTANT_OFF")

    const val MAX_PREGUNTA = 300

    fun cuerpo(pregunta: String, eventoSlug: String?, historial: List<Turno>, ordenes: List<Pair<String, String>>): JSONObject =
        JSONObject().apply {
            if (!eventoSlug.isNullOrBlank() && eventoSlug.matches(Regex("[a-z0-9-]{1,120}"))) put("eventSlug", eventoSlug)
            put("question", pregunta.trim().take(MAX_PREGUNTA))
            put("locale", "es-MX")
            val previos = historial.filterNot { it.local }.takeLast(6)
            if (previos.isNotEmpty()) {
                put("history", JSONArray(previos.map { JSONObject().put("role", if (it.deUsuario) "user" else "assistant").put("text", it.texto.take(800)) }))
            }
            val validas = ordenes.filter { (id, token) -> id.matches(Regex("[A-Za-z0-9_-]{4,40}")) && token.length in 16..600 }.take(5)
            if (validas.isNotEmpty()) {
                put("orders", JSONArray(validas.map { (id, token) -> JSONObject().put("publicId", id).put("token", token) }))
            }
        }

    fun leer(o: JSONObject): Respuesta {
        val acciones = o.optJSONArray("actions") ?: JSONArray()
        val botones = (0 until acciones.length()).mapNotNull { i ->
            val a = acciones.optJSONObject(i) ?: return@mapNotNull null
            val accion = Accion.deApi(a.optString("type")) ?: return@mapNotNull null
            Boton(accion, a.optString("publicId").takeIf { accion == Accion.AbrirBoleto && it.isNotBlank() })
        }.distinctBy { it.accion to it.publicId }.take(3)
        return Respuesta(o.optString("answer").trim(), botones, o.optString("confidence") != "baja")
    }

    /**
     * Respuesta sin red ni IA: la pregunta de la FAQ que más palabras comparte con la del comprador. Null si ninguna
     * comparte al menos una palabra con contenido.
     */
    fun buscarEnFaq(pregunta: String, faq: List<Pair<String, String>>): Pair<String, String>? {
        val buscadas = palabras(pregunta)
        if (buscadas.isEmpty()) return null
        return faq.map { par -> par to puntaje(buscadas, palabras(par.first), palabras(par.second)) }
            .filter { it.second > 0 }
            .maxByOrNull { it.second }?.first
    }

    /** Respuesta local completa: lo de la FAQ, o el aviso de que no lo sabemos, con soporte siempre a la mano. */
    fun respuestaLocal(pregunta: String, faq: List<Pair<String, String>>): Turno {
        val hallada = buscarEnFaq(pregunta, faq)
        return if (hallada != null) {
            Turno(false, hallada.second, listOf(Boton(Accion.Contacto)), local = true)
        } else {
            Turno(false, "Ahorita no puedo responder eso. Escríbele al equipo del evento y te ayudan.", listOf(Boton(Accion.Contacto)), local = true)
        }
    }

    /** Sugerencias del inicio: preguntas de la FAQ y, si no hay, las de siempre. */
    fun sugerencias(faq: List<Pair<String, String>>, conBoletos: Boolean): List<String> {
        val base = faq.map { it.first.trim() }.filter { it.length in 4..80 }.take(3)
        val fijas = buildList {
            if (conBoletos) add("¿Dónde está mi boleto?")
            add("¿A qué hora abren las puertas?")
            add("¿Cómo llego?")
            add("¿Puedo pedir reembolso?")
        }
        return (base + fijas).distinctBy { normalizar(it) }.take(4)
    }

    private fun puntaje(buscadas: Set<String>, enPregunta: Set<String>, enRespuesta: Set<String>): Int =
        buscadas.sumOf { w -> (if (w in enPregunta) 3 else 0) + (if (w in enRespuesta) 1 else 0) }

    internal fun normalizar(s: String): String =
        Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "")

    internal fun palabras(s: String): Set<String> =
        normalizar(s).split(Regex("[^a-z0-9ñ]+")).filter { it.length >= 3 && it !in VACIAS }.map(::raiz).toSet()

    /** Raíz pobre: quita el plural para que «boletos» encuentre «boleto». */
    private fun raiz(w: String): String = when {
        w.length > 4 && w.endsWith("es") -> w.dropLast(2)
        w.length > 3 && w.endsWith("s") -> w.dropLast(1)
        else -> w
    }

    private val VACIAS = setOf(
        "que", "como", "cual", "cuales", "donde", "cuando", "para", "por", "con", "los", "las", "del", "una", "uno", "unos",
        "unas", "hay", "puedo", "puede", "pueden", "tengo", "tiene", "esta", "este", "esto", "son", "ser", "mas", "muy", "sin",
        "sus", "mis", "evento", "hola", "favor", "quiero", "saber",
    )
}
