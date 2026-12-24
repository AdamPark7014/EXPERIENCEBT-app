package mx.experiencebt.boletos.data.cliente

import mx.experiencebt.boletos.ui.theme.Marca
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/**
 * Todo lo que la app sabe de un cliente (tenant) de ExperienceBT, en tiempo de ejecución (ronda 9 §4.1): su host,
 * su marca (`/tenant/current`), su página armada por IA (`/tenant/storefront-page`) y su última cartelera
 * (`/discovery/events`). Un cliente nuevo aparece en la app sin tocar código: basta su host en la lista blanca y,
 * si es de marca blanca, su carpeta de build.
 *
 * Se guarda como un sobre JSON con las respuestas tal cual ([Sobre]); la misma forma tiene la copia empaquetada
 * (`assets/clientes/{host}.json`), así una respuesta nueva de la API nunca rompe la copia.
 */
data class ConfigCliente(
    val host: String,
    val orgId: String?,
    val slug: String?,
    /** Nombre del cliente (`theme.displayName` > `name`). */
    val nombre: String,
    val wordmark: String?,
    val logoUrl: String?,
    val portadaUrl: String?,
    /** Null = el cliente no ha personalizado su marca (`theme = null`): el casco se queda neutro. */
    val marca: Marca?,
    val correoSoporte: String?,
    val pagina: PaginaTienda?,
    val hechos: Hechos?,
    /** `assets` de la ficha (`cover`, `photo:N`) ya absolutas. */
    val imagenes: Map<String, String>,
    val banderas: Banderas,
    /** Última cartelera conocida del host; null si nunca se bajó. */
    val eventos: List<EventoResumen>?,
    /** Cuándo se bajó de la API (epoch ms); 0 = copia empaquetada sin refrescar. */
    val obtenidaEn: Long,
    val empaquetada: Boolean,
) {
    /** Slug de `/tenant/storefront-page`: el subdominio del tema o el slug de la organización. */
    val slugPagina: String? get() = slug

    /** Evento principal: el de la ficha (`facts.eventSlug`) o, si no, el primero de la cartelera. */
    val eventoPrincipal: String? get() = hechos?.eventoSlug ?: eventos?.firstOrNull()?.slug

    val esCartelera: Boolean get() = Cartelera.esCartelera(banderas.inicio, eventos)

    val web: String get() = Hosts.web(host)

    /** Lo que el casco necesita del evento principal en textos ya listos (antes `Catalogo.feria`). */
    val vista: EventoCatalogo by lazy { EventoCatalogo.de(this) }

    companion object {
        /** Versión del esquema del sobre local. */
        const val VERSION = 1

        /**
         * Lee un sobre (cache o copia empaquetada). [empaquetada] marca la copia que trae la build.
         */
        fun deSobre(sobre: JSONObject, empaquetada: Boolean = false): ConfigCliente {
            val host = sobre.getString("host").lowercase()
            val tenant = sobre.optJSONObject("tenant")
            val pag = sobre.optJSONObject("pagina")
            val tema = tenant?.optJSONObject("theme")
            val assets = mutableMapOf<String, String>()
            pag?.optJSONObject("assets")?.let { a ->
                a.keys().forEach { k -> Cartelera.absoluta(a.optString(k), host)?.let { assets[k] = it } }
            }
            val marca = tema?.let {
                Marca(
                    primario = it.texto("primaryColor").ifBlank { Marca.PRIMARIO_OMISION },
                    secundario = it.texto("secondaryColor").ifBlank { it.texto("primaryColor") },
                    acento = it.texto("accentColor").takeIf { a -> a.isNotBlank() },
                )
            }
            val nombre = tema?.texto("displayName")?.takeIf { it.isNotBlank() }
                ?: tenant?.texto("name")?.takeIf { it.isNotBlank() }
                ?: pag?.optJSONObject("facts")?.texto("orgName")?.takeIf { it.isNotBlank() }
                ?: host
            return ConfigCliente(
                host = host,
                orgId = tenant?.texto("id")?.takeIf { it.isNotBlank() },
                slug = tema?.texto("subdomain")?.takeIf { it.isNotBlank() } ?: tenant?.texto("slug")?.takeIf { it.isNotBlank() },
                nombre = nombre,
                wordmark = tema?.texto("wordmark")?.takeIf { it.isNotBlank() },
                logoUrl = Cartelera.absoluta(tema?.texto("wordmarkLogoUrl")?.takeIf { it.isNotBlank() } ?: tema?.texto("logoUrl"), host),
                portadaUrl = Cartelera.absoluta(tenant?.texto("coverUrl"), host),
                marca = marca,
                correoSoporte = tema?.texto("supportEmail")?.takeIf { it.contains('@') },
                pagina = PaginaTienda.leer(pag?.opt("page"), assets),
                hechos = pag?.optJSONObject("facts")?.let { Hechos.leer(it) },
                imagenes = assets,
                banderas = Banderas.leer(tema?.opt("featureFlags")),
                eventos = sobre.optJSONArray("eventos")?.let { Cartelera.leerEventos(it, host) },
                obtenidaEn = sobre.optLong("obtenidaEn", 0L),
                empaquetada = empaquetada,
            )
        }

        /**
         * La app ExperienceBT vista como un cliente más: su nombre, siempre cartelera y sin color propio (el casco
         * neutro). [sobre] solo trae `eventos`, los de todos los clientes.
         */
        fun plataforma(sobre: JSONObject): ConfigCliente =
            deSobre(sobre).copy(nombre = NOMBRE_PLATAFORMA, marca = null, banderas = Banderas(inicio = "cartelera"))

        const val NOMBRE_PLATAFORMA = "ExperienceBT"

        /** Lo que ya se sabe del cliente por su evento en la cartelera, mientras baja su ficha. */
        fun deEvento(c: ClienteEvento): ConfigCliente {
            val tema = JSONObject().put("displayName", c.nombre).put("subdomain", c.slug)
            c.logoUrl?.let { tema.put("logoUrl", it) }
            val base = deSobre(
                JSONObject().put("host", c.host).put("tenant", JSONObject().put("name", c.nombre).put("slug", c.slug).put("theme", tema)),
                empaquetada = true,
            )
            return base.copy(marca = c.marca)
        }

        /** Sobre nuevo con las respuestas de la API (las que fallaron se toman de [anterior]). */
        fun sobre(host: String, tenant: JSONObject?, pagina: JSONObject?, eventos: JSONArray?, anterior: JSONObject?, ahoraMs: Long): JSONObject =
            JSONObject()
                .put("version", VERSION)
                .put("host", host)
                .put("obtenidaEn", ahoraMs)
                .put("tenant", tenant ?: anterior?.optJSONObject("tenant") ?: JSONObject.NULL)
                .put("pagina", pagina ?: anterior?.optJSONObject("pagina") ?: JSONObject.NULL)
                .put("eventos", eventos ?: anterior?.optJSONArray("eventos") ?: JSONObject.NULL)
    }
}

