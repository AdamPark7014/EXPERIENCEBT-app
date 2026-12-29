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
    // Ronda 9: la cartera junta eventos de varios clientes (hosts). Lo que hace falta para agrupar y pintar sin red.
    /// Slug del evento en su host (`/events/{slug}`).
    var eventoSlug: String? = nil
    var inicia: Date? = nil
    var termina: Date? = nil
    /// Zona horaria del evento; sin ella (órdenes viejas), centro de México.
    var zona: String? = nil
    /// Sede corta para la tarjeta («Auditorio Metropolitano»).
    var sede: String? = nil
    /// Cartel del evento: nombre del catálogo de la app (Feria) o URL https.
    var imagen: String? = nil
    /// Copia de la marca del cliente para pintar el pase sin red (cabecera `deep`, nunca el QR).
    var marca: MarcaGuardada? = nil

    /// `EventStatus` de la API la última vez que se supo.
    var eventoEstado: String? = nil

    var id: String { publicId }
    var eventoCancelado: Bool { eventoEstado == "CANCELLED" }
    /// El evento se movió: la fecha guardada ya es la nueva y el boleto sigue sirviendo.
    var cambioDeFecha: Bool { eventoEstado == "RESCHEDULED" }
    private var conAccesos: Bool { estado == "COMPLETED" || estado == "PARTIALLY_REFUNDED" }
    /// Con pases que entran: pagada, o con reembolso parcial (los accesos reembolsados ya no vienen en `/passes`).
    /// Con el evento cancelado ya no entra ninguno.
    var pagada: Bool { conAccesos && !eventoCancelado }

    /// Qué pasa con el dinero cuando el evento se canceló. Mismas palabras que la tienda.
    var textoCancelado: String {
        if recibida { return "Este boleto ya no entra. El dinero se le devuelve a quien hizo la compra." }
        guard let d = detalle else { return "Tus boletos ya no entran. Te devolvemos lo que pagaste, con el cargo por servicio incluido." }
        if (d.totalAmount?.valor ?? 0) <= 0.004 { return "Tus boletos no tuvieron costo, así que no hay nada que devolver. No tienes que hacer nada." }
        if d.porDevolver <= 0.004 { return "Ya te devolvimos todo lo que pagaste." }
        let monto = Formato.pesos(d.porDevolver)
        if d.channel == "TAQUILLA" { return "Te devolvemos \(monto) en la taquilla donde compraste. Lleva tus boletos." }
        return "Te devolvemos \(monto), con el cargo por servicio incluido, al mismo medio de pago. No tienes que hacer nada: te escribimos cuando quede hecho."
    }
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
        /// El evento se canceló y la compra aún no se devuelve: no hay pase que enseñar, hay dinero que regresar.
        case eventoCancelado
        case pagada
    }

    /// Minutos que dura el apartado con la pasarela: pasado eso, una orden pendiente ya no se confirma sola.
    static let minutosApartado: Double = 30

    func situacion(_ ahora: Date = .now) -> Situacion {
        if eventoCancelado && conAccesos { return .eventoCancelado }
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
    /// Inicio del evento: el guardado al comprar, el del recibo o el de los pases.
    var iniciaEvento: Date? { inicia ?? detalle?.event?.startsAt ?? JsonApi.fecha(pases?.startsAt) }
    var zonaEvento: String? { zona ?? detalle?.event?.timezone }
    var terminaEvento: Date? { termina ?? detalle?.event?.endsAt }
    /// El evento ya pasó (un día de gracia tras el fin, o tras el inicio si no hay fin). Sin fecha: próximo.
    func pasada(_ ahora: Date = .now) -> Bool {
        guard let fin = terminaEvento ?? iniciaEvento.map({ $0.addingTimeInterval(6 * 3600) }) else { return false }
        return ahora.timeIntervalSince(fin) > 24 * 3600
    }
    /// Llave para agrupar la cartera por evento (mismo host y mismo evento).
    var claveEvento: String { "\(host.lowercased())|\(eventoSlug ?? titulo.lowercased())" }
    /// Accesos de la orden: los pases si ya se descargaron; si no, lo que se sabía antes.
    var accesos: Int { pases?.pases.count ?? codigos.count }
    var qrListo: Bool { !(pases?.pases.isEmpty ?? true) }
}

