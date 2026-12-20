import Foundation

/// Error con mensaje ya legible para el comprador.
struct ApiError: LocalizedError {
    let status: Int
    let mensaje: String
    /// `code` del cuerpo de error (`QUEUE_REQUIRED`, `QUEUE_PASS_EXPIRED`, `QUEUE_PASS_USED`…), si la API lo manda.
    var codigo: String? = nil
    var sinRed: Bool { status == 0 }
    /// La llave de la orden ya no sirve (vencida o sin llave): 401/403 en lecturas con `?token=`.
    var llaveVencida: Bool { status == 401 || status == 403 }
    var errorDescription: String? { mensaje }
}

/// Monto de la API: Prisma manda los `Decimal` como cadena («63.8»); algunos campos llegan como número.
/// Se guarda en la cartera como número.
struct Monto: Codable, Equatable {
    let valor: Double
    init(_ valor: Double) { self.valor = valor }
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let d = try? c.decode(Double.self) {
            valor = d
        } else if let s = try? c.decode(String.self), let d = Double(s) {
            valor = d
        } else {
            valor = 0
        }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        try c.encode(valor)
    }
}

/// `POST /pricing/calculate-cart`: el total que de verdad se cobra (subtotal + cargos + IVA − descuento).
struct TotalCarrito: Decodable, Equatable {
    let subtotal: Monto
    let fees: Monto
    let taxes: Monto
    let total: Monto
    let discount: Monto?

    var cargos: Double { fees.valor }
    var iva: Double { taxes.valor }
    var descuento: Double { discount?.valor ?? 0 }
    /// El desglose solo se enseña si hay algo más que el precio de los boletos.
    var tieneDesglose: Bool { cargos > 0.004 || iva > 0.004 || descuento > 0.004 }
}

/// Fila virtual (`POST /queue/:eventId/join` y `GET /queue/:eventId/status`).
/// `state`: `open` (sin fila) · `waiting` · `admitted` (con `pass`) · `expired`.
struct EstadoFila: Decodable, Equatable {
    let state: String
    let ticket: String?
    let turn: Int?
    let ahead: Int?
    let etaSeconds: Double?
    let admitPerMinute: Double?
    let pass: String?
    let passExpiresAt: Date?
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
    /// `totalAmount` que la API va a cobrar (se compara con el total mostrado antes de abrir el cobro).
    let total: Double?
}

