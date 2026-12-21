#if DEBUG
import Foundation

/// Cliente de muestra para las capturas del capataz (`-cliente demo`, `-inicio cartelera`): una marca, una ficha IA
/// con todas las secciones (y una de tipo inventado, que no debe pintarse) y una cartelera con estados de venta
/// distintos. Todo es falso y no sale de las builds de depuración. Las imágenes son del catálogo de la app.
enum ClienteDemo {
    static let host = "forodemo.experiencebt.com.mx"

    /// `amarilla` (#FFD400), `negra` (#000000 + gris) o `roja` (#D0021B, por omisión): las marcas de prueba del plan.
    static func colores(_ marca: String?) -> (String, String, String?) {
        switch marca {
        case "amarilla": return ("#FFD400", "#FFD400", nil)
        case "negra": return ("#000000", "#6b6b6b", nil)
        default: return ("#D0021B", "#D0021B", nil)
        }
    }

    static func config(marca: String?) -> ConfigCliente {
        let (p, s, a) = colores(marca)
        let acento = a.map { "\"\($0)\"" } ?? "null"
        let json = """
        {"host":"\(host)","current":{"id":"demo-org","name":"Foro Luna","slug":"forodemo","coverUrl":null,
         "theme":{"primaryColor":"\(p)","secondaryColor":"\(s)","accentColor":\(acento),"displayName":"Foro Luna",
          "wordmark":"FORO LUNA","supportEmail":"ayuda@example.com","subdomain":"forodemo","featureFlags":{"app":{"busqueda":true}}}},
         "storefront":\(pagina)}
        """
        guard let a = try? JsonApi.decodificador.decode(ArchivoCliente.self, from: Data(json.utf8)) else { return ConfigCliente(host: host) }
        return ConfigCliente(host: host, tenant: a.current, publica: a.storefront, build: nil, obtenidaEn: .now)
    }