/// Colores de la marca guardados con la orden (`ConfigCliente.Marca` + el acento fijo de la build, si lo hay).
struct MarcaGuardada: Codable, Equatable {
    var primario: String
    var secundario: String
    var acento: String?
    /// Cabecera del pase de marca blanca: `deep` plano con texto blanco.
    var profundo: String { MarcaCliente.tokens(primario: primario, secundario: secundario, acento: acento, oscuro: false).profundo }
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
        if let lista = try? JSONDecoder().decode([OrdenGuardada].self, from: datos) { return lista }
        // Migración: una entrada sin `host` (cartera de antes de la ronda 9) es de la Feria.
        guard var crudas = (try? JSONSerialization.jsonObject(with: datos)) as? [[String: Any]] else { return [] }
        for i in crudas.indices where (crudas[i]["host"] as? String ?? "").isEmpty { crudas[i]["host"] = Catalogo.hostFeria }
        // Una por una: una orden rota no se lleva a las demás.
        let lista = crudas.compactMap { o -> OrdenGuardada? in
            guard let d = try? JSONSerialization.data(withJSONObject: o) else { return nil }
            return try? JSONDecoder().decode(OrdenGuardada.self, from: d)
        }
        if !lista.isEmpty { escribir(lista) }
        return lista
    }

    func escribir(_ lista: [OrdenGuardada]) {
        guard let datos = try? JSONEncoder().encode(lista) else { return }
        try? datos.write(to: archivo, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Lee `https://{host}/orders/{id}?token=…` o `{esquema}://orden/{id}?token=…&host=…`. El host tiene que estar en
    /// la lista blanca de la build (nunca se sigue un host desconocido).
    static func leerEnlace(_ texto: String) -> (host: String, id: String, token: String)? {
        guard let comp = componentes(texto),
              let token = comp.queryItems?.first(where: { $0.name == "token" })?.value, !token.isEmpty else { return nil }
        let segmentos = comp.path.split(separator: "/").map(String.init)
        switch comp.scheme?.lowercased() {
        case "https", "http":
            guard let host = comp.host, Build.permitido(host),
                  let i = segmentos.firstIndex(of: "orders"), i + 1 < segmentos.count else { return nil }
            return (host.lowercased(), segmentos[i + 1], token)
        case let esquema? where Self.esquemasPropios.contains(esquema):
            // `experiencebt://orden/{id}`: `orden` es el host de la URL y el id el primer segmento.
            guard comp.host == "orden" || segmentos.first == "orden" else { return nil }
            let resto = comp.host == "orden" ? segmentos : Array(segmentos.dropFirst())
            guard let id = resto.first else { return nil }
            let host = comp.queryItems?.first(where: { $0.name == "host" })?.value ?? Build.hostEnlaces
            guard Build.permitido(host) else { return nil }
            return (host.lowercased(), id, token)
        default:
            return nil
        }
    }

    /// Enlace de un evento: `https://{host}/events/{slug}` (App Links / Universal Links) o
    /// `{esquema}://evento/{slug}?host=…`.
    static func leerEnlaceEvento(_ texto: String) -> (host: String, slug: String)? {
        guard let comp = componentes(texto) else { return nil }
        let segmentos = comp.path.split(separator: "/").map(String.init)
        switch comp.scheme?.lowercased() {
        case "https", "http":
            guard let host = comp.host, Build.permitido(host),
                  let i = segmentos.firstIndex(of: "events"), i + 1 < segmentos.count else { return nil }
            return (host.lowercased(), segmentos[i + 1])
        case let esquema? where Self.esquemasPropios.contains(esquema):
            guard comp.host == "evento", let slug = segmentos.first else { return nil }
            let host = comp.queryItems?.first(where: { $0.name == "host" })?.value ?? Build.hostEnlaces
            return Build.permitido(host) ? (host.lowercased(), slug) : nil
        default:
            return nil
        }
    }

    /// `experiencebt` siempre (enlaces de antes) y el identificador de la app (esquema propio por cliente).
    static var esquemasPropios: [String] {
        ["experiencebt", (Bundle.main.bundleIdentifier ?? "").lowercased()].filter { !$0.isEmpty }
    }

    /// Primer enlace dentro de un texto pegado («Ver mis boletos: https://…»).
    private static func componentes(_ texto: String) -> URLComponents? {
        let marcas = ["https://", "http://"] + esquemasPropios.map { "\($0)://" }
        let inicios = marcas.compactMap { texto.range(of: $0, options: .caseInsensitive)?.lowerBound }
        guard let inicio = inicios.min() else { return nil }
        let limpio = String(texto[inicio...]).split(whereSeparator: \.isWhitespace).first.map(String.init) ?? ""
        return URLComponents(string: limpio)
    }
}