/// `GET /orders/:publicId?token=`: el recibo de la compra. Solo los campos que enseña la app.
/// Nunca se leen `items[].tickets[].code` (código fijo): en ventas en línea solo entra el QR dinámico.
struct DetalleOrden: Codable, Equatable {
    struct OfertaItem: Codable, Equatable { let name: String?; let zone: String? }
    struct Item: Codable, Equatable {
        let quantity: Int?
        let unitPrice: Monto?
        let unitFees: Monto?
        let subtotal: Monto?
        let offer: OfertaItem?
    }
    struct Sede: Codable, Equatable { let name: String?; let city: String?; let address: String? }
    struct EventoOrden: Codable, Equatable {
        let title: String?
        let startsAt: Date?
        let endsAt: Date?
        let venue: Sede?
    }
    struct PagoOrden: Codable, Equatable {
        let status: String?
        let method: String?
        let gateway: String?
        let processedAt: Date?
    }
    /// `posOps` es JSON libre: solo se lee `paidUnfulfilled`, y si no es booleano se ignora.
    struct Operacion: Codable, Equatable {
        let paidUnfulfilled: Bool?
        enum CodingKeys: String, CodingKey { case paidUnfulfilled }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            paidUnfulfilled = try? c.decode(Bool.self, forKey: .paidUnfulfilled)
        }
        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encodeIfPresent(paidUnfulfilled, forKey: .paidUnfulfilled)
        }
    }

    let publicId: String
    let status: String
    let createdAt: Date?
    let completedAt: Date?
    let buyerName: String?
    let buyerEmail: String?
    let subtotal: Monto?
    let fees: Monto?
    let discountAmount: Monto?
    let taxAmount: Monto?
    let totalAmount: Monto?
    let currency: String?
    let paymentMethod: String?
    let channel: String?
    let items: [Item]?
    let event: EventoOrden?
    let payment: PagoOrden?
    let posOps: Operacion?
    /// Llave nueva (pagada: hasta el fin del evento; si no, 45 días): se guarda en la orden y se borra de la copia
    /// del recibo (no se duplica el secreto).
    var capabilityToken: String?

    var pagoSinLugar: Bool { posOps?.paidUnfulfilled == true }
    /// «Tarjeta» / «SPEI» / «OXXO» (o lo que diga la API).
    var metodoPago: String? {
        switch (paymentMethod ?? payment?.method)?.uppercased() {
        case "CARD"?: "Tarjeta"
        case "SPEI"?: "SPEI"
        case "OXXO"?: "OXXO"
        case "CASH"?: "Efectivo"
        case let otro?: otro.capitalized
        case nil: nil
        }
    }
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
    /// `OrderStatus` de la API: PENDING, COMPLETED, FAILED, CANCELLED, REFUNDED, PARTIALLY_REFUNDED.
    /// Hay accesos válidos: pagada o con reembolso parcial (los boletos que quedan siguen entrando).
    var pagada: Bool { ["COMPLETED", "PARTIALLY_REFUNDED"].contains(status) }
    var cancelada: Bool { ["CANCELLED", "FAILED"].contains(status) }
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

    /// `paseFila`: el pase de la fila virtual (`x-queue-pass`) cuando el evento la tiene encendida.
    func apartar(eventId: String, ofertaId: String, cantidad: Int, sesion: String, paseFila: String? = nil) async throws -> [String] {
        struct Respuesta: Decodable { struct H: Decodable { let id: String }; let holds: [H]? }
        var cabeceras: [String: String] = [:]
        if let paseFila, !paseFila.isEmpty { cabeceras["x-queue-pass"] = paseFila }
        let r: Respuesta = try await pedir("/inventory/holds", metodo: "POST", cuerpo: [
            "eventId": eventId, "offerId": ofertaId, "quantity": cantidad, "sessionId": sesion,
        ], cabeceras: cabeceras)
        let ids = (r.holds ?? []).map(\.id)
        if ids.count < cantidad { throw ApiError(status: 409, mensaje: "Solo quedan \(ids.count) accesos. Ajusta la cantidad.") }
        return ids
    }

    func crearOrden(eventId: String, ofertaId: String, apartados: [String], nombre: String, correo: String, llave: String) async throws -> OrdenCreada {
        struct Accion: Decodable { let redirectUrl: String? }
        struct Respuesta: Decodable {
            let publicId: String
            let capabilityToken: String?
            let paymentAction: Accion?
            let totalAmount: Monto?
        }
        let r: Respuesta = try await pedir("/orders", metodo: "POST", cuerpo: [
            "eventId": eventId,
            "items": [["offerId": ofertaId, "holdIds": apartados]],
            "holdIds": apartados,
            "buyerName": nombre.trimmingCharacters(in: .whitespaces),
            "buyerEmail": correo.trimmingCharacters(in: .whitespaces).lowercased(),
            "paymentMethod": "CARD",
        ], cabeceras: ["Idempotency-Key": llave])
        return OrdenCreada(publicId: r.publicId, token: r.capabilityToken ?? "",
                           urlPago: r.paymentAction?.redirectUrl.flatMap(URL.init(string:)), total: r.totalAmount?.valor)
    }

    /// Total real del carrito antes de pagar (mismo cálculo que `POST /orders`).
    func calcularTotal(eventId: String, ofertaId: String, cantidad: Int) async throws -> TotalCarrito {
        try await pedir("/pricing/calculate-cart", metodo: "POST", cuerpo: [
            "eventId": eventId,
            "items": [["offerId": ofertaId, "quantity": cantidad]],
        ])
    }

    /// Formarse en la fila virtual. Sin fila encendida responde `open`.
    func unirseFila(_ eventId: String) async throws -> EstadoFila {
        try await pedir("/queue/\(Self.consulta(eventId))/join", metodo: "POST", cuerpo: [:])
    }

    /// Lugar en la fila; cuando toca, trae el pase para apartar.
    func estadoFila(_ eventId: String, ticket: String) async throws -> EstadoFila {
        try await pedir("/queue/\(Self.consulta(eventId))/status?ticket=\(Self.consulta(ticket))")
    }

    /// Recibo de la orden. Trae una `capabilityToken` nueva (pagada: hasta un día después del evento, entre 45 y 400
    /// días; si no, 45 días): así la llave no caduca antes de la feria.
    func detalleOrden(_ publicId: String, token: String) async throws -> DetalleOrden {
        try await pedir("/orders/\(publicId)?token=\(Self.consulta(token))")
    }

    /// Reenvía al correo los enlaces de sus compras. Responde siempre `{ ok: true }` (no revela si el correo existe).
    func recuperar(correo: String) async throws {
        struct Ok: Decodable { let ok: Bool? }
        let _: Ok = try await pedir("/orders/recover", metodo: "POST", cuerpo: [
            "email": correo.trimmingCharacters(in: .whitespaces).lowercased(),
        ])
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
        guard (200..<300).contains(codigo) else {
            let cuerpoError = (try? JSONSerialization.jsonObject(with: datos)) as? [String: Any]
            throw ApiError(status: codigo, mensaje: Self.mensaje(codigo, datos), codigo: cuerpoError?["code"] as? String)
        }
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
