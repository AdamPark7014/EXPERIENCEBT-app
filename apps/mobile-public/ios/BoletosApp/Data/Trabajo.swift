import Foundation

/// Tipos de cuenta, con los mismos nombres que el panel (`packages/shared/src/roles.ts`) y que `Trabajo.kt` de Android.
/// Las de trabajo llevan lo que su puesto abre en el panel; el comprador y el artista no tienen nada de trabajo.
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

    var herramientas: [Herramienta] {
        switch self {
        case .comprador, .artista: []
        case .acceso, .taquilla: [.escanear]
        case .recinto: [.eventos, .aforo]
        case .organizador, .administrador: [.eventos, .ventas, .reportes, .aforo]
        case .plataforma: [.clientes, .eventos, .cuentas, .recintos]
        }
    }

    var trabaja: Bool { !herramientas.isEmpty }
}

/// Una sección del panel (`admin.experiencebt.com.mx`).
enum Herramienta: String {
    case eventos, ventas, reportes, aforo, escanear, clientes, cuentas, recintos

    static let panel = URL(string: "https://admin.experiencebt.com.mx")!

    var titulo: String {
        switch self {
        case .eventos: "Eventos"
        case .ventas: "Órdenes"
        case .reportes: "Reportes"
        case .aforo: "Aforo"
        case .escanear: "Escanear"
        case .clientes: "Clientes"
        case .cuentas: "Cuentas"
        case .recintos: "Recintos"
        }
    }

    private var ruta: String {
        switch self {
        case .eventos: "events"
        case .ventas: "orders"
        case .reportes: "reports"
        case .aforo: "access/reports"
        case .escanear: "scanner"
        case .clientes: "clients"
        case .cuentas: "accounting"
        case .recintos: "recintos"
        }
    }

    var url: URL { Self.panel.appendingPathComponent(ruta) }

    /// Permiso que la abre; `nil` si basta el puesto.
    var permiso: String? {
        switch self {
        case .ventas: "order:read"
        case .reportes, .aforo: "analytics:read"
        case .escanear: "ticket:scan"
        default: nil
        }
    }

    var modulo: String {
        switch self {
        case .eventos: "calendario"
        case .ventas: "recibo"
        case .reportes: "estrella"
        case .aforo: "equipo"
        case .escanear: "boletos"
        case .clientes: "cuenta"
        case .cuentas: "pago"
        case .recintos: "mapa3d"
        }
    }
}

struct EventoTrabajo: Equatable {
    let titulo: String
    let inicia: Date?
    let termina: Date?
    let estacion: String?
    let cliente: String?

    func vigente(_ ahora: Date) -> Bool {
        guard let fin = termina ?? inicia?.addingTimeInterval(12 * 3600) else { return true }
        return fin > ahora
    }
}

/// Lo que una cuenta de trabajo tiene asignado (`GET /mobile/bootstrap`). Sin dinero: eso se ve en el panel.
struct Trabajo: Equatable {
    let cliente: String?
    let eventos: [EventoTrabajo]
    /// Taquilla web del cliente.
    let taquilla: URL?
    let permisos: Set<String>

    /// Los que faltan o están corriendo, el más próximo primero.
    func vigentes(_ ahora: Date = .now) -> [EventoTrabajo] {
        eventos.filter { $0.vigente(ahora) }.sorted { ($0.inicia ?? .distantFuture) < ($1.inicia ?? .distantFuture) }
    }

    /// Lo que esta cuenta sí puede abrir: su puesto, menos lo que le quitaron. En un evento basta con tenerlo en alguno.
    func puede(_ h: Herramienta) -> Bool { h.permiso.map { permisos.contains($0) } ?? true }

    static func leer(_ o: [String: Any]) -> Trabajo {
        let org = o["organization"] as? [String: Any]
        let filas = o["events"] as? [[String: Any]] ?? []
        var permisos = Set(o["permissions"] as? [String] ?? [])
        for e in filas { permisos.formUnion(e["permissions"] as? [String] ?? []) }
        let tema = org?["tenantTheme"] as? [String: Any]
        let host = (org?["hosts"] as? [String: Any])?["boxoffice"] as? String
        return Trabajo(
            cliente: texto(tema?["displayName"]) ?? texto(org?["name"]),
            eventos: filas.compactMap { e in
                guard let titulo = texto(e["title"]), (e["status"] as? String)?.uppercased() != "CANCELLED" else { return nil }
                return EventoTrabajo(titulo: titulo, inicia: JsonApi.fecha(e["startsAt"] as? String), termina: JsonApi.fecha(e["endsAt"] as? String),
                                     estacion: texto(e["station"]), cliente: texto((e["organization"] as? [String: Any])?["name"]))
            },
            taquilla: host.flatMap { $0.hasSuffix(".experiencebt.com.mx") ? URL(string: "https://\($0)") : nil },
            permisos: permisos
        )
    }

    private static func texto(_ v: Any?) -> String? { (v as? String).flatMap { $0.isEmpty ? nil : $0 } }
}
