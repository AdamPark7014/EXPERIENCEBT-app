package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.Puesto
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.data.Trabajo
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.EventoResumen
import org.json.JSONArray
import org.json.JSONObject

/**
 * Datos de muestra de la app ExperienceBT para las capturas (DEMO): los cuatro eventos de ejemplo, cada uno de un cliente
 * con su color, y una cuenta por puesto. Personas, precios y lugares son inventados.
 */
internal object DemoPlataforma {
    const val HOST_ROCK = "demo-rock.experiencebt.com.mx"
    const val SLUG_ROCK = "noche-de-rock"

    private class Ficha(
        val host: String, val cliente: String, val primario: String, val acento: String, val slug: String, val titulo: String,
        val foto: String, val inicia: String, val termina: String?, val categoria: String, val sede: String, val ciudad: String,
        val precio: Int, val estado: String, val texto: String,
    )

    private val fichas = listOf(
        Ficha(
            HOST_ROCK, "Noche de Rock", "#1B1F3B", "#D9480F", SLUG_ROCK, "Noche de Rock", "res:demo_arena", "2027-02-21T02:00:00.000Z", null,
            "MUSIC", "Arena Demo", "Monterrey", 450, "ON_SALE", "Tres bandas en un solo escenario. Evento de muestra: no está a la venta.",
        ),
        Ficha(
            Catalogo.HOST_FERIA, "Feria de Puebla", "#E6007E", "#E6007E", Catalogo.SLUG_FERIA, "Feria de Puebla 2027", "res:demo_feria",
            "2027-04-22T16:00:00.000Z", "2027-05-10T04:00:00.000Z", "FESTIVAL", "Centro Expositor", "Puebla", 50, "ANNOUNCED",
            "Dieciocho días de conciertos, juegos, comida y tradición en Los Fuertes.",
        ),
        Ficha(
            "demo-teatro.experiencebt.com.mx", "Teatro Demo", "#7A1020", "#A61E33", "clasicos-en-el-teatro", "Clásicos en el Teatro", "res:demo_teatro",
            "2027-03-14T01:30:00.000Z", null, "THEATER", "Teatro Demo", "Ciudad de México", 300, "ON_SALE",
            "Orquesta y coro en una sola función. Evento de muestra: no está a la venta.",
        ),
        Ficha(
            "demo-payasos.experiencebt.com.mx", "Circo Demo", "#1C3FAA", "#0B7285", "payasos-en-familia", "Payasos en Familia", "res:foto_palenque",
            "2027-03-21T19:00:00.000Z", null, "FAMILY", "Carpa Demo", "Puebla", 180, "ON_SALE",
            "Noventa minutos de risa para todas las edades. Evento de muestra: no está a la venta.",
        ),
    )

    private fun venta(f: Ficha) = JSONObject().put("state", f.estado).put("canPurchase", f.estado == "ON_SALE")
        .put("nextChangeAt", if (f.estado == "ANNOUNCED") "2027-01-15T16:00:00.000Z" else JSONObject.NULL)

    fun eventos(): List<EventoResumen> = Cartelera.leerEventos(
        JSONArray(
            fichas.map { f ->
                JSONObject().put("id", "demo-" + f.slug).put("slug", f.slug).put("title", f.titulo).put("description", f.texto).put("image", f.foto)
                    .put("startsAt", f.inicia).put("endsAt", f.termina ?: JSONObject.NULL).put("status", "SCHEDULED").put("sale", venta(f))
                    .put("category", f.categoria).put("currency", "MXN").put("minPrice", "${f.precio}")
                    .put("venue", JSONObject().put("name", f.sede).put("city", f.ciudad))
                    .put(
                        "tenant",
                        JSONObject().put("host", f.host).put("slug", f.host.substringBefore('.')).put("name", f.cliente).put("logoUrl", JSONObject.NULL)
                            .put("brand", JSONObject().put("primary", f.primario).put("secondary", f.primario).put("accent", f.acento)),
                    )
            },
        ),
        Catalogo.hostFijo,
    )

