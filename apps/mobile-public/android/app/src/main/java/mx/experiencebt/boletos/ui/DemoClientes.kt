package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.CamposCompra
import mx.experiencebt.boletos.data.ConfigPago
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.data.cliente.Facetas
import org.json.JSONArray
import org.json.JSONObject

/**
 * Clientes ficticios para las capturas del capataz (solo DEMO, ronda 9 §7): `-e cliente cartelera` (un cliente con
 * varios eventos, marca azul) y `-e cliente marca` (un cliente de un evento con marca amarilla y ficha IA completa).
 * Los nombres, sedes y precios son inventados y lo dicen; las fotos son las de la Feria empaquetadas.
 */
internal object DemoClientes {
    const val HOST_CARTELERA = "demo-cartelera.experiencebt.com.mx"
    const val HOST_MARCA = "demo-marca.experiencebt.com.mx"

    private val fotos = listOf("res:foto_teatro", "res:foto_palenque", "res:foto_llegar", "res:feria_portada")

    private fun eventoJson(i: Int, titulo: String, inicia: String, categoria: String, sede: String, precio: Int, estado: String, puede: Boolean, quedan: Int, mensaje: String? = null) =
        JSONObject()
            .put("id", "demo-ev-$i").put("slug", "demo-evento-$i").put("title", titulo)
            .put("description", "Evento de muestra para capturas. No está a la venta.")
            .put("image", fotos[i % fotos.size]).put("posterAspect", "4:5")
            .put("startsAt", inicia).put("status", "SCHEDULED")
            .put("sale", JSONObject().put("state", estado).put("canPurchase", puede).put("message", mensaje ?: JSONObject.NULL))
            .put("category", categoria).put("currency", "MXN").put("minPrice", "$precio")
            .put("venue", JSONObject().put("name", sede).put("city", "Puebla"))
            .put("organization", JSONObject().put("name", "Teatro Demo"))
            .put("offers", JSONArray().put(JSONObject().put("id", "o$i").put("name", "General").put("basePrice", "$precio").put("remainingQuantity", quedan).put("isAvailable", true)))

    private fun eventos(): JSONArray = JSONArray()
        .put(eventoJson(0, "Gala de Primavera", "2027-04-25T02:30:00.000Z", "MUSIC", "Auditorio Demo", 450, "ON_SALE", true, 320))
        .put(eventoJson(1, "Noche de Comedia", "2027-01-16T03:00:00.000Z", "COMEDY", "Foro Demo", 350, "ON_SALE", true, 12))
        .put(eventoJson(2, "Clásicos al Aire Libre", "2027-02-06T01:00:00.000Z", "MUSIC", "Jardín Demo", 280, "PRESALE", true, 500))
        .put(eventoJson(3, "Obra de Muestra", "2027-03-13T02:00:00.000Z", "THEATER", "Teatro Demo", 300, "ANNOUNCED", false, 200, "Venta 1 de febrero"))
        .put(eventoJson(4, "Taller de Fotografía", "2027-01-23T17:00:00.000Z", "WORKSHOP", "Estudio Demo", 600, "ON_SALE", true, 18))
        .put(eventoJson(5, "Festival Familiar", "2027-05-01T16:00:00.000Z", "FAMILY", "Parque Demo", 150, "ON_SALE", true, 900))

