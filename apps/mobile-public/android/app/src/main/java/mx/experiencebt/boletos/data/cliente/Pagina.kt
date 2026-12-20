package mx.experiencebt.boletos.data.cliente

import org.json.JSONArray
import org.json.JSONObject

/**
 * La página de venta que arma la IA del cliente en el panel (`GET /tenant/storefront-page`, tipo `StorefrontPage` de
 * `packages/shared/src/storefront-page.ts`) leída para pintarla en nativo (ronda 9 §4.4).
 *
 * Lectura defensiva: una sección de tipo desconocido no se pinta (queda en [PaginaTienda.desconocidas] para el log),
 * una imagen cuyo `asset` no existe se quita, un ícono desconocido pasa a `star`, los textos se recortan a los
 * límites del capataz (`PAGE_LIMITS`) y una versión mayor a la que conoce la app deja solo la información (`info`).
 * Precios, fechas, sede y boletos **nunca** salen de aquí: salen de `facts` y de discovery.
 */
data class PaginaTienda(
    val version: Int,
    /** `theme.fontPair` (festiva, elegante, moderna, urbana, editorial); la app solo lo usa en titulares del evento. */
    val tipografia: String,
    /** `theme.surface`: solo informa; nunca fuerza el modo oscuro de la app (lo elige el usuario). */
    val superficie: String,
    /** Null con una versión que la app no conoce: se arma la página básica. */
    val heroe: Heroe?,
    val secciones: List<Seccion>,
    val info: InfoPagina,
    /** Tipos de sección que la app no sabe pintar (`seccion_desconocida:{type}` en el log local). */
    val desconocidas: List<String>,
) {
    /** La ficha es de una versión más nueva que la app: se usa la página básica + `info`. */
    val versionNueva: Boolean get() = version > VERSION

    inline fun <reified T : Seccion> primera(): T? = secciones.firstOrNull { it is T } as T?

    companion object {
        /** `STOREFRONT_PAGE_VERSION` que conoce esta app. */
        const val VERSION = 1

        /** Los 30 `AUTO_ICONS` de la web; cualquier otro pasa a `star`. */
        val ICONOS = setOf(
            "mic", "music", "ticket", "seat", "qr", "clock", "calendar", "pin", "bus", "car", "parking", "shield", "star",
            "food", "drink", "family", "kids", "ferris", "flame", "camera", "gift", "heart", "sparkle", "trophy", "mask",
            "accessible", "info", "pet", "leaf", "store",
        )

        /**
         * Lee `page` con sus `assets` (llave `cover` / `photo:N` → URL ya absoluta). Devuelve null si `page` no es un
         * objeto (el cliente aún no publica: se usa la página básica).
         */
        fun leer(page: Any?, assets: Map<String, String>): PaginaTienda? {
            val o = page as? JSONObject ?: return null
            val version = o.optInt("version", 1)
            val tema = o.optJSONObject("theme") ?: JSONObject()
            val info = leerInfo(o.optJSONObject("info"))
            val tipografia = tema.texto("fontPair").ifBlank { "moderna" }
            val superficie = tema.texto("surface").ifBlank { "claro" }
            if (version > VERSION) {
                return PaginaTienda(version, tipografia, superficie, null, emptyList(), info, emptyList())
            }
            val usadas = mutableSetOf<String>()
            fun img(x: JSONObject?): Imagen? {
                val r = x ?: return null
                val asset = r.texto("asset")
                val url = assets[asset]?.takeIf { asset.isNotBlank() && it.isNotBlank() } ?: return null
                usadas += asset
                return Imagen(url, palabras(r.texto("alt"), 18))
            }
            val h = o.optJSONObject("hero") ?: JSONObject()
            val heroe = Heroe(
                kicker = palabras(h.texto("kicker"), 5),
                tituloLigero = h.texto("titleLight"),
                tituloFuerte = h.texto("titleBold"),
                intro = palabras(h.texto("intro"), 32),
                secundarioTexto = palabras(h.texto("secondaryLabel"), 4),
                secundarioDestino = h.texto("secondaryTarget"),
                imagen = img(h.optJSONObject("image")),
            )
            val desconocidas = mutableListOf<String>()
            val secciones = mutableListOf<Seccion>()
            var galeria: JSONObject? = null
            var posGaleria = 0
            val arr = o.optJSONArray("sections") ?: JSONArray()
            for (i in 0 until minOf(arr.length(), 11)) {
                val s = arr.optJSONObject(i) ?: continue
                val id = s.texto("id").ifBlank { "s$i" }
                when (val tipo = s.texto("type")) {
                    "stats" -> s.lista("items").map { it.texto("value").take(7) to palabras(it.texto("label"), 3) }
                        .filter { it.first.isNotBlank() }.take(4)
                        .takeIf { it.size >= 2 }?.let { secciones += Seccion.Cifras(id, it, palabras(s.texto("note"), 30)) }
                    "highlights" -> {
                        val items = s.lista("items").take(6).map { it2 ->
                            Destacado(
                                icono = icono(it2.texto("icon")),
                                nombre = palabras(it2.texto("name"), 7),
                                texto = palabras(it2.texto("blurb"), 22),
                                imagen = img(it2.optJSONObject("image")),
                                etiqueta = it2.texto("tag").takeIf { t -> t.isNotBlank() }?.let { t -> palabras(t, 3) },
                            )
                        }.filter { it.nombre.isNotBlank() }
                        if (items.isNotEmpty()) {
                            secciones += Seccion.Destacados(
                                id, variante = if (s.texto("variant") == "b") "b" else "a", imagen = img(s.optJSONObject("image")),
                                titulo = palabras(s.texto("title"), 7), entrada = palabras(s.texto("lead"), 30), items = items,
                            )
                        }
                    }
                    "feature" -> {
                        val titulo = palabras(s.texto("title"), 7)
                        val datos = s.lista("facts").take(4).map { icono(it.texto("icon")) to palabras(it.texto("text"), 7) }
                            .filter { it.second.isNotBlank() }
                        if (titulo.isNotBlank()) {
                            val acento = s.texto("accent").takeIf { it.isNotBlank() && titulo.contains(it) } ?: ""
                            secciones += Seccion.Tema(id, titulo, acento, img(s.optJSONObject("image")), datos)
                        }
                    }
                    "schedule", "lineup" -> {
                        val entradas = s.lista("entries").take(24).map { it.texto("date") to palabras(it.texto("label"), 12) }
                            .filter { it.second.isNotBlank() }
                        if (entradas.isNotEmpty()) {
                            secciones += Seccion.Programa(
                                id, cartel = tipo == "lineup", titulo = palabras(s.texto("title"), 7),
                                nota = palabras(s.texto("note"), 30), entradas = entradas,
                            )
                        }
                    }
                    "tickets" -> secciones += Seccion.Boletos(
                        id, titulo = palabras(s.texto("title"), 7),
                        beneficios = s.textos("perks").map { palabras(it, 8) }.filter { it.isNotBlank() }.take(4),
                        proximos = s.lista("upcoming").take(3).map {
                            Proximo(palabras(it.texto("name"), 7), palabras(it.texto("blurb"), 22), palabras(it.texto("tag"), 3))
                        }.filter { it.nombre.isNotBlank() },
                    )
                    "arrive" -> secciones += Seccion.Llegar(
                        id, titulo = palabras(s.texto("title"), 7), imagen = img(s.optJSONObject("image")),
                        horario = palabras(s.texto("hours"), 14), transporte = palabras(s.texto("transport"), 14),
                        faq = s.lista("faq").take(5).map { palabras(it.texto("q"), 12) to palabras(it.texto("a"), 40) }
                            .filter { it.first.isNotBlank() && it.second.isNotBlank() },
                        aviso = palabras(s.texto("notice"), 35),
                    )
                    // Las fotos de la galería son las que nadie más usa: se resuelven al final.
                    "gallery" -> {
                        galeria = s
                        posGaleria = secciones.size
                    }
                    "band" -> secciones += Seccion.Banda(
                        id, palabras(s.texto("title"), 7), palabras(s.texto("lead"), 30), img(s.optJSONObject("image")),
                    )
                    "marquee" -> s.textos("words").map { palabras(it, 4) }.filter { it.isNotBlank() }.take(12)
                        .takeIf { it.isNotEmpty() }?.let { secciones += Seccion.Cinta(id, it) }
                    "final" -> secciones += Seccion.Cierre(id, palabras(s.texto("title"), 7))
                    else -> desconocidas += tipo.ifBlank { "(sin tipo)" }
                }
            }
            galeria?.let { g ->
                val fotos = assets.keys.filter { it.startsWith("photo:") && it !in usadas }
                    .sortedBy { it.removePrefix("photo:").toIntOrNull() ?: Int.MAX_VALUE }
                    .mapNotNull { k -> assets[k]?.let { Imagen(it, "") } }
                if (fotos.size >= 3) {
                    // En su lugar original de la ficha.
                    val sec = Seccion.Galeria(g.texto("id").ifBlank { "galeria" }, palabras(g.texto("title"), 7), palabras(g.texto("lead"), 30), fotos)
                    secciones.add(posGaleria.coerceIn(0, secciones.size), sec)
                }
            }
            return PaginaTienda(version, tipografia, superficie, heroe, secciones, info, desconocidas)
        }

        fun leerInfo(o: JSONObject?): InfoPagina {
            val x = o ?: return InfoPagina()
            return InfoPagina(
                acerca = x.textos("about").map { palabras(it, 55) }.filter { it.isNotBlank() }.take(3),
                publico = x.texto("audience"),
                programa = x.lista("program").take(8).map { Momento(it.texto("time"), it.texto("title"), it.texto("detail")) }
                    .filter { it.titulo.isNotBlank() },
                transporte = x.lista("transport").take(4).map { it.texto("title") to it.texto("detail") }.filter { it.first.isNotBlank() },
                reglas = x.textos("rules").filter { it.isNotBlank() }.take(8),
                faq = x.lista("faq").take(10).map { palabras(it.texto("q"), 12) to palabras(it.texto("a"), 40) }
                    .filter { it.first.isNotBlank() && it.second.isNotBlank() },
                cifras = x.lista("stats").take(4).map { it.texto("value") to it.texto("label") }.filter { it.first.isNotBlank() },
                anfitrion = x.texto("host"),
                servicios = x.lista("services").take(8).map { it.texto("title") to it.texto("detail") }.filter { it.first.isNotBlank() },
            )
        }

        fun icono(nombre: String): String = nombre.trim().lowercase().takeIf { it in ICONOS } ?: "star"

        /** Recorta a [max] palabras (igual que `fitWords` de la web, sin inventar puntos suspensivos). */
        fun palabras(texto: String, max: Int): String {
            val limpio = texto.trim().replace(Regex("\\s+"), " ")
            if (limpio.isEmpty()) return ""
            val p = limpio.split(' ')
            return if (p.size <= max) limpio else p.take(max).joinToString(" ").trimEnd(',', ';', ':')
        }
    }
}

