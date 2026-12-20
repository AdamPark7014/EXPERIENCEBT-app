import Foundation

/// Página de venta armada por la IA del panel (`StorefrontPage` de `packages/shared/src/storefront-page.ts`,
/// `STOREFRONT_PAGE_VERSION = 1`), leída a la defensiva: una sección que esta versión no conoce no se pinta, un
/// ícono desconocido es `star`, una imagen cuyo `asset` no existe se ignora y los textos se recortan a los límites.
struct PaginaIA: Decodable, Equatable {
    struct Tema: Decodable, Equatable {
        @Suave var fontPair: String?
        @Suave var surface: String?
        @Suave var hero: String?
    }

    struct Imagen: Decodable, Equatable {
        let asset: String
        @Suave var alt: String?
    }

    struct Heroe: Decodable, Equatable {
        @Suave var kicker: String?
        @Suave var titleLight: String?
        @Suave var titleBold: String?
        @Suave var intro: String?
        @Suave var secondaryLabel: String?
        @Suave var secondaryTarget: String?
        @Suave var image: Imagen?
    }

    struct Cifra: Decodable, Equatable { let value: String; let label: String }
    struct Destacado: Decodable, Equatable { @Suave var icon: String?; let name: String; @Suave var blurb: String? }
    struct Dato: Decodable, Equatable { @Suave var icon: String?; let text: String }
    struct Entrada: Decodable, Equatable { @Suave var date: String?; let label: String }
    struct Proximo: Decodable, Equatable { let name: String; @Suave var blurb: String?; @Suave var tag: String? }
    struct Pregunta: Decodable, Equatable, Identifiable {
        let q: String
        let a: String
        var id: String { q }
    }
    struct Programa: Decodable, Equatable { @Suave var time: String?; let title: String; @Suave var detail: String? }
    struct Detalle: Decodable, Equatable { let title: String; @Suave var detail: String? }

    /// Una sección de `page.sections`, por `type`.
    enum Seccion: Equatable, Identifiable {
        case stats(id: String, items: [Cifra], note: String?)
        case highlights(id: String, variant: String, title: String?, lead: String?, image: Imagen?, items: [Destacado])
        case feature(id: String, title: String, accent: String?, image: Imagen?, facts: [Dato])
        case schedule(id: String, title: String?, note: String?, entries: [Entrada])
        case tickets(id: String, title: String?, perks: [String], upcoming: [Proximo])
        case arrive(id: String, title: String?, image: Imagen?, hours: String?, transport: String?, faq: [Pregunta], notice: String?)
        /// `type: "final"` (llamado a comprar del cierre).
        case cierre(id: String, title: String)
        case lineup(id: String, title: String?, note: String?, entries: [Entrada])
        case gallery(id: String, title: String?, lead: String?)
        case band(id: String, title: String, lead: String?, image: Imagen?)
        case marquee(id: String, words: [String])
        /// Tipo nuevo o sección rota: no se pinta (se registra `seccion_desconocida:{type}`).
        case desconocida(tipo: String)

        var id: String {
            switch self {
            case let .stats(id, _, _), let .highlights(id, _, _, _, _, _), let .feature(id, _, _, _, _),
                 let .schedule(id, _, _, _), let .tickets(id, _, _, _), let .arrive(id, _, _, _, _, _, _),
                 let .cierre(id, _), let .lineup(id, _, _, _), let .gallery(id, _, _), let .band(id, _, _, _),
                 let .marquee(id, _):
                return id
            case let .desconocida(tipo): return "desconocida-\(tipo)"
            }
        }
    }

    struct Info: Decodable, Equatable {
        @Suave var about: [String]?
        @Suave var audience: String?
        @Suave var program: [Programa]?
        @Suave var transport: [Detalle]?
        @Suave var rules: [String]?
        @Suave var faq: [Pregunta]?
        @Suave var host: String?
        @Suave var services: [Detalle]?