    fun cartelera(): ConfigCliente {
        val tenant = JSONObject(
            """{"id":"demo-org-1","name":"Teatro Demo","slug":"demo-cartelera","coverUrl":null,
               "theme":{"primaryColor":"#0A1F44","secondaryColor":"#1E88E5","accentColor":null,"displayName":"Teatro Demo",
                 "subdomain":"demo-cartelera","supportEmail":null,"featureFlags":{"app.inicio":"cartelera"}}}""",
        )
        val pagina = JSONObject().put("page", JSONObject.NULL).put(
            "facts",
            JSONObject().put("orgName", "Teatro Demo").put("eventName", "Gala de Primavera").put("eventSlug", "demo-evento-0")
                .put("startsAt", "2027-04-25T02:30:00.000Z").put("venue", JSONObject().put("name", "Auditorio Demo").put("city", "Puebla").put("state", "Puebla").put("address", "Calle de Muestra 123").put("mapsUrl", "")),
        ).put("assets", JSONObject())
        return ConfigCliente.deSobre(ConfigCliente.sobre(HOST_CARTELERA, tenant, pagina, eventos(), null, System.currentTimeMillis()))
    }

    fun estadoCartelera(c: ConfigCliente): EstadoCartelera = EstadoCartelera(
        eventos = c.eventos.orEmpty(),
        facetas = Facetas(listOf("Puebla" to 6), listOf("MUSIC" to 2, "COMEDY" to 1, "THEATER" to 1, "WORKSHOP" to 1, "FAMILY" to 1)),
        semana = c.eventos.orEmpty().filter { it.slug == "demo-evento-1" || it.slug == "demo-evento-4" },
        actualizadaEn = System.currentTimeMillis(),
    )

    fun marca(): ConfigCliente {
        val tenant = JSONObject(
            """{"id":"demo-org-2","name":"Circo Demo","slug":"demo-marca","coverUrl":null,
               "theme":{"primaryColor":"#FFD400","secondaryColor":"#1B1B1B","accentColor":null,"displayName":"Circo Demo",
                 "subdomain":"demo-marca","supportEmail":"ayuda@ejemplo.com","featureFlags":{}}}""",
        )
        val page = JSONObject(
            """{"version":1,"theme":{"fontPair":"festiva","surface":"oscuro","hero":"cartel","motif":"confeti"},
               "hero":{"kicker":"Gira de muestra","titleLight":"Circo","titleBold":"Demo","intro":"Acróbatas, payasos y música en vivo. Datos de muestra para capturas.",
                 "secondaryLabel":"Ver cartel","secondaryTarget":"cartel","image":null},
               "sections":[
                 {"type":"stats","id":"cifras","items":[{"value":"90 min","label":"de función"},{"value":"24","label":"artistas"},{"value":"3","label":"funciones"}],"note":"Datos de muestra."},
                 {"type":"highlights","id":"vivir","variant":"a","image":null,"navLabel":"","title":"Qué verás","lead":"",
                  "items":[{"icon":"sparkle","name":"Acróbatas","blurb":"Vuelos a doce metros sin red."},{"icon":"mask","name":"Payasos","blurb":"Humor para toda la familia."},{"icon":"music","name":"Banda en vivo","blurb":"Música original en cada acto."}]},
                 {"type":"feature","id":"carpa","navLabel":"","title":"Una carpa para 800 personas","accent":"800","image":{"asset":"photo:0","alt":"Carpa iluminada"},
                  "facts":[{"icon":"accessible","text":"Acceso para silla de ruedas"},{"icon":"parking","text":"Estacionamiento junto a la carpa"}],"flip":false,"variant":"a"},
                 {"type":"lineup","id":"cartel","navLabel":"","title":"Cartel","note":"","entries":[{"date":"2027-03-06","label":"Compañía Demo"},{"date":"2027-03-07","label":"Ensamble de Muestra"},{"date":"2027-03-08","label":"Función familiar"}]},
                 {"type":"tickets","id":"boletos","navLabel":"","title":"Boletos","perks":["Función completa","Asiento numerado"],"upcoming":[{"name":"Palco","blurb":"","tag":"Pronto"}]},
                 {"type":"arrive","id":"llegar","navLabel":"","title":"Cómo llegar","image":null,"hours":"Puertas una hora antes","transport":"Ruta 72 hasta la carpa",
                  "faq":[{"q":"¿Los niños pagan?","a":"Desde los 3 años. Datos de muestra."}],"notice":"Llega 30 minutos antes."},
                 {"type":"marquee","id":"cinta","words":["Acróbatas","Payasos","Malabares","Música"]},
                 {"type":"video","id":"nuevo"}],
               "info":{"about":["Un circo de muestra para revisar la app."],"audience":"Toda la familia","faq":[{"q":"¿Hay estacionamiento?","a":"Sí, junto a la carpa."}],"transport":[{"title":"Autobús","detail":"Ruta 72"},{"title":"Estacionamiento","detail":"Junto a la carpa, entrada por la calle lateral."}],"services":[{"title":"Zona de comida","detail":"Antojitos y bebidas dentro de la carpa."},{"title":"Accesibilidad","detail":"Rampa y lugares para silla de ruedas."}],"rules":["Sin comida del exterior","Bolsas chicas, menos de 30 cm"]},
               "seo":{"title":"","description":""},"sources":[],"pending":[]}""",
        )
        val pagina = JSONObject().put("page", page).put(
            "facts",
            JSONObject().put("orgName", "Circo Demo").put("eventName", "Circo Demo").put("eventSlug", "demo-circo")
                .put("startsAt", "2027-03-07T01:00:00.000Z").put("endsAt", "2027-03-09T04:00:00.000Z")
                .put("venue", JSONObject().put("name", "Carpa Demo").put("city", "Puebla").put("state", "Puebla").put("address", "Explanada de Muestra s/n").put("mapsUrl", ""))
                .put("offers", JSONArray().put(JSONObject().put("zone", "G").put("name", "General").put("price", 280).put("available", true))),
        ).put("assets", JSONObject().put("photo:0", "res:foto_teatro"))
        return ConfigCliente.deSobre(ConfigCliente.sobre(HOST_MARCA, tenant, pagina, null, null, System.currentTimeMillis()))
    }