/** `facts` de la ficha: datos reales de la base (la IA no los escribe). */
data class Hechos(
    val organizacion: String,
    val evento: String,
    val eventoSlug: String?,
    val inicia: Instant?,
    val termina: Instant?,
    val funciones: List<String>,
    val sede: SedeHechos?,
    val ofertas: List<OfertaHechos>,
) {
    companion object {
        fun leer(o: JSONObject): Hechos {
            val v = o.optJSONObject("venue")
            return Hechos(
                organizacion = o.texto("orgName"),
                evento = o.texto("eventName"),
                eventoSlug = o.texto("eventSlug").takeIf { it.isNotBlank() },
                inicia = o.texto("startsAt").takeIf { it.isNotBlank() }?.let { runCatching { Instant.parse(it) }.getOrNull() },
                termina = o.texto("endsAt").takeIf { it.isNotBlank() }?.let { runCatching { Instant.parse(it) }.getOrNull() },
                funciones = o.textos("showtimes"),
                sede = v?.let { SedeHechos(it.texto("name"), it.texto("city"), it.texto("state"), it.texto("address"), it.texto("mapsUrl")) }
                    ?.takeIf { it.nombre.isNotBlank() },
                ofertas = o.lista("offers").map {
                    OfertaHechos(it.texto("zone"), it.texto("name"), it.optDouble("price", 0.0), it.texto("description").takeIf { d -> d.isNotBlank() }, it.optBoolean("available", true))
                },
            )
        }
    }
}

data class SedeHechos(val nombre: String, val ciudad: String, val estado: String, val direccion: String, val mapsUrl: String) {
    /** Lo que se le pasa a Mapas si no hay `mapsUrl`. */
    val consulta: String get() = listOf(nombre, ciudad).filter { it.isNotBlank() }.joinToString(" ")
}