    /// Ficha IA de muestra (mismo contrato que `PublicStorefrontPage`).
    static let pagina = """
    {"page":{"version":1,"theme":{"fontPair":"elegante","surface":"oscuro","hero":"foto","motif":"ninguno"},
      "hero":{"kicker":"Temporada 2027","titleLight":"Noche de","titleBold":"Jazz en el Foro","intro":"Tres horas de jazz en vivo con big band, invitados sorpresa y coctelería de autor en el corazón de Puebla.","secondaryLabel":"Ver programa","secondaryTarget":"programa","image":{"asset":"cover","alt":"Escenario del Foro Luna con luces cálidas"}},
      "sections":[
        {"type":"stats","id":"cifras","items":[{"value":"3 h","label":"de música"},{"value":"18","label":"músicos"},{"value":"600","label":"lugares"}],"note":"Funciones con cupo limitado."},
        {"type":"highlights","id":"vivir","variant":"a","navLabel":"Qué vivir","title":"Qué vas a vivir","lead":"Una noche completa, de la primera nota al último brindis.","image":null,
         "items":[{"icon":"music","name":"Big band en vivo","blurb":"Dieciocho músicos sobre el escenario."},{"icon":"drink","name":"Coctelería de autor","blurb":"Barra abierta a la carta toda la noche."},{"icon":"star","name":"Invitados sorpresa","blurb":"Cada función trae a un solista distinto."}]},
        {"type":"video","id":"inventado","url":"https://example.com/v.mp4"},
        {"type":"feature","id":"zona","navLabel":"Zona VIP","title":"La mejor vista del foro","accent":"VIP","image":{"asset":"photo:0","alt":"Mesas frente al escenario"},
         "facts":[{"icon":"seat","text":"Mesa numerada frente al escenario"},{"icon":"drink","text":"Dos bebidas incluidas"},{"icon":"parking","text":"Estacionamiento preferente"}],"flip":false,"variant":"a"},
        {"type":"schedule","id":"programa","navLabel":"Programa","title":"Programa de la noche","note":"Horarios aproximados.","entries":[{"date":"2027-03-11","label":"19:30 · Puertas y coctel de bienvenida"},{"date":"2027-03-11","label":"20:30 · Primer set con la big band"},{"date":"2027-03-11","label":"22:00 · Invitado sorpresa"}]},
        {"type":"tickets","id":"boletos","navLabel":"Boletos","title":"Elige tu lugar","perks":["Boleto digital con QR dinámico","Acceso preferente por puerta 2","Guardarropa incluido"],"upcoming":[{"name":"Abono de temporada","blurb":"Cuatro noches de jazz","tag":"Próximamente"}]},
        {"type":"arrive","id":"llegar","navLabel":"Cómo llegar","title":"Cómo llegar","image":null,"hours":"Puertas 19:30 · Inicio 20:30","transport":"RUTA línea 2, parada Los Fuertes. Estacionamiento en la explanada.","faq":[{"q":"¿Hay estacionamiento?","a":"Sí, en la explanada del foro, con costo aparte."},{"q":"¿Pueden entrar menores?","a":"Sí, a partir de 12 años acompañados de un adulto."}],"notice":"El acceso cierra a las 21:00 para no interrumpir la función."},
        {"type":"gallery","id":"galeria","navLabel":"Galería","title":"Así se vive","lead":"Fotos de la temporada pasada."},
        {"type":"band","id":"frase","title":"Una noche que suena distinto","lead":"Reserva tu mesa antes de que se agote.","image":{"asset":"photo:1","alt":"Público aplaudiendo"}},
        {"type":"marquee","id":"artistas","words":["Big band","Swing","Bebop","Latin jazz","Soul","Blues"]},
        {"type":"final","id":"cierre","title":"Tu mesa te está esperando"}],
      "info":{"about":["Noche de Jazz es la temporada anual del Foro Luna.","Cada función reúne a una big band con un invitado distinto."],"audience":"Para mayores de 12 años.","program":[{"time":"19:30","title":"Puertas","detail":"Coctel de bienvenida"},{"time":"20:30","title":"Función","detail":"Big band e invitado"}],
        "transport":[{"title":"Transporte público","detail":"RUTA línea 2, parada Los Fuertes."},{"title":"Auto","detail":"Estacionamiento en la explanada, con costo."}],
        "rules":["No se permite introducir alimentos.","Prohibido fumar dentro del foro."],
        "faq":[{"q":"¿Puedo cambiar mi fecha?","a":"No, cada boleto es para la función que elegiste."},{"q":"¿Hay reembolsos?","a":"Solo si se cancela la función."},{"q":"¿Necesito imprimir mi boleto?","a":"No, muestra tu QR desde la app."}],
        "stats":[],"host":"Foro Luna","services":[{"title":"Guardarropa","detail":"Junto a la puerta 2."},{"title":"Barra y cocina","detail":"Coctelería, tapas y opciones sin alcohol."},{"title":"Accesibilidad","detail":"Rampa en la puerta 1 y lugares para silla de ruedas."}]},
      "seo":{"title":"Noche de Jazz","description":"Jazz en vivo"},"sources":[],"pending":[]},
     "preview":false,
     "facts":{"orgName":"Foro Luna","eventName":"Noche de Jazz en el Foro","eventSlug":"noche-de-jazz-2027","startsAt":"2027-03-12T02:30:00Z","endsAt":"2027-03-12T05:30:00Z","timezone":"America/Mexico_City","showtimes":["20:30"],
      "venue":{"name":"Foro Luna","city":"Puebla","state":"Puebla","address":"Av. Ejército de Oriente 100, Los Fuertes","mapsUrl":"https://www.google.com/maps/search/?api=1&query=Foro+Luna+Puebla"},
      "offers":[]},
     "brand":{"name":"Foro Luna","wordmark":"FORO LUNA","logoUrl":null,"primary":"#D0021B","secondary":"#D0021B","accent":null},
     "assets":{"cover":"asset:foto_teatro","photo:0":"asset:foto_palenque","photo:1":"asset:feria_portada","photo:2":"asset:foto_llegar","photo:3":"asset:feria_rueda"}}
    """