        var tieneEvento: Bool { !(about ?? []).isEmpty || !(program ?? []).isEmpty || !(audience ?? "").isEmpty }
        var tieneLlegar: Bool { !(transport ?? []).isEmpty || !(services ?? []).isEmpty }
        var tienePreguntas: Bool { !(faq ?? []).isEmpty || !(rules ?? []).isEmpty }
    }

    /// Versión de esquema que esta app sabe pintar.
    static let versionSoportada = 1

    @Suave var version: Int?
    @Suave var theme: Tema?
    @Suave var hero: Heroe?
    var sections: [Seccion]
    @Suave var info: Info?

    /// `page.version > 1`: la app pinta la página básica con `info` (si se puede leer) y ofrece la web.
    var versionNueva: Bool { (version ?? 1) > Self.versionSoportada }

    /// Secciones que se pintan (sin las desconocidas). Con versión nueva, ninguna.
    var seccionesVisibles: [Seccion] {
        versionNueva ? [] : sections.filter { if case .desconocida = $0 { return false }; return true }
    }

    /// FAQ de `info.faq` + `arrive.faq`, sin repetir pregunta.
    var preguntas: [Pregunta] {
        var vistas = Set<String>()
        var todas = info?.faq ?? []
        for s in sections { if case let .arrive(_, _, _, _, _, faq, _) = s { todas += faq } }
        return todas.filter { vistas.insert($0.q.lowercased()).inserted }
    }

    /// Beneficios del boleto (`tickets.perks`).
    var beneficios: [String] {
        for s in sections { if case let .tickets(_, _, perks, _) = s, !perks.isEmpty { return perks } }
        return []
    }

    enum CodingKeys: String, CodingKey { case version, theme, hero, sections, info }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        _version = try c.decode(Suave<Int>.self, forKey: .version)
        _theme = try c.decode(Suave<Tema>.self, forKey: .theme)
        _hero = try c.decode(Suave<Heroe>.self, forKey: .hero)
        _info = try c.decode(Suave<Info>.self, forKey: .info)
        let crudas = (try? c.decodeIfPresent([SeccionCruda].self, forKey: .sections)) ?? nil
        sections = (crudas ?? []).map(\.seccion)
        #if DEBUG
        for s in sections { if case let .desconocida(tipo) = s { print("seccion_desconocida:\(tipo)") } }
        #endif
    }
}

/// Decodifica una sección sin tumbar la página: cualquier error → `.desconocida`.
private struct SeccionCruda: Decodable {
    let seccion: PaginaIA.Seccion

    private enum K: String, CodingKey {
        case type, id, items, note, variant, title, lead, image, accent, facts, entries, perks, upcoming, hours, transport, faq, notice, words
    }

