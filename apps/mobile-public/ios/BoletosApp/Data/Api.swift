import Foundation

/// Error con mensaje ya legible para el comprador.
struct ApiError: LocalizedError {
    let status: Int
    let mensaje: String
    var sinRed: Bool { status == 0 }
    var errorDescription: String? { mensaje }
}

struct Oferta: Decodable, Identifiable {
    let id: String
    let name: String
    let zone: String?
    let basePrice: String
    let remainingQuantity: Int?
    let maxPerOrder: Int?
    let isAvailable: Bool?

    var precio: Double { Double(basePrice) ?? 0 }
    var maximo: Int { max(1, maxPerOrder ?? 10) }
    var disponible: Bool { isAvailable ?? true }
}

struct EstadoVenta: Decodable {
    let state: String?
    let canPurchase: Bool?
    let nextChangeAt: Date?
}

struct Evento: Decodable {
    let id: String
    let slug: String
    let title: String
    let startsAt: Date?
    let endsAt: Date?
    let salesStartAt: Date?
    let minPrice: String?
    let offers: [Oferta]?
    let sale: EstadoVenta?
    let queueEnabled: Bool?

    var ofertas: [Oferta] { offers ?? [] }
    var puedeComprar: Bool { sale?.canPurchase ?? false }
    var precioMin: Double? { minPrice.flatMap(Double.init) }
}

struct ConfigPago: Decodable {
    struct Validacion: Decodable { let missing: [String]? }
    let gateway: String?
    let validation: Validacion?
    /// `onlineSales` de la API: la pasarela de ESTA tienda puede cobrar (CentumPay, Mercado Pago…).
    let onlineSales: Bool?

    /// Misma regla que `onlineSalesOpen` de la web: manda lo que diga la API por tienda; solo una API vieja
    /// sin `onlineSales` cae a la regla anterior (Mercado Pago con token).
    var ventaEnLinea: Bool {
        if let onlineSales { return onlineSales }
        return gateway == "MERCADOPAGO" && !(validation?.missing ?? []).contains("MP_ACCESS_TOKEN")
    }
}

struct OrdenCreada {
    let publicId: String
    let token: String
    let urlPago: URL?
}

/// `GET /orders/:publicId/passes` (mismo contrato que `OrderPasses` de la web).
struct RespuestaPases: Decodable {
    struct P: Decodable {
        let ticketId: String
        let eventId: String
        let key: String
        let status: String
        let section: String?
        let row: String?
        let seatNumber: String?
    }
    let publicId: String
    let eventTitle: String?
    let startsAt: String?
    let rotationSeconds: Int?
    /// Milisegundos desde 1970 en el reloj del servidor.
    let serverTime: Double
    let algorithm: String?
    let passes: [P]

    /// Copia para la cartera, con el desfase contra el reloj de este teléfono en el momento de recibirla.
    func guardable(recibidaEn ahora: Date = .now) -> PasesGuardados {
        PasesGuardados(
            // 0 o ausente = 15 s, como la web (`rotationSeconds || 15`).
            rotationSeconds: rotationSeconds.flatMap { $0 > 0 ? $0 : nil } ?? 15,
            offsetMs: serverTime - ahora.timeIntervalSince1970 * 1000,
            algorithm: algorithm ?? "qr-v2",
            startsAt: startsAt,
            descargadosEn: ahora,
            pases: passes.map {
                Pase(ticketId: $0.ticketId, eventId: $0.eventId, key: $0.key, status: $0.status,
                     section: $0.section, row: $0.row, seatNumber: $0.seatNumber)
            }
        )
    }
}

struct EstadoOrden: Decodable {
    let status: String
    var pagada: Bool { status == "COMPLETED" }
    var cancelada: Bool { ["CANCELLED", "EXPIRED", "FAILED"].contains(status) }
}

/// Cliente de la tienda: mismo contrato que `apps/web` (sin sesión, token por orden).
struct Api {
    let evento: EventoCatalogo

    private static let sesion: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 20
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    private static let decodificador: JSONDecoder = {
        let d = JSONDecoder()
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let simple = ISO8601DateFormatter()
        d.dateDecodingStrategy = .custom { dec in
            let s = try dec.singleValueContainer().decode(String.self)
            if let f = iso.date(from: s) ?? simple.date(from: s) { return f }
            throw DecodingError.dataCorrupted(.init(codingPath: dec.codingPath, debugDescription: "fecha"))
        }
        return d
    }()

    func cargarEvento() async throws -> Evento {
        try await pedir("/discovery/events/\(evento.slug)")
    }

    func configPago() async throws -> ConfigPago {
        try await pedir("/payments/config")
    }

