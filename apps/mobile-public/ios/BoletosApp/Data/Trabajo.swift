import Foundation

/// Tipos de cuenta, con los mismos nombres que el panel (`packages/shared/src/roles.ts`) y que `Trabajo.kt` de Android.
/// Las de trabajo abren los módulos de su puesto (`EquipoKit`); el comprador y el artista no tienen nada de trabajo.
enum Puesto: String, CaseIterable {
    case comprador = "CUSTOMER"
    case artista = "ARTIST"
    case acceso = "SCANNER"
    case taquilla = "TAQUILLA"
    case recinto = "VENUE_MANAGER"
    case organizador = "PROMOTER"
    case administrador = "ADMIN"
    case plataforma = "SUPER_ADMIN"

    init(clave: String?) {
        self = Puesto(rawValue: (clave ?? "").trimmingCharacters(in: .whitespaces).uppercased()) ?? .comprador
    }

    var nombre: String {
        switch self {
        case .comprador: "Comprador"
        case .artista: "Artista"
        case .acceso: "Acceso"
        case .taquilla: "Taquilla"
        case .recinto: "Encargado del recinto"
        case .organizador: "Organizador"
        case .administrador: "Administrador del cliente"
        case .plataforma: "Administración de ExperienceBT"
        }
    }

    var trabaja: Bool { self != .comprador && self != .artista }
}

struct EventoTrabajo: Equatable {
    let titulo: String
    let inicia: Date?
    let termina: Date?
    let estacion: String?
    let cliente: String?
    var zona: String? = nil
    var imagen: String? = nil

    func vigente(_ ahora: Date) -> Bool {
        guard let fin = termina ?? inicia?.addingTimeInterval(12 * 3600) else { return true }
        return fin > ahora
    }
}

/// Lo que una cuenta de trabajo tiene asignado (`GET /mobile/bootstrap`). Para la credencial; lo demás vive en sus módulos.
struct Trabajo: Equatable {
    let cliente: String?
    let eventos: [EventoTrabajo]

    /// Los que faltan o están corriendo, el más próximo primero.
    func vigentes(_ ahora: Date = .now) -> [EventoTrabajo] {
        eventos.filter { $0.vigente(ahora) }.sorted { ($0.inicia ?? .distantFuture) < ($1.inicia ?? .distantFuture) }
    }

    /// `host`: contra el que se completan los carteles que llegan sin dominio.
    static func leer(_ o: [String: Any], host: String? = nil) -> Trabajo {
        let org = o["organization"] as? [String: Any]
        let filas = o["events"] as? [[String: Any]] ?? []
        let tema = org?["tenantTheme"] as? [String: Any]
        return Trabajo(
            cliente: texto(tema?["displayName"]) ?? texto(org?["name"]),
            eventos: filas.compactMap { e in
                guard let titulo = texto(e["title"]), (e["status"] as? String)?.uppercased() != "CANCELLED" else { return nil }
                return EventoTrabajo(titulo: titulo, inicia: JsonApi.fecha(e["startsAt"] as? String), termina: JsonApi.fecha(e["endsAt"] as? String),
                                     estacion: texto(e["station"]), cliente: texto((e["organization"] as? [String: Any])?["name"]),
                                     zona: texto(e["timezone"]), imagen: cartel(e["image"], host))
            }
        )
    }

    private static func cartel(_ v: Any?, _ host: String?) -> String? {
        guard let ruta = texto(v) else { return nil }
        if ruta.hasPrefix("https://") || ruta.hasPrefix("asset:") { return ruta }
        guard let host, ruta.hasPrefix("/") else { return nil }
        return "https://\(host)\(ruta)"
    }

    private static func texto(_ v: Any?) -> String? { (v as? String).flatMap { $0.isEmpty ? nil : $0 } }
}
