import Foundation

/// Un acceso con QR dinámico: la llave con la que el teléfono firma el código de cada ventana de tiempo
/// (`GET /orders/:publicId/passes`). Nunca se guarda el código fijo: en línea solo entra el dinámico.
struct Pase: Codable, Equatable, Identifiable {
    let ticketId: String
    let eventId: String
    let key: String
    var status: String
    let section: String?
    let row: String?
    let seatNumber: String?

    var id: String { ticketId }
    var usado: Bool { status == "USED" }
    /// «Sección · Fila 3 · Asiento 12», o nada si es entrada general.
    var lugar: String? {
        let partes = [section, row.map { "Fila \($0)" }, seatNumber.map { "Asiento \($0)" }]
            .compactMap { $0 }.filter { !$0.isEmpty }
        return partes.isEmpty ? nil : partes.joined(separator: " · ")
    }
    /// Folio corto para leerlo en la puerta.
    var folio: String { String(ticketId.suffix(8)).uppercased() }
}

/// Copia local de los pases de una orden, con el desfase de reloj contra el servidor al descargarlos.
struct PasesGuardados: Codable, Equatable {
    var rotationSeconds: Int
    /// `serverTime − ahoraLocal` (ms) al recibirlos: corrige un teléfono con la hora movida.
    var offsetMs: Double
    var algorithm: String
    var startsAt: String?
    var descargadosEn: Date
    var pases: [Pase]

    /// Ventana de rotación vigente según la hora del servidor.
    func ventana(_ ahora: Date) -> Int64 { QrDinamico.ventana(ahoraMs: ahoraServidorMs(ahora), rotacion: rotationSeconds) }
    func ahoraServidorMs(_ ahora: Date) -> Double { ahora.timeIntervalSince1970 * 1000 + offsetMs }
    func horaServidor(_ ahora: Date) -> Date { Date(timeIntervalSince1970: ahoraServidorMs(ahora) / 1000) }
}

/// Orden guardada en el teléfono: enlace con token (el del correo) y los pases del QR dinámico ya
/// descargados, para que en la puerta se abran sin señal.
struct OrdenGuardada: Codable, Identifiable, Equatable {
    let host: String
    let publicId: String
    var token: String
    var titulo: String
    var estado: String
    /// Legado (ronda 5): códigos de `/qrcodes`. Ya no se muestran; solo cuentan accesos si aún no hay pases.
    var codigos: [String]
    let guardadaEn: Date
    /// QR dinámico. `nil` = nunca se descargó (se pide conectarse una vez).
    var pases: PasesGuardados? = nil
    /// Boleto pagado que el comprador aún no abre: enciende el punto rosa de «Mis boletos».
    var nueva: Bool? = nil
    /// Página de cobro mientras la orden está pendiente: «Continuar pago» la reabre durante el apartado (30 min).
    var urlPago: String? = nil
    /// Último recibo (`GET /orders/:publicId`), para verlo sin señal, y cuándo se bajó.
    var detalle: DetalleOrden? = nil
    var detalleEn: Date? = nil
    /// La API rechazó la llave (401/403): se conservan los pases y se pide abrir el enlace del correo.
    var enlaceVencido: Bool? = nil
    /// Última vez que la API entregó una llave nueva (cada lectura del recibo la renueva; pagada, hasta el fin del evento).
    var llaveRenovadaEn: Date? = nil

    var id: String { publicId }
    /// Con pases que entran: pagada, o con reembolso parcial (los accesos reembolsados ya no vienen en `/passes`).
    var pagada: Bool { estado == "COMPLETED" || estado == "PARTIALLY_REFUNDED" }
    /// Cuándo se creó la orden: la hora de la API si ya se bajó el recibo; si no, cuando llegó al teléfono.
    var creadaEn: Date { detalle?.createdAt ?? guardadaEn }
    var vencida: Bool { enlaceVencido == true }

    /// Cómo se presenta la orden en la cartera y en el boleto (`OrderStatus` de la API).
    enum Situacion: Equatable {
        /// PENDING con menos de 30 min: el cobro aún puede llegar.
        case confirmando
        /// PENDING con más de 30 min.
        case pendiente
        /// FAILED / CANCELLED sin cargo.
        case noCompletada
        /// FAILED con `posOps.paidUnfulfilled`: pagó cuando ya no había lugar.
        case atencion
        case reembolsada
        case reembolsoParcial
        case pagada
    }

    /// Minutos que dura el apartado con la pasarela: pasado eso, una orden pendiente ya no se confirma sola.
    static let minutosApartado: Double = 30

    func situacion(_ ahora: Date = .now) -> Situacion {
        switch estado {
        case "COMPLETED": return .pagada
        case "PARTIALLY_REFUNDED": return .reembolsoParcial
        case "REFUNDED": return .reembolsada
        case "FAILED": return detalle?.pagoSinLugar == true ? .atencion : .noCompletada
        case "CANCELLED", "EXPIRED": return .noCompletada
        default:
            return ahora.timeIntervalSince(creadaEn) < Self.minutosApartado * 60 ? .confirmando : .pendiente
        }
    }

    /// La página de cobro, solo mientras el apartado sigue vivo.
    func pagoVigente(_ ahora: Date = .now) -> URL? {
        guard situacion(ahora) == .confirmando, let urlPago else { return nil }
        return URL(string: urlPago)
    }
    var evento: EventoCatalogo? { Catalogo.porHost(host) }
    /// Accesos de la orden: los pases si ya se descargaron; si no, lo que se sabía antes.
    var accesos: Int { pases?.pases.count ?? codigos.count }
    var qrListo: Bool { !(pases?.pases.isEmpty ?? true) }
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
