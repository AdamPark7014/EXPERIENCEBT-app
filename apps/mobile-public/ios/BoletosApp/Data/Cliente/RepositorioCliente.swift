import Foundation

/// Carga la `ConfigCliente` de un host: copia empaquetada → cache del teléfono → API (*stale-while-revalidate*).
///
/// - Al abrir se pinta de inmediato con la cache (o la copia empaquetada: la Feria la trae siempre) y se refresca en
///   segundo plano si la copia tiene más de 6 h, o al volver a primer plano si pasaron más de 30 min.
/// - `GET /tenant/current` y `GET /tenant/storefront-page?slug=` en paralelo contra el host del cliente.
/// - Un 404 «Tenant not found» o una caída no tumban la app: se queda la copia.
struct RepositorioCliente {
    static let vigencia: TimeInterval = 6 * 3600
    static let vigenciaPrimerPlano: TimeInterval = 30 * 60

    private static var carpeta: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("clientes", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static func archivo(_ host: String) -> URL {
        let seguro = host.lowercased().filter { $0.isLetter || $0.isNumber || $0 == "." || $0 == "-" }
        return carpeta.appendingPathComponent("\(seguro).json")
    }

    /// La copia empaquetada (`Resources/Clientes/{host}.json`) o, sin ella, una config vacía del host.
    static func empaquetada(_ host: String) -> ConfigCliente {
        guard let url = Bundle.main.url(forResource: host.lowercased(), withExtension: "json"),
              let datos = try? Data(contentsOf: url),
              let a = try? JsonApi.decodificador.decode(ArchivoCliente.self, from: datos) else {
            return ConfigCliente(host: host)
        }
        return ConfigCliente(host: host, tenant: a.current, publica: a.storefront, build: a.app, obtenidaEn: nil)
    }

    /// Lo mejor que hay sin red: la cache del teléfono sobre la copia empaquetada (el bloque `app` siempre es el de
    /// la build).
    static func local(_ host: String) -> ConfigCliente {
        var config = empaquetada(host)
        guard let datos = try? Data(contentsOf: archivo(host)),
              let a = try? JsonApi.decodificador.decode(ArchivoCliente.self, from: datos),
              a.host.caseInsensitiveCompare(host) == .orderedSame else { return config }
        if let t = a.current { config.tenant = t }
        if let p = a.storefront { config.publica = combinar(p, sobre: config.publica) }
        config.obtenidaEn = a.obtenidaEn.map { Date(timeIntervalSince1970: $0 / 1000) }
        return config
    }

    /// ¿Toca refrescar? Sin copia de la API, siempre.
    static func vencida(_ config: ConfigCliente, primerPlano: Bool = false, ahora: Date = .now) -> Bool {
        guard let en = config.obtenidaEn else { return true }
        return ahora.timeIntervalSince(en) > (primerPlano ? vigenciaPrimerPlano : vigencia)
    }

    /// Pide la marca y la ficha y, si llegó algo bueno, lo guarda en la cache. Lanza si no llegó nada.
    static func refrescar(_ base: ConfigCliente) async throws -> ConfigCliente {
        let api = Api(host: base.host)
        // En paralelo: la marca y la ficha con el slug de la copia; si la marca trae otro slug, se vuelve a pedir.
        let slugPrevio = base.slug
        async let actualPedida = pedir(api, "/tenant/current")
        async let paginaPedida = pedirPagina(api, slugPrevio)
        let actual = await actualPedida
        var paginaCruda = await paginaPedida
        let tenant = actual.flatMap { try? JsonApi.decodificador.decode(TenantActual.self, from: $0) }
        let slug = tenant?.theme?.subdomain ?? tenant?.slug ?? slugPrevio
        if slug != slugPrevio { paginaCruda = await pedirPagina(api, slug) }
        let publica = paginaCruda.flatMap { try? JsonApi.decodificador.decode(PaginaPublica.self, from: $0) }
        guard tenant != nil || publica != nil else {
            throw ApiError(status: 0, mensaje: "No pudimos cargar \(base.nombre). Revisa tu conexión.")
        }

        var nueva = base
        if let tenant { nueva.tenant = tenant }
        if let publica { nueva.publica = combinar(publica, sobre: base.publica) }
        nueva.obtenidaEn = .now
        guardar(host: base.host, actual: tenant != nil ? actual : nil, pagina: publica != nil ? paginaCruda : nil,
                previo: archivo(base.host))
        return nueva
    }

    private static func pedir(_ api: Api, _ ruta: String) async -> Data? { try? await api.crudo(ruta) }

    private static func pedirPagina(_ api: Api, _ slug: String?) async -> Data? {
        guard let slug, !slug.isEmpty else { return nil }
        return await pedir(api, "/tenant/storefront-page?slug=\(Api.consulta(slug))")
    }

    /// La ficha nueva manda; si el cliente aún no publica (`page = null`), se conserva la de la copia (la Feria trae
    /// su editorial en la build, no en la ficha).
    private static func combinar(_ nueva: PaginaPublica, sobre vieja: PaginaPublica?) -> PaginaPublica {
        var r = nueva
        if r.page == nil { r.page = vieja?.page }
        if r.facts == nil { r.facts = vieja?.facts }
        return r
    }

    /// Escribe `{host, obtenidaEn, current, storefront}` con las respuestas crudas (lo que no llegó se conserva).
    private static func guardar(host: String, actual: Data?, pagina: Data?, previo: URL) {
        var objeto: [String: Any] = [:]
        if let datos = try? Data(contentsOf: previo), let o = try? JSONSerialization.jsonObject(with: datos) as? [String: Any] {
            objeto = o
        }
        objeto["host"] = host
        objeto["version"] = ConfigCliente.version
        objeto["obtenidaEn"] = (Date.now.timeIntervalSince1970 * 1000).rounded()
        if let actual, let o = try? JSONSerialization.jsonObject(with: actual) { objeto["current"] = o }
        if let pagina, let o = try? JSONSerialization.jsonObject(with: pagina) { objeto["storefront"] = o }
        guard let datos = try? JSONSerialization.data(withJSONObject: objeto) else { return }
        try? datos.write(to: previo, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