data class OfertaHechos(val zona: String, val nombre: String, val precio: Double, val descripcion: String?, val disponible: Boolean)

/**
 * Banderas `app.*` de `theme.featureFlags` (JSON libre ya expuesto, ronda 9 §4.1). Acepta `{"app.busqueda": true}` y
 * `{"app": {"busqueda": true}}`. Ausente = valor por omisión del casco; llaves desconocidas se ignoran.
 */
data class Banderas(
    val busqueda: Boolean? = null,
    val mapa: Boolean? = null,
    val asistente: Boolean? = null,
    val listaEspera: Boolean? = null,
    val codigos: Boolean? = null,
    /** `evento` | `cartelera` | null (por conteo). */
    val inicio: String? = null,
    val pestanas: List<String>? = null,
) {
    companion object {
        fun leer(raw: Any?): Banderas {
            val o = raw as? JSONObject ?: return Banderas()
            val app = o.optJSONObject("app")
            fun valor(k: String): Any? = when {
                o.has("app.$k") && !o.isNull("app.$k") -> o.opt("app.$k")
                app != null && app.has(k) && !app.isNull(k) -> app.opt(k)
                else -> null
            }
            fun bool(k: String) = valor(k) as? Boolean
            return Banderas(
                busqueda = bool("busqueda"),
                mapa = bool("mapa"),
                asistente = bool("asistente"),
                listaEspera = bool("listaEspera"),
                codigos = bool("codigos"),
                inicio = (valor("inicio") as? String)?.takeIf { it == "evento" || it == "cartelera" },
                pestanas = (valor("pestanas") as? JSONArray)?.let { a -> (0 until a.length()).mapNotNull { a.opt(it) as? String } },
            )
        }
    }
}

/**
 * Textos ya listos del evento principal del cliente para el casco (Inicio, Comprar, Info, avisos). Antes era el copy
 * fijo de `Catalogo.feria`; ahora sale de la ficha y de `facts`, con textos genéricos cuando faltan.
 */
