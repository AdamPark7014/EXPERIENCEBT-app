import Foundation

/// De dónde llegó el comprador: `?de=instagram` (o `utm_source`) del enlace con que se abrió la app. Se guarda 7 días por
/// cliente, gana el último, y viaja en la orden como `source`. Mismas reglas que la tienda (apps/web/lib/origen.ts).
enum Origen {
    private static let vive: TimeInterval = 7 * 86_400
    private static func clave(_ host: String) -> String { "origen.\(host.lowercased())" }

    static func anotar(host: String, enlace: String, ahora: Date = .now) {
        guard let de = deEnlace(enlace) else { return }
        UserDefaults.standard.set(["de": de, "desde": ahora.timeIntervalSince1970] as [String: Any], forKey: clave(host))
    }

    static func de(host: String, ahora: Date = .now) -> String? {
        guard let o = UserDefaults.standard.dictionary(forKey: clave(host)), let de = o["de"] as? String, let desde = o["desde"] as? Double,
              ahora.timeIntervalSince1970 - desde < vive else { return nil }
        return de
    }

    static func deEnlace(_ enlace: String) -> String? {
        let q = URLComponents(string: enlace)?.queryItems ?? []
        func valor(_ n: String) -> String? { q.first { $0.name == n }?.value.flatMap { $0.isEmpty ? nil : $0 } }
        let limpio = (valor("de") ?? valor("utm_source") ?? "")
            .folding(options: .diacriticInsensitive, locale: Locale(identifier: "es_MX")).lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
        let de = String(limpio.prefix(40)).trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return de.isEmpty ? nil : de
    }
}
