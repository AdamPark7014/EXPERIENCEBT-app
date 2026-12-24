import Foundation

// MARK: - Respuestas de la API (por Host)

/// `GET /tenant/current`: marca del cliente que atiende ese host. `theme = nil` → cliente sin personalizar (canon).
struct TenantActual: Decodable, Equatable {
    struct Tema: Decodable, Equatable {
        @Suave var primaryColor: String?
        @Suave var secondaryColor: String?
        @Suave var accentColor: String?
        @Suave var logoUrl: String?
        @Suave var wordmarkLogoUrl: String?
        @Suave var displayName: String?
        @Suave var wordmark: String?
        @Suave var supportEmail: String?
        @Suave var subdomain: String?
        @Suave var customDomain: String?
        @Suave var featureFlags: JsonLibre?
    }
    @Suave var id: String?
    @Suave var name: String?
    @Suave var slug: String?
    @Suave var coverUrl: String?
    @Suave var theme: Tema?
}

/// `GET /tenant/storefront-page?slug=`: ficha IA (o `null`), datos reales, marca e imágenes.
struct PaginaPublica: Decodable, Equatable {
    struct Marca: Decodable, Equatable {
        @Suave var name: String?
        @Suave var wordmark: String?
        @Suave var logoUrl: String?
        @Suave var primary: String?
        @Suave var secondary: String?
        @Suave var accent: String?
    }
    @Suave var page: PaginaIA?
    @Suave var facts: HechosEvento?
    @Suave var brand: Marca?
    @Suave var assets: [String: String]?
}

// MARK: - Lo que solo trae la copia empaquetada de la build

/// Bloque `app` de `Resources/Clientes/{host}.json`: decisiones de la build que la API no guarda (acento fijo, inicio,
/// y el texto editorial del evento principal que la Feria ya tenía antes de la página IA). Nunca viene de la red.
struct AjustesBuild: Decodable, Equatable {
    struct AcentoFijo: Decodable, Equatable { let claro: String; let oscuro: String }
    /// `canon`: la build usa el acento del canon de la ronda 6 tal cual (la Feria: rosa mexicano) y no el de la API.
    @Suave var acento: String?
    /// Acento fijo de otra build de marca blanca (pasa por el contraste automático).
    @Suave var marcaFija: AcentoFijo?
    /// `evento` | `cartelera`: decisión de la build si el panel no la manda (`featureFlags.app.inicio`).
    @Suave var inicio: String?
    @Suave var evento: Editorial?
}

/// Texto editorial del evento principal (la Feria). Las imágenes son nombres del catálogo de la app o URLs.
struct Editorial: Decodable, Equatable {
    struct Vivencia: Decodable, Equatable, Identifiable {
        let titulo: String
        let texto: String
        let foto: String
        let etiqueta: String
        /// `info` | `mapa` | `comprar`.
        @Suave var accion: String?
        var id: String { titulo }
    }
    struct Atraccion: Decodable, Equatable, Identifiable {
        let nombre: String
        let texto: String
        let icono: String
        var id: String { nombre }
    }
    struct FilaDato: Decodable, Equatable, Identifiable {
        let icono: String
        let titulo: String
        let valor: String
        var id: String { titulo }
    }

    let slug: String
    let nombre: String
    @Suave var edicion: String?
    @Suave var lema: String?
    @Suave var fechas: String?
    @Suave var lugarCorto: String?
    @Suave var horarioCorto: String?
    @Suave var sede: String?
    @Suave var direccion: String?
    @Suave var mapsQuery: String?
    @Suave var portada: String?
    @Suave var aperturaPorOmision: String?
    @Suave var aperturaTexto: String?
    @Suave var ventaCerradaTexto: String?
    @Suave var avisoExclusividad: String?
    @Suave var beneficios: [String]?
    @Suave var etiquetaOferta: String?
    @Suave var vivenciasTitulo: String?
    @Suave var vivencias: [Vivencia]?
    @Suave var atraccionesTitulo: String?
    @Suave var atracciones: [Atraccion]?
    @Suave var filasHorario: [FilaDato]?
    @Suave var diaTitulo: String?
    /// Fila «Comparte…» de Info («Comparte la feria»).
    @Suave var compartir: String?
    @Suave var preguntas: [PaginaIA.Pregunta]?
}