    init(from decoder: Decoder) throws {
        guard let c = try? decoder.container(keyedBy: K.self) else { seccion = .desconocida(tipo: "?"); return }
        let tipo = (try? c.decode(String.self, forKey: .type)) ?? "?"
        let id = (try? c.decode(String.self, forKey: .id)) ?? UUID().uuidString
        func txt(_ k: K, _ limite: Int = 60) -> String? {
            guard let s = try? c.decode(String.self, forKey: k) else { return nil }
            let t = Recorte.palabras(s, limite)
            return t.isEmpty ? nil : t
        }
        func lista<T: Decodable>(_ k: K, _ tipo: T.Type) -> [T] {
            // Elemento roto → se omite ese elemento, no la sección.
            ((try? c.decode([Suave<T>].self, forKey: k)) ?? []).compactMap(\.wrappedValue)
        }
        let imagen = try? c.decode(PaginaIA.Imagen.self, forKey: .image)
        switch tipo {
        case "stats":
            let items = lista(.items, PaginaIA.Cifra.self)
            seccion = items.isEmpty ? .desconocida(tipo: tipo) : .stats(id: id, items: Array(items.prefix(4)), note: txt(.note, 30))
        case "highlights":
            let items = lista(.items, PaginaIA.Destacado.self)
            seccion = items.isEmpty ? .desconocida(tipo: tipo)
                : .highlights(id: id, variant: txt(.variant) ?? "a", title: txt(.title, 7), lead: txt(.lead, 30), image: imagen,
                              items: Array(items.prefix(6)))
        case "feature":
            guard let titulo = txt(.title, 7) else { seccion = .desconocida(tipo: tipo); return }
            seccion = .feature(id: id, title: titulo, accent: txt(.accent, 4), image: imagen, facts: Array(lista(.facts, PaginaIA.Dato.self).prefix(4)))
        case "schedule", "lineup":
            let entradas = lista(.entries, PaginaIA.Entrada.self)
            if entradas.isEmpty { seccion = .desconocida(tipo: tipo); return }
            seccion = tipo == "schedule"
                ? .schedule(id: id, title: txt(.title, 7), note: txt(.note, 30), entries: Array(entradas.prefix(24)))
                : .lineup(id: id, title: txt(.title, 7), note: txt(.note, 30), entries: Array(entradas.prefix(24)))
        case "tickets":
            seccion = .tickets(id: id, title: txt(.title, 7), perks: Array(lista(.perks, String.self).prefix(4)),
                               upcoming: Array(lista(.upcoming, PaginaIA.Proximo.self).prefix(3)))
        case "arrive":
            seccion = .arrive(id: id, title: txt(.title, 7), image: imagen, hours: txt(.hours, 14), transport: txt(.transport, 14),
                              faq: Array(lista(.faq, PaginaIA.Pregunta.self).prefix(5)), notice: txt(.notice, 35))
        case "final":
            guard let titulo = txt(.title, 7) else { seccion = .desconocida(tipo: tipo); return }
            seccion = .cierre(id: id, title: titulo)
        case "gallery":
            seccion = .gallery(id: id, title: txt(.title, 7), lead: txt(.lead, 30))
        case "band":
            guard let titulo = txt(.title, 9) else { seccion = .desconocida(tipo: tipo); return }
            seccion = .band(id: id, title: titulo, lead: txt(.lead, 30), image: imagen)
        case "marquee":
            let palabras = lista(.words, String.self)
            seccion = palabras.isEmpty ? .desconocida(tipo: tipo) : .marquee(id: id, words: Array(palabras.prefix(12)))
        default:
            seccion = .desconocida(tipo: tipo)
        }
    }
}

/// Recorte defensivo a los límites de palabras de `PAGE_LIMITS` (por si una ficha vieja viene larga).
enum Recorte {
    static func palabras(_ texto: String, _ maximo: Int) -> String {
        let limpio = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        let partes = limpio.split(whereSeparator: \.isWhitespace)
        guard partes.count > maximo else { return limpio }
        return partes.prefix(maximo).joined(separator: " ") + "…"
    }
}

/// Datos reales del evento principal del cliente (`facts`): precios, fechas y sede nunca salen de la ficha.
struct HechosEvento: Decodable, Equatable {
    struct Sede: Decodable, Equatable {
        @Suave var name: String?
        @Suave var city: String?
        @Suave var state: String?
        @Suave var address: String?
        @Suave var mapsUrl: String?
    }
    struct OfertaHecho: Decodable, Equatable {
        @Suave var zone: String?
        let name: String
        @Suave var price: Monto?
        @Suave var description: String?
        @Suave var available: Bool?
    }

    @Suave var orgName: String?
    @Suave var eventName: String?
    @Suave var eventSlug: String?
    @Suave var startsAt: String?
    @Suave var endsAt: String?
    @Suave var timezone: String?
    @Suave var showtimes: [String]?
    @Suave var venue: Sede?
    @Suave var offers: [OfertaHecho]?

    var inicia: Date? { JsonApi.fecha(startsAt) }
    var termina: Date? { JsonApi.fecha(endsAt) }
}