    fun evento(host: String, slug: String, conMapa: Boolean = false): Evento {
        val f = fichas.firstOrNull { it.host == host && it.slug == slug } ?: fichas.first()
        fun oferta(id: String, nombre: String, zona: String, precio: Int, quedan: Int) = JSONObject().put("id", id).put("name", nombre).put("zone", zona)
            .put("basePrice", "$precio").put("remainingQuantity", quedan).put("maxPerOrder", 6).put("isAvailable", quedan > 0)
        val ofertas = if (f.slug == Catalogo.SLUG_FERIA) {
            listOf(oferta("o-gen", "Entrada General", "G", 50, 20_000))
        } else {
            listOf(oferta("o-vip", "VIP", "VIP", f.precio * 2, 40), oferta("o-gen", "General", "G", f.precio, 300), oferta("o-pal", "Palco", "P", f.precio * 3, 0))
        }
        return Api.parseEvento(
            JSONObject().put("id", "demo-" + f.slug).put("slug", f.slug).put("title", f.titulo).put("description", f.texto).put("image", f.foto)
                .put("startsAt", f.inicia).put("endsAt", f.termina ?: JSONObject.NULL).put("status", "SCHEDULED").put("category", f.categoria)
                .put("currency", "MXN").put("minPrice", "${f.precio}")
                .put("venue", JSONObject().put("name", f.sede).put("city", f.ciudad).put("address", "Avenida de Muestra 100"))
                .put("organization", JSONObject().put("name", f.cliente).put("verified", true)).put("refundable", false).put("transferAllowed", true)
                .put("storefront", JSONObject().put("maxPerOrder", 6)).put("offers", JSONArray(ofertas)).put("sale", venta(f))
                .put("saleMode", if (conMapa) "map" else "general").put("queueEnabled", false),
            f.host,
        )
    }

    fun sesion(p: Puesto): Sesion = when (p) {
        Puesto.Comprador -> Sesion("ana@ejemplo.com", "Ana Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Artista -> Sesion("banda@ejemplo.com", "Banda Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Acceso -> Sesion("puerta@ejemplo.com", "Luis Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Taquilla -> Sesion("taquilla@ejemplo.com", "Marta Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Recinto -> Sesion("recinto@ejemplo.com", "Jorge Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Organizador -> Sesion("organiza@ejemplo.com", "Rosa Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Administrador -> Sesion("admin@ejemplo.com", "Iván Prueba", "demo", verificada = true, rol = p.clave)
        Puesto.Plataforma -> Sesion("equipo@ejemplo.com", "Equipo Prueba", "demo", verificada = true, rol = p.clave)
    }

    /** `mobile/bootstrap` de muestra: la plataforma ve los cuatro eventos; un cliente, el suyo. */
    fun trabajo(p: Puesto): Trabajo {
        val permisos = when (p) {
            Puesto.Acceso -> listOf("event:read", "ticket:scan")
            Puesto.Taquilla -> listOf("event:read", "order:read", "order:write", "payment:read", "ticket:scan")
            Puesto.Recinto -> listOf("analytics:read", "event:read", "ticket:scan", "venue:manage")
            else -> listOf("analytics:read", "event:read", "order:read", "ticket:scan")
        }
        val suyos = if (p == Puesto.Plataforma) fichas else fichas.filter { it.host == HOST_ROCK }
        return Trabajo.leer(
            JSONObject().put("permissions", JSONArray(permisos))
                .put(
                    "organization",
                    if (p == Puesto.Plataforma) JSONObject.NULL else JSONObject().put("name", "Noche de Rock").put("hosts", JSONObject().put("boxoffice", "taquilla.$HOST_ROCK")),
                )
                .put(
                    "events",
                    JSONArray(
                        suyos.map { f ->
                            JSONObject().put("title", f.titulo).put("status", "SCHEDULED").put("startsAt", f.inicia).put("endsAt", f.termina ?: JSONObject.NULL)
                                .put("station", when (p) { Puesto.Acceso -> "Puerta 2"; Puesto.Taquilla -> "Taquilla norte"; else -> JSONObject.NULL })
                                .put("organization", JSONObject().put("name", f.cliente))
                        },
                    ),
                ),
        )
    }
}