/// Archivo de cliente (copia empaquetada y cache por host): las respuestas tal cual de la API + el bloque de la build.
struct ArchivoCliente: Decodable {
    let host: String
    /// Milisegundos desde 1970 de la última respuesta buena (0 = solo la copia empaquetada).
    @Suave var obtenidaEn: Double?
    @Suave var current: TenantActual?
    @Suave var storefront: PaginaPublica?
    @Suave var app: AjustesBuild?
}

// MARK: - ConfigCliente

/// Todo lo que la app necesita para pintarse con la marca y los datos de un cliente (`ronda-9` §4.1).
struct ConfigCliente: Equatable {
    struct Marca: Equatable { let primario: String; let secundario: String; let acento: String? }

    let host: String
    var tenant: TenantActual?
    var publica: PaginaPublica?
    var build: AjustesBuild?
    /// `nil` = solo la copia empaquetada (nunca habló con la API).
    var obtenidaEn: Date?

    static let nombrePlataforma = "ExperienceBT"

    /// Lo que se sabe de un cliente por la fila de su evento en la cartelera general, mientras baja su ficha.
    static func deEvento(_ t: Evento.Cliente) -> ConfigCliente { ConfigCliente(host: t.host.lowercased(), tenant: t.comoTenant) }

    /// Versión del esquema del archivo local (cambia si cambia `ArchivoCliente`).
    static let version = 1

    // MARK: Lo que leen las pantallas

    var orgId: String? { tenant?.id }
    /// Slug para `storefront-page`: el subdominio del tema o el slug de la organización.
    var slug: String? { tenant?.theme?.subdomain ?? tenant?.slug }
    var nombre: String {
        tenant?.theme?.displayName ?? tenant?.name ?? publica?.brand?.name ?? build?.evento?.nombre ?? host
    }
    var wordmark: String? { tenant?.theme?.wordmark ?? publica?.brand?.wordmark }
    var logoUrl: String? { absoluta(tenant?.theme?.wordmarkLogoUrl ?? tenant?.theme?.logoUrl ?? publica?.brand?.logoUrl) }
    var portadaUrl: String? { absoluta(publica?.assets?["cover"] ?? tenant?.coverUrl) }
    /// Fotografías de la ficha (`photo:N`), ya absolutas y sin su encuadre: lo que no es foto se trata como cartel con letras.
    var fotos: Set<String> {
        Set((publica?.assets ?? [:]).filter { $0.key.hasPrefix("photo:") }.compactMap { absoluta($0.value).map { EncuadreImagen.leer($0).src } })
    }
    var soporteCorreo: String? { tenant?.theme?.supportEmail.flatMap { $0.contains("@") ? $0 : nil } }
    var pagina: PaginaIA? { publica?.page }
    var hechos: HechosEvento? { publica?.facts }
    var editorial: Editorial? { build?.evento }
    var web: URL { URL(string: "https://\(host)")! }

    /// Marca de `theme` (con `theme = null` el cliente no se personalizó: canon neutro, aunque la ficha traiga el
    /// `#1f2a5c` por omisión).
    var marca: Marca? {
        guard let t = tenant?.theme, let p = t.primaryColor, MarcaCliente.rgb(p) != nil else { return nil }
        return Marca(primario: p, secundario: t.secondaryColor ?? p, acento: t.accentColor)
    }

    /// Imágenes de la ficha, ya absolutas.
    var imagenes: [String: String] {
        (publica?.assets ?? [:]).compactMapValues { absoluta($0) }
    }

    /// Slug del evento principal: el de la ficha (`facts.eventSlug`) o el de la build.
    var slugPrincipal: String? { hechos?.eventSlug ?? editorial?.slug }