    static func eventos(host: String) -> [Evento] {
        let json = """
        [{"id":"demo-jazz","slug":"noche-de-jazz-2027","title":"Noche de Jazz en el Foro","description":"Tres horas de jazz en vivo con big band, invitados sorpresa y coctelería de autor. Una noche completa en el Foro Luna, con mesas numeradas frente al escenario y zona general de pie.",
          "image":"asset:foto_teatro","startsAt":"2027-03-12T02:30:00Z","endsAt":"2027-03-12T05:30:00Z","doorsAt":"2027-03-12T01:30:00Z","status":"SCHEDULED","category":"MUSIC","minPrice":450,
          "sale":{"state":"ON_SALE","canPurchase":true,"message":null,"requiresCode":false},"queueEnabled":false,
          "venue":{"name":"Foro Luna","city":"Puebla","address":"Av. Ejército de Oriente 100"},"organization":{"name":"Foro Luna","slug":"forodemo","verified":true},
          "storefront":{"maxPerOrder":6,"legalText":"Boletos no reembolsables salvo cancelación. El organizador puede negar el acceso a quien no respete el reglamento del foro."},
          "refundable":false,"transferAllowed":false,
          "offers":[{"id":"of-vip","name":"Mesa VIP","zone":"vip","basePrice":"950.00","remainingQuantity":12,"isAvailable":true,"description":"Mesa frente al escenario, dos bebidas"},
                    {"id":"of-pref","name":"Preferente","zone":"preferente","basePrice":"650.00","remainingQuantity":80,"isAvailable":true},
                    {"id":"of-gen","name":"General de pie","zone":"general","basePrice":"450.00","remainingQuantity":200,"isAvailable":true},
                    {"id":"of-balcon","name":"Balcón","zone":"balcon","basePrice":"550.00","remainingQuantity":0,"isAvailable":false}]},
         {"id":"demo-comedia","slug":"comedia-sin-filtro","title":"Comedia sin filtro","image":"asset:foto_palenque","startsAt":"2027-04-03T03:00:00Z","status":"SCHEDULED","category":"STANDUP","minPrice":"380",
          "salesStartAt":"2027-02-01T18:00:00Z","sale":{"state":"ANNOUNCED","canPurchase":false},"venue":{"name":"Foro Luna","city":"Puebla"},
          "offers":[{"id":"of-com","name":"General","basePrice":"380","isAvailable":true}]},
         {"id":"demo-festival","slug":"festival-primavera","title":"Festival de Primavera","image":"asset:feria_portada","startsAt":"2027-03-20T18:00:00Z","endsAt":"2027-03-22T05:00:00Z","status":"SCHEDULED","category":"FESTIVAL","minPrice":520,
          "sale":{"state":"PRESALE","canPurchase":true},"venue":{"name":"Explanada Los Fuertes","city":"Puebla"},
          "offers":[{"id":"of-fest","name":"Abono 3 días","basePrice":"1200","isAvailable":true},{"id":"of-fest1","name":"Un día","basePrice":"520","isAvailable":true}]},
         {"id":"demo-teatro","slug":"la-casa-de-los-espiritus","title":"La casa de los espíritus","image":"asset:foto_llegar","startsAt":"2027-03-14T02:00:00Z","status":"SCHEDULED","category":"THEATER","minPrice":300,
          "sale":{"state":"ON_SALE","canPurchase":true},"venue":{"name":"Teatro Principal","city":"Puebla"},
          "offers":[{"id":"of-teatro","name":"Luneta","basePrice":"300","remainingQuantity":6,"isAvailable":true}]},
         {"id":"demo-cancelado","slug":"gira-cancelada","title":"Gira de invierno","startsAt":"2027-03-30T03:00:00Z","status":"CANCELLED","category":"MUSIC","minPrice":600,
          "sale":{"state":"CANCELLED","canPurchase":false},"venue":{"name":"Auditorio Metropolitano","city":"Puebla"},"offers":[]},
         {"id":"demo-gala","slug":"gala-de-primavera","title":"Gala de Primavera","image":"asset:foto_teatro","startsAt":"2027-04-25T02:30:00Z","status":"SCHEDULED","category":"MUSIC","minPrice":450,
          "saleMode":"map","sale":{"state":"ON_SALE","canPurchase":true},"venue":{"name":"Auditorio Demo","city":"Puebla"},"storefront":{"maxPerOrder":6},
          "offers":[{"id":"o-vip","name":"VIP","zone":"VIP","basePrice":"900","remainingQuantity":40,"isAvailable":true},
                    {"id":"o-gen","name":"General","zone":"G","basePrice":"450","remainingQuantity":300,"isAvailable":true},
                    {"id":"o-pal","name":"Palco","zone":"P","basePrice":"1500","remainingQuantity":0,"isAvailable":false}]}]
        """
        return (try? JsonApi.decodificador.decode([Evento].self, from: Data(json.utf8))) ?? []
    }