    /** Evento con tres ofertas (una agotada), tope 6 y políticas, para el detalle genérico y la compra de varias ofertas. */
    fun evento(host: String, slug: String, titulo: String, conMapa: Boolean = false): Evento = Api.parseEvento(
        JSONObject(
            """{"id":"demo-ev","slug":"$slug","title":"$titulo","description":"Evento de muestra para las capturas del capataz. Los precios y lugares son inventados; nada aquí está a la venta.",
               "image":"res:foto_teatro","startsAt":"2027-04-25T02:30:00.000Z","doorsAt":"2027-04-25T01:30:00.000Z","status":"SCHEDULED","currency":"MXN","minPrice":"280",
               "venue":{"name":"Auditorio Demo","city":"Puebla","address":"Calle de Muestra 123"},
               "organization":{"name":"Teatro Demo","verified":true},"refundable":false,"transferAllowed":false,
               "storefront":{"maxPerOrder":6,"legalText":"Términos de muestra: sin reembolsos salvo cancelación."},
               "offers":[{"id":"o-vip","name":"VIP","zone":"VIP","basePrice":"900","remainingQuantity":40,"maxPerOrder":6,"isAvailable":true},
                         {"id":"o-gen","name":"General","zone":"G","basePrice":"450","remainingQuantity":300,"maxPerOrder":6,"isAvailable":true},
                         {"id":"o-pal","name":"Palco","zone":"P","basePrice":"1500","remainingQuantity":0,"maxPerOrder":4,"isAvailable":false}],
               "sale":{"state":"ON_SALE","canPurchase":true},"saleMode":"${if (conMapa) "map" else "general"}","queueEnabled":false}""",
        ),
        host,
    )

    val pago = ConfigPago("CENTUMPAY", lista = true, ventaApi = true)

    val campos = CamposCompra(nombreTitular = true, identificacion = false, preguntas = listOf(CamposCompra.Pregunta("Talla de playera", false)), maxPorOrden = 6)

    @Suppress("unused")
    private val categorias = Cartelera.CATEGORIAS
}