    // MARK: Banderas `featureFlags.app.*` (llave anidada `{"app":{…}}` o plana `"app.x"`)

    func bandera(_ llave: String) -> JsonLibre? {
        guard let f = tenant?.theme?.featureFlags else { return nil }
        return f["app"]?[llave] ?? f["app.\(llave)"]
    }

    /// `evento` | `cartelera` | `nil` (decide el conteo de eventos).
    var inicioForzado: String? {
        let valor = bandera("inicio")?.texto ?? build?.inicio
        return ["evento", "cartelera"].contains(valor ?? "") ? valor : nil
    }

    func activa(_ llave: String, omision: Bool = false) -> Bool { bandera(llave)?.booleano ?? omision }

    // MARK: Utilidades

    /// URLs relativas de la API (`/api/v1/tenant/assets/...`) → absolutas contra el host. Solo `https` (o `asset:`,
    /// una imagen del catálogo de la app, para los datos de muestra).
    func absoluta(_ ruta: String?) -> String? {
        guard let ruta = ruta?.trimmingCharacters(in: .whitespaces), !ruta.isEmpty else { return nil }
        if ruta.hasPrefix("https://") || ruta.hasPrefix("asset:") { return ruta }
        if ruta.hasPrefix("/") { return "https://\(host)\(ruta)" }
        return nil
    }

    /// Imagen de la ficha por `asset` (`cover`, `photo:N`); `nil` si no existe.
    func imagen(_ ref: PaginaIA.Imagen?) -> String? {
        guard let ref else { return nil }
        return imagenes[ref.asset]
    }
}

// MARK: - Build

/// Ajustes de la build (Info.plist ← xcconfig del cliente): modo, host fijo y lista blanca de hosts.
enum Build {
    private static func valor(_ llave: String) -> String? {
        guard let v = Bundle.main.object(forInfoDictionaryKey: llave) as? String else { return nil }
        let t = v.trimmingCharacters(in: .whitespaces)
        // Sin sustituir (proyecto sin xcconfig): se ignora.
        return t.isEmpty || t.hasPrefix("$(") ? nil : t
    }

    /// `cliente` (host fijo, marca blanca) o `marketplace` (la app ExperienceBT, con los eventos de todos).
    static var modo: String { valor("EBTModo") ?? "cliente" }
    static var marketplace: Bool { modo == "marketplace" }

    /// Host de un enlace propio (`experiencebt://…`) que no lo trae: son de cuando la app solo era de la Feria.
    static var hostEnlaces: String { marketplace ? Catalogo.hostFeria : hostFijo }

    /// Host del cliente de esta app. Sin xcconfig, la Feria (la app que ya existía).
    static var hostFijo: String { valor("EBTHostFijo") ?? Catalogo.hostFeria }

    /// Patrones permitidos (`feriapuebla.experiencebt.com.mx`, `*.experiencebt.com.mx`), separados por espacios.
    static var hostsPermitidos: [String] {
        let lista = (valor("EBTHosts") ?? "").split(whereSeparator: \.isWhitespace).map { String($0).lowercased() }
        return lista.isEmpty ? [hostFijo.lowercased()] : lista
    }

    /// Nunca se sigue un host de un enlace que no esté en la lista de la build. `admin.`, `www.` y el dominio
    /// corporativo no atienden tiendas («Tenant not found»).
    static func permitido(_ host: String?) -> Bool {
        guard let h = host?.lowercased(), !h.isEmpty, !h.hasPrefix("admin."), !h.hasPrefix("www.") else { return false }
        if h == hostFijo.lowercased() { return true }
        return hostsPermitidos.contains { patron in
            if patron.hasPrefix("*.") {
                let sufijo = String(patron.dropFirst(1))
                return h.hasSuffix(sufijo) && h.count > sufijo.count && !h.dropLast(sufijo.count).contains(".")
            }
            return patron == h
        }
    }
}
