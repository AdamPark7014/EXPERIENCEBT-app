import Foundation

/// De donde cuelga la API.
///
/// La API no tiene host propio: Traefik la enruta por `PathPrefix(/api)` dentro
/// de cada dominio del producto y Nest anade el prefijo global `api/v1`. De ahi
/// que la base sea `https://admin.experiencebt.com.mx/api/v1/` y no
/// `api.experiencebt…`. Si algun dia se levanta un host dedicado, se cambia
/// solo aqui — igual que en `build.gradle.kts` de Android.
enum ApiUrls {

    static let productionBase = "https://admin.experiencebt.com.mx/api/v1/"

    /// En Debug se puede apuntar a un backend local con la variable de entorno
    /// `EBT_API_BASE_URL` del esquema de Xcode (por ejemplo
    /// `http://localhost:4000/api/v1/`). En Release siempre es produccion.
    static let baseURLString: String = {
        #if DEBUG
        let override = ProcessInfo.processInfo.environment["EBT_API_BASE_URL"]?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if let override, !override.isEmpty {
            return override.hasSuffix("/") ? override : override + "/"
        }
        #endif
        return productionBase
    }()

    static let baseURL: URL = {
        URL(string: baseURLString) ?? URL(string: productionBase)!
    }()

    /// Origen del host que sirve la API (sin `/api/v1`). Los carteles y logos
    /// vienen como rutas relativas o absolutas; esto resuelve las relativas.
    static var origin: String {
        let base = baseURLString
        guard let range = base.range(of: "/api") else {
            return base.hasSuffix("/") ? String(base.dropLast()) : base
        }
        return String(base[base.startIndex..<range.lowerBound])
    }

    static func absolute(_ maybeRelative: String?) -> String {
        let url = (maybeRelative ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if url.isEmpty { return "" }
        if url.hasPrefix("http://") || url.hasPrefix("https://") { return url }
        let path = url.hasPrefix("/") ? url : "/" + url
        var base = origin
        while base.hasSuffix("/") { base = String(base.dropLast()) }
        return base + path
    }

    /// URL absoluta lista para `AsyncImage`; nil si no hay nada que pintar.
    static func imageURL(_ maybeRelative: String?) -> URL? {
        let absolute = absolute(maybeRelative)
        return absolute.isEmpty ? nil : URL(string: absolute)
    }
}