data class Imagen(val url: String, val alt: String)

data class Heroe(
    val kicker: String,
    val tituloLigero: String,
    val tituloFuerte: String,
    val intro: String,
    val secundarioTexto: String,
    /** `id` de la sección a la que lleva el botón secundario. */
    val secundarioDestino: String,
    val imagen: Imagen?,
) {
    /** El título en un solo bloque («Feria de Puebla 2027»): en la app el año no cambia de peso (canon ronda 6). */
    val titulo: String get() = listOf(tituloLigero, tituloFuerte).filter { it.isNotBlank() }.joinToString(" ")
}

data class Destacado(val icono: String, val nombre: String, val texto: String, val imagen: Imagen?, val etiqueta: String?)
data class Proximo(val nombre: String, val texto: String, val etiqueta: String)
data class Momento(val hora: String, val titulo: String, val detalle: String)

/** Catálogo nativo de secciones (ronda 9 §4.4). */
sealed interface Seccion {
    val id: String

    data class Cifras(override val id: String, val items: List<Pair<String, String>>, val nota: String) : Seccion

    /** `highlights`: a = carrusel de tarjetas (con foto si cada tarjeta trae una); b = lista con ícono. */
    data class Destacados(
        override val id: String,
        val variante: String,
        val imagen: Imagen?,
        val titulo: String,
        val entrada: String,
        val items: List<Destacado>,
    ) : Seccion {
        val conFotos: Boolean get() = items.isNotEmpty() && items.all { it.imagen != null }
    }