    /// Butacas de muestra: una de cada cuatro ocupada.
    static func butacas(_ mapa: Data, ofertas: [Oferta], ofertaId: String) -> [Butaca] {
        guard let zona = ofertas.first(where: { $0.id == ofertaId })?.zone,
              let raiz = (try? JSONSerialization.jsonObject(with: mapa)) as? [String: Any],
              let seccion = (raiz["sections"] as? [[String: Any]])?.first(where: { $0["slug"] as? String == zona }),
              let asientos = seccion["seats"] as? [[String: Any]] else { return [] }
        let boletos = asientos.enumerated().map { i, a in
            BoletoLugar(offerId: ofertaId, seatId: a["id"] as? String, row: nil, seatNumber: nil, status: (i * 7 + i / 5) % 4 != 0 ? "AVAILABLE" : "SOLD")
        }
        return LectorButacas.leer(mapa, ofertas: ofertas, ofertaId: ofertaId, boletos: boletos)
    }

    static var categorias: [Facetas.Categoria] {
        let json = #"[{"key":"MUSIC","count":2},{"key":"STANDUP","count":1},{"key":"FESTIVAL","count":1},{"key":"THEATER","count":1}]"#
        return (try? JsonApi.decodificador.decode([Facetas.Categoria].self, from: Data(json.utf8))) ?? []
    }

    /// Orden pagada del cliente de muestra: el pase con la marca del cliente y su QR dinámico de llave falsa.
    static func orden(host: String, marca: MarcaGuardada?) -> OrdenGuardada {
        let pases = PasesGuardados(
            rotationSeconds: 15, offsetMs: 0, algorithm: "qr-v2", startsAt: "2027-03-12T02:30:00Z", descargadosEn: .now,
            pases: [Pase(ticketId: "demo-tk-jz71ka", eventId: "demo-jazz", key: QrDinamico.vectorPrueba.key, status: "SOLD",
                         section: "Mesa VIP", row: nil, seatNumber: "12")]
        )
        var o = OrdenGuardada(host: host, publicId: "EBT-J4ZZ01", token: "", titulo: "Noche de Jazz en el Foro",
                              estado: "COMPLETED", codigos: [], guardadaEn: .now, pases: pases)
        o.eventoSlug = "noche-de-jazz-2027"
        o.inicia = JsonApi.fecha("2027-03-12T02:30:00Z")
        o.termina = JsonApi.fecha("2027-03-12T05:30:00Z")
        o.sede = "Foro Luna"
        o.marca = marca
        return o
    }
}
#endif