data class EventoCatalogo(
    val host: String,
    val slug: String,
    val nombre: String,
    val edicion: String,
    val lema: String,
    val fechas: String,
    val horario: String,
    val sede: String,
    val direccion: String,
    val mapsQuery: String,
    val mapsUrl: String?,
    val preguntas: List<Pair<String, String>>,
    val beneficios: List<String>,
    val avisoExclusividad: String,
    val ventaCerradaTitulo: String,
    val ventaCerradaTexto: String,
    val correoSoporte: String?,
    val cliente: String,
    /** Foto del héroe (`hero.image` > `cover` > portada del tema); `res:` en la copia empaquetada. */
    val portada: String?,
    /** Foto de «Cómo llegar» (`arrive.image`), o la portada. */
    val fotoLlegar: String?,
    /** La portada es una fotografía (de la ficha o de la app): aguanta recorte y texto encima. Un cartel con letras, no. */
    val portadaEsFoto: Boolean = false,
) {
    val apiBase: String get() = "https://$host/api/v1"
    val web: String get() = Hosts.web(host)

    /** «Feria de Puebla 2027». */
    val titulo: String get() = listOf(nombre, edicion).filter { it.isNotBlank() }.joinToString(" ")

    companion object {
        const val AVISO_EXCLUSIVIDAD = "Compra solo aquí o en taquillas autorizadas. Cada QR entra una sola vez."
        const val VENTA_CERRADA_TITULO = "La venta abre pronto"
        const val VENTA_CERRADA_TEXTO = "Ese día podrás comprar aquí y recibir tu QR al instante."

        /**
         * Los textos de un evento del cliente que no es el de su ficha: solo lo que dice ese evento. La historia, las
         * preguntas y el programa de la ficha son del principal y aquí mentirían.
         */
        fun deOtro(
            c: ConfigCliente, slug: String, titulo: String, inicia: Instant?, termina: Instant?, sede: String?, ciudad: String?,
            direccion: String?, consultaMapa: String?, imagen: String?,
        ): EventoCatalogo = de(c).copy(
            slug = slug, nombre = titulo, edicion = "", lema = "", fechas = Fechas.rango(inicia, termina), horario = "",
            sede = sede.orEmpty(), direccion = direccion?.takeIf { it.isNotBlank() } ?: ciudad.orEmpty(),
            mapsQuery = consultaMapa ?: listOfNotNull(sede, ciudad).joinToString(" "), mapsUrl = null,
            preguntas = emptyList(), beneficios = emptyList(), portada = imagen, fotoLlegar = imagen,
            portadaEsFoto = imagen?.let { Encuadre.leer(it) }?.let { it.conocido && !it.cartel } ?: false,
        )

        fun de(c: ConfigCliente): EventoCatalogo {
            val p = c.pagina
            val h = c.hechos
            val heroe = p?.heroe
            val llegar = p?.primera<Seccion.Llegar>()
            val boletos = p?.primera<Seccion.Boletos>()
            val principal = c.eventos?.firstOrNull { it.slug == c.eventoPrincipal } ?: c.eventos?.firstOrNull()
            val nombre = heroe?.tituloLigero?.takeIf { it.isNotBlank() } ?: h?.evento?.takeIf { it.isNotBlank() } ?: principal?.titulo ?: c.nombre
            val edicion = if (heroe?.tituloLigero.isNullOrBlank()) "" else heroe?.tituloFuerte.orEmpty()
            val sede = h?.sede
            val preguntas = ((p?.info?.faq ?: emptyList()) + (llegar?.faq ?: emptyList())).distinctBy { it.first.lowercase() }
            return EventoCatalogo(
                host = c.host,
                slug = c.eventoPrincipal ?: "",
                nombre = nombre,
                edicion = edicion,
                lema = heroe?.intro.orEmpty(),
                fechas = Fechas.rango(h?.inicia ?: principal?.inicia, h?.termina ?: principal?.termina),
                horario = llegar?.horario.orEmpty(),
                sede = sede?.nombre ?: principal?.sede.orEmpty(),
                direccion = sede?.direccion?.takeIf { it.isNotBlank() }
                    ?: listOfNotNull(sede?.ciudad?.takeIf { it.isNotBlank() }, principal?.ciudad).firstOrNull().orEmpty(),
                mapsQuery = sede?.consulta ?: listOfNotNull(principal?.sede, principal?.ciudad).joinToString(" "),
                mapsUrl = sede?.mapsUrl?.takeIf { it.startsWith("https://") },
                preguntas = preguntas,
                beneficios = boletos?.beneficios.orEmpty(),
                avisoExclusividad = AVISO_EXCLUSIVIDAD,
                ventaCerradaTitulo = VENTA_CERRADA_TITULO,
                ventaCerradaTexto = VENTA_CERRADA_TEXTO,
                correoSoporte = c.correoSoporte,
                cliente = c.nombre,
                portada = heroe?.imagen?.url ?: c.imagenes["cover"] ?: c.portadaUrl ?: principal?.imagen,
                portadaEsFoto = (heroe?.imagen?.url ?: c.imagenes["cover"] ?: c.portadaUrl ?: principal?.imagen).let { u ->
                    val e = u?.let { Encuadre.leer(it) }
                    // El encuadre dice si es cartel; sin él, solo las fotos de la ficha y las de la app son fotos seguras.
                    if (e?.conocido == true) !e.cartel else u != null && (u.startsWith("res:") || c.imagenes.any { (k, v) -> k.startsWith("photo:") && v == u })
                },
                fotoLlegar = llegar?.imagen?.url ?: heroe?.imagen?.url ?: c.imagenes["cover"] ?: c.portadaUrl,
            )
        }
    }
}

/**
 * Hosts con los que habla la app (ronda 9 §4.1/§1.9): `*.experiencebt.com.mx` menos los del corporativo (dan 404
 * «Tenant not found») más los dominios propios que declare la build. Un enlace a otro host se ignora.
 */
object Hosts {
    private val CORPORATIVOS = setOf("experiencebt.com.mx", "www.experiencebt.com.mx", "admin.experiencebt.com.mx", "api.experiencebt.com.mx")

    /** Sitio público de un host. Los de la plataforma no tienen tienda: su ayuda y sus avisos están en el corporativo. */
    fun web(host: String): String = if (host.lowercase() in CORPORATIVOS) "https://experiencebt.com.mx" else "https://$host"

    fun permitido(host: String?, extra: Collection<String> = emptyList()): Boolean {
        val h = host?.trim()?.lowercase()?.removeSuffix(".") ?: return false
        if (h.isEmpty() || h in CORPORATIVOS) return false
        if (extra.any { it.equals(h, ignoreCase = true) }) return true
        val sub = h.removeSuffix(".experiencebt.com.mx")
        return h.endsWith(".experiencebt.com.mx") && sub.matches(Regex("[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?"))
    }
}