    /** `feature`: foto 16:9 + título (con [resaltado] en el acento de texto) + datos con ícono. */
    data class Tema(
        override val id: String,
        val titulo: String,
        val resaltado: String,
        val imagen: Imagen?,
        val datos: List<Pair<String, String>>,
    ) : Seccion

    /** `schedule` y `lineup` ([cartel]: los dos primeros en grande). */
    data class Programa(
        override val id: String,
        val cartel: Boolean,
        val titulo: String,
        val nota: String,
        val entradas: List<Pair<String, String>>,
    ) : Seccion

    data class Boletos(override val id: String, val titulo: String, val beneficios: List<String>, val proximos: List<Proximo>) : Seccion

    data class Llegar(
        override val id: String,
        val titulo: String,
        val imagen: Imagen?,
        val horario: String,
        val transporte: String,
        val faq: List<Pair<String, String>>,
        val aviso: String,
    ) : Seccion

    data class Galeria(override val id: String, val titulo: String, val entrada: String, val fotos: List<Imagen>) : Seccion
    data class Banda(override val id: String, val titulo: String, val entrada: String, val imagen: Imagen?) : Seccion
    data class Cinta(override val id: String, val palabras: List<String>) : Seccion
    data class Cierre(override val id: String, val titulo: String) : Seccion
}

/** `page.info`: rutas «El evento», «Cómo llegar» y «Preguntas». */
data class InfoPagina(
    val acerca: List<String> = emptyList(),
    val publico: String = "",
    val programa: List<Momento> = emptyList(),
    val transporte: List<Pair<String, String>> = emptyList(),
    val reglas: List<String> = emptyList(),
    val faq: List<Pair<String, String>> = emptyList(),
    val cifras: List<Pair<String, String>> = emptyList(),
    val anfitrion: String = "",
    val servicios: List<Pair<String, String>> = emptyList(),
) {
    val elEvento: Boolean get() = acerca.isNotEmpty() || publico.isNotBlank() || programa.isNotEmpty() || anfitrion.isNotBlank()
    val comoLlegar: Boolean get() = transporte.isNotEmpty() || servicios.isNotEmpty() || reglas.isNotEmpty()
}

internal fun JSONObject.texto(key: String): String =
    if (!has(key) || isNull(key)) "" else (opt(key) as? String ?: opt(key)?.toString() ?: "").trim()

internal fun JSONObject.lista(key: String): List<JSONObject> {
    val a = optJSONArray(key) ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
}

internal fun JSONObject.textos(key: String): List<String> {
    val a = optJSONArray(key) ?: return emptyList()
    return (0 until a.length()).mapNotNull { (a.opt(it) as? String)?.trim() }
}
