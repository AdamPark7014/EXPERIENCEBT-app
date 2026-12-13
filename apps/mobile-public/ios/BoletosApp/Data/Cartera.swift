import Foundation

/// Orden guardada en el teléfono: enlace con token (el del correo) y los QR ya
/// descargados, para que en la puerta se abran sin señal.
struct OrdenGuardada: Codable, Identifiable, Equatable {
    let host: String
    let publicId: String
    var token: String
    var titulo: String
    var estado: String
    var codigos: [String]
    let guardadaEn: Date

    var id: String { publicId }
    var pagada: Bool { estado == "COMPLETED" }
    var evento: EventoCatalogo? { Catalogo.porHost(host) }
}

/// Persistencia en un archivo protegido del contenedor de la app (no viaja a iCloud).
struct Cartera {
    private let archivo: URL = {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var url = dir.appendingPathComponent("boletos.json")
        var valores = URLResourceValues()
        valores.isExcludedFromBackup = true
        try? url.setResourceValues(valores)
        return url
    }()

    func leer() -> [OrdenGuardada] {
        guard let datos = try? Data(contentsOf: archivo) else { return [] }
        return (try? JSONDecoder().decode([OrdenGuardada].self, from: datos)) ?? []
    }

    func escribir(_ lista: [OrdenGuardada]) {
        guard let datos = try? JSONEncoder().encode(lista) else { return }
        try? datos.write(to: archivo, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Lee `https://{host}/orders/{id}?token=…` o `experiencebt://orden/{id}?token=…&host=…`.
    static func leerEnlace(_ texto: String) -> (host: String, id: String, token: String)? {
        let inicios = ["https://", "http://", "experiencebt://"].compactMap { texto.range(of: $0)?.lowerBound }
        guard let inicio = inicios.min() else { return nil }
        let limpio = String(texto[inicio...]).split(whereSeparator: \.isWhitespace).first.map(String.init) ?? ""
        guard let comp = URLComponents(string: limpio),
              let token = comp.queryItems?.first(where: { $0.name == "token" })?.value, !token.isEmpty else { return nil }
        let segmentos = comp.path.split(separator: "/").map(String.init)
        switch comp.scheme {
        case "https", "http":
            guard let host = comp.host, Catalogo.porHost(host) != nil,
                  let i = segmentos.firstIndex(of: "orders"), i + 1 < segmentos.count else { return nil }
            return (host, segmentos[i + 1], token)
        case "experiencebt":
            guard let id = segmentos.first else { return nil }
            let host = comp.queryItems?.first(where: { $0.name == "host" })?.value ?? Catalogo.feria.host
            return (host, id, token)
        default:
            return nil
        }
    }
}