    func apartar(eventId: String, ofertaId: String, cantidad: Int, sesion: String) async throws -> [String] {
        struct Respuesta: Decodable { struct H: Decodable { let id: String }; let holds: [H]? }
        let r: Respuesta = try await pedir("/inventory/holds", metodo: "POST", cuerpo: [
            "eventId": eventId, "offerId": ofertaId, "quantity": cantidad, "sessionId": sesion,
        ])
        let ids = (r.holds ?? []).map(\.id)
        if ids.count < cantidad { throw ApiError(status: 409, mensaje: "Solo quedan \(ids.count) accesos. Ajusta la cantidad.") }
        return ids
    }

    func crearOrden(eventId: String, ofertaId: String, apartados: [String], nombre: String, correo: String, llave: String) async throws -> OrdenCreada {
        struct Accion: Decodable { let redirectUrl: String? }
        struct Respuesta: Decodable { let publicId: String; let capabilityToken: String?; let paymentAction: Accion? }
        let r: Respuesta = try await pedir("/orders", metodo: "POST", cuerpo: [
            "eventId": eventId,
            "items": [["offerId": ofertaId, "holdIds": apartados]],
            "holdIds": apartados,
            "buyerName": nombre.trimmingCharacters(in: .whitespaces),
            "buyerEmail": correo.trimmingCharacters(in: .whitespaces).lowercased(),
            "paymentMethod": "CARD",
        ], cabeceras: ["Idempotency-Key": llave])
        return OrdenCreada(publicId: r.publicId, token: r.capabilityToken ?? "", urlPago: r.paymentAction?.redirectUrl.flatMap(URL.init(string:)))
    }

    func estadoOrden(_ publicId: String) async throws -> EstadoOrden {
        try await pedir("/orders/\(publicId)/status")
    }

    /// Pases del QR dinámico: una llave por acceso, el periodo de rotación y la hora del servidor.
    func pases(_ publicId: String, token: String) async throws -> RespuestaPases {
        try await pedir("/orders/\(publicId)/passes?token=\(Self.consulta(token))")
    }

    func liberar(_ apartados: [String], sesion: String) async {
        for id in apartados {
            guard let url = URL(string: evento.apiBase.absoluteString + "/inventory/holds/\(id)?sessionId=\(sesion)") else { continue }
            var r = URLRequest(url: url)
            r.httpMethod = "DELETE"
            _ = try? await Self.sesion.data(for: r)
        }
    }

    // MARK: HTTP

    private func pedir<T: Decodable>(_ ruta: String, metodo: String = "GET", cuerpo: [String: Any]? = nil, cabeceras: [String: String] = [:]) async throws -> T {
        #if DEBUG
        // Capturas del capataz: `-sinRed YES` simula el teléfono sin señal.
        if UserDefaults.standard.bool(forKey: "sinRed") { throw URLError(.notConnectedToInternet) }
        #endif
        guard let url = URL(string: evento.apiBase.absoluteString + ruta) else { throw ApiError(status: -1, mensaje: "Dirección inválida.") }
        var r = URLRequest(url: url)
        r.httpMethod = metodo
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        r.setValue("ios", forHTTPHeaderField: "X-Client-Platform")
        cabeceras.forEach { r.setValue($0.value, forHTTPHeaderField: $0.key) }
        if let cuerpo {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try JSONSerialization.data(withJSONObject: cuerpo)
        }
        let datos: Data
        let respuesta: URLResponse
        do {
            (datos, respuesta) = try await Self.sesion.data(for: r)
        } catch {
            throw ApiError(status: 0, mensaje: "Sin conexión. Revisa tu señal e inténtalo de nuevo.")
        }
        let codigo = (respuesta as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(codigo) else { throw ApiError(status: codigo, mensaje: Self.mensaje(codigo, datos)) }
        do {
            return try Self.decodificador.decode(T.self, from: datos)
        } catch {
            throw ApiError(status: codigo, mensaje: "Respuesta inesperada del servidor.")
        }
    }

    /// Escapa un valor de consulta (el token puede traer `+`, `/` o `=`).
    private static func consulta(_ valor: String) -> String {
        valor.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")) ?? valor
    }

    private static func mensaje(_ codigo: Int, _ datos: Data) -> String {
        let api = (try? JSONSerialization.jsonObject(with: datos) as? [String: Any]).flatMap { o -> String? in
            if let arr = o["message"] as? [String] { return arr.joined(separator: ". ") }
            return o["message"] as? String
        }
        if codigo >= 500 { return "El servicio no respondió. Inténtalo en un momento." }
        if codigo == 429 { return "Hay mucha demanda. Espera unos segundos e inténtalo otra vez." }
        if let api, api.rangeOfCharacter(from: CharacterSet(charactersIn: "áéíóúñ¿")) != nil { return api }
        if codigo == 409 || codigo == 410 { return "Los accesos cambiaron mientras comprabas. Vuelve a elegir." }
        return "No pudimos completar la operación (\(codigo))."
    }
}
