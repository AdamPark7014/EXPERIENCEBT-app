import Foundation

/// Error con mensaje ya legible para el comprador.
struct ApiError: LocalizedError {
    let status: Int
    let mensaje: String
    /// `code` del cuerpo de error (`QUEUE_REQUIRED`, `QUEUE_PASS_EXPIRED`, `QUEUE_PASS_USED`…), si la API lo manda.
    var codigo: String? = nil
    /// `ORDER_PENDING`: la compra sin pagar que ya tiene estos boletos.
    var pendiente: (publicId: String, token: String)? = nil
    var sinRed: Bool { status == 0 }
    /// Los lugares apartados ya no son de esta compra: hay que volver a elegir.
    var sinApartado: Bool { status == 409 || status == 410 || codigo == Self.apartadoVencido }
    /// La API lo dice sin `code`; se le pone al leer el error.
    static let apartadoVencido = "HOLDS_EXPIRED"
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
    @Suave var zone: String?
    @Suave var description: String?
    /// Precio de lista: `Decimal` que llega como texto («450.00») o número.
    @Suave var basePrice: Monto?
    @Suave var remainingQuantity: Int?
    @Suave var maxPerOrder: Int?
    @Suave var isAvailable: Bool?

    var precio: Double { basePrice?.valor ?? 0 }
    var maximo: Int { max(1, maxPerOrder ?? 10) }
    var disponible: Bool { (isAvailable ?? true) && (remainingQuantity.map { $0 > 0 } ?? true) }
}

/// `sale` de discovery: el estado de venta que manda (con el aviso del promotor en `message`).
struct EstadoVenta: Decodable {
    @Suave var state: String?
    @Suave var canPurchase: Bool?
    @Suave var message: String?
    @Suave var countdownTo: Date?
    @Suave var requiresCode: Bool?
    @Suave var nextChangeAt: Date?
}

/// Evento de discovery: fila de `GET /discovery/events` o detalle de `GET /discovery/events/:slug` (más campos).
/// Solo `id`, `slug` y `title` son obligatorios; el resto no tumba la carga si cambia de forma.
struct Evento: Decodable, Identifiable {
    struct Sede: Decodable {
        @Suave var name: String?
        @Suave var city: String?
        @Suave var slug: String?
        @Suave var address: String?
        @Suave var latitude: Monto?
        @Suave var longitude: Monto?
    }
    struct Organizador: Decodable {
        @Suave var name: String?
        @Suave var slug: String?
        @Suave var logoUrl: String?
        @Suave var verified: Bool?
    }
    /// `tenant` de `GET /marketplace/events`: de qué cliente es el evento, su host y su marca.
    struct Cliente: Decodable {
        struct Marca: Decodable {
            @Suave var primary: String?
            @Suave var secondary: String?
            @Suave var accent: String?
        }
        let host: String
        @Suave var slug: String?
        @Suave var name: String?
        @Suave var logoUrl: String?
        @Suave var brand: Marca?

        var comoTenant: TenantActual? {
            var tema: [String: Any] = [:]
            tema["primaryColor"] = brand?.primary
            tema["secondaryColor"] = brand?.secondary
            tema["accentColor"] = brand?.accent
            tema["logoUrl"] = logoUrl
            tema["displayName"] = name
            tema["subdomain"] = slug
            var o: [String: Any] = ["theme": tema]
            o["name"] = name
            o["slug"] = slug
            guard let datos = try? JSONSerialization.data(withJSONObject: o) else { return nil }
            return try? JsonApi.decodificador.decode(TenantActual.self, from: datos)
        }
    }
    struct Tienda: Decodable {
        @Suave var maxPerOrder: Int?
        @Suave var legalText: String?
    }

    let id: String
    let slug: String
    let title: String
    @Suave var description: String?
    @Suave var image: String?
    @Suave var bannerImage: String?
    @Suave var startsAt: Date?
    @Suave var endsAt: Date?
    @Suave var doorsAt: Date?
    /// «America/Cancun»: las fechas del evento se dicen en la hora de su ciudad.
    @Suave var timezone: String?
    @Suave var salesStartAt: Date?
    @Suave var status: String?
    @Suave var category: String?
    @Suave var minPrice: Monto?
    @Suave var offers: [Oferta]?
    @Suave var sale: EstadoVenta?
    @Suave var queueEnabled: Bool?
    @Suave var venue: Sede?
    @Suave var organization: Organizador?
    @Suave var storefront: Tienda?
    @Suave var maxTicketsPerOrder: Int?
    @Suave var refundable: Bool?
    @Suave var transferAllowed: Bool?
    /// `map`: el evento vende por zonas de un mapa publicado (`GET /inventory/:eventId/map`); si no, `general`.
    @Suave var saleMode: String?
    @Suave var hasSeatMap: Bool?
    /// Solo en la cartelera general.
    @Suave var tenant: Cliente?

    var ofertas: [Oferta] { offers ?? [] }
    var puedeComprar: Bool { sale?.canPurchase ?? false }
    /// «Desde»: el mínimo de la API o, si no viene, el de las ofertas disponibles.
    var precioMin: Double? {
        if let m = minPrice?.valor, m > 0 { return m }
        return ofertas.filter(\.disponible).map(\.precio).filter { $0 > 0 }.min()
    }
    /// Tope de boletos por compra: tienda → evento → 10.
    var maximoPorCompra: Int { max(1, storefront?.maxPerOrder ?? maxTicketsPerOrder ?? 10) }
    var porMapa: Bool { saleMode == "map" }
    /// Preventa con código: no se puede comprar sin él, pero con el código correcto sí.
    var pideCodigo: Bool { !puedeComprar && sale?.requiresCode == true && !cancelado && !agotado }
    /// Cuándo abre la venta, si aún no abre y se sabe.
    var apertura: Date? {
        guard !puedeComprar, ["ANNOUNCED", "PRESALE", "DRAFT"].contains(sale?.state ?? ""),
              let d = salesStartAt ?? sale?.nextChangeAt ?? sale?.countdownTo, d > .now else { return nil }
        return d
    }
    /// Colores del cliente del evento; solo en la cartelera general.
    var marca: ConfigCliente.Marca? {
        guard let b = tenant?.brand, let primario = b.primary, MarcaCliente.rgb(primario) != nil else { return nil }
        return ConfigCliente.Marca(primario: primario, secundario: b.secondary ?? primario, acento: b.accent)
    }
    var cancelado: Bool { status == "CANCELLED" || sale?.state == "CANCELLED" }
    var reprogramado: Bool { status == "RESCHEDULED" }
    /// Agotado: hay ofertas y ninguna disponible.
    var agotado: Bool { !ofertas.isEmpty && !ofertas.contains(where: \.disponible) }
    /// Quedan menos del 10 % (con cupo conocido): «Últimos boletos».
    var ultimos: Bool {
        let quedan = ofertas.compactMap(\.remainingQuantity)
        guard !quedan.isEmpty else { return false }
        let total = quedan.reduce(0, +)
        return total > 0 && total < 10
    }

    /// Cartel o portada (`bannerImage` > `image`): URL https (las relativas, contra el host) o `asset:` del catálogo
    /// de la app (solo datos de muestra).
    func imagenRef(host: String) -> String? {
        for ruta in [bannerImage, image].compactMap({ $0 }) where !ruta.isEmpty {
            if ruta.hasPrefix("https://") || ruta.hasPrefix("asset:") { return ruta }
            if ruta.hasPrefix("/") { return "https://\(host)\(ruta)" }
        }
        return nil
    }
}

/// `GET /discovery/checkout-fields/:slug`: lo que el evento pide por boleto.
struct CamposCompra: Decodable, Equatable {
    struct Pregunta: Decodable, Equatable { let label: String; @Suave var required: Bool? }
    @Suave var holderName: Bool?
    @Suave var holderId: Bool?
    @Suave var questions: [Pregunta]?
    @Suave var maxPerOrder: Int?

    var pideDatos: Bool { holderName == true || holderId == true || !(questions ?? []).isEmpty }
}

/// `GET /discovery/facets`: ciudades y categorías con eventos.
struct Facetas: Decodable {
    struct Ciudad: Decodable { let name: String; @Suave var count: Int? }
    struct Categoria: Decodable { let key: String; @Suave var count: Int? }
    @Suave var cities: [Ciudad]?
    @Suave var categories: [Categoria]?
}

/// Datos de un asistente (`attendees[]` de `POST /orders`), en el mismo orden que los boletos.
struct Asistente: Equatable {
    var nombre = ""
    var identificacion = ""
    var respuestas: [String] = []

    var cuerpo: [String: Any] {
        var o: [String: Any] = [:]
        let n = nombre.trimmingCharacters(in: .whitespaces)
        let i = identificacion.trimmingCharacters(in: .whitespaces).uppercased()
        if !n.isEmpty { o["name"] = String(n.prefix(120)) }
        if !i.isEmpty { o["idNumber"] = String(i.prefix(30)) }
        if !respuestas.isEmpty { o["answers"] = respuestas.map { String($0.trimmingCharacters(in: .whitespaces).prefix(200)) } }
        return o
    }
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

/// Apartado de `POST /inventory/holds`: los ids y cuándo vencen (`expiresAt`).
struct ApartadoApi {
    let ids: [String]
    let vence: Date?
    /// Lugares numerados que tocaron («Mejores lugares disponibles»), si la zona es de butacas.
    var lugares: [Lugar] = []

    struct Lugar: Decodable, Equatable {
        @Suave var section: String?
        @Suave var row: String?
        @Suave var seatNumber: String?

        init(section: String?, row: String?, seatNumber: String?) {
            _section = Suave(wrappedValue: section)
            _row = Suave(wrappedValue: row)
            _seatNumber = Suave(wrappedValue: seatNumber)
        }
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
        var timezone: String? = nil
        /// `EventStatus` de la API: aquí importan `CANCELLED` y `RESCHEDULED`.
        var status: String? = nil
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

    /// El cobro de una compra que sigue sin pagarse.
    struct Cobro: Codable, Equatable {
        struct Liga: Codable, Equatable { let redirectUrl: String? }
        let metadata: Liga?
        enum CodingKeys: String, CodingKey { case metadata }
        /// `metadata` es JSON libre: si viene de otra forma se ignora y el recibo se ve igual.
        init(from decoder: Decoder) throws {
            metadata = try? decoder.container(keyedBy: CodingKeys.self).decode(Liga.self, forKey: .metadata)
        }
    }
    var pendingPayment: Cobro? = nil
    var urlPago: String? { pendingPayment?.metadata?.redirectUrl }
    /// Lo ya devuelto de esta compra.
    var refundedAmount: Monto? = nil
    var devuelto: Double { refundedAmount?.valor ?? 0 }
    var porDevolver: Double { max(0, (totalAmount?.valor ?? 0) - devuelto) }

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

/// Cliente HTTP **por host**: cada cliente (tenant) se habla en su propio `https://{host}/api/v1` porque la API
/// resuelve la organización por el Host. Cada evento, orden y apartado lleva su host. Sin sesión: token por orden.
struct Api {
    let host: String

    var apiBase: URL { URL(string: "https://\(host)/api/v1")! }
    /// La tienda web del cliente (términos, privacidad, enlaces para compartir).
    var web: URL { URL(string: "https://\(host)")! }

    private static let sesion: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 20
        c.waitsForConnectivity = false
        // Nunca una copia guardada por el sistema: el estado de la venta y la hora son los de este momento.
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: c)
    }()

    /// Para apartar: la apertura puede tardar, y la respuesta tardía hay que oírla para soltar lo apartado.
    private static let paciente: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 90
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: c)
    }()

    private static let agente: String = {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1"
        return "ExperienceBT-Boletos/\(v) (ios)"
    }()

    /// Respuesta sin decodificar (la cache del cliente guarda el JSON tal cual llegó).
    func crudo(_ ruta: String) async throws -> Data {
        try await enviar(ruta, metodo: "GET", cuerpo: nil, cabeceras: [:])
    }

    /// Detalle del evento, sin el mapa de asientos (`?lite=1`; una API vieja lo ignora).
    func cargarEvento(_ slug: String) async throws -> Evento {
        try await pedir("/discovery/events/\(Self.consulta(slug))?lite=1")
    }

    /// Cartelera del host. Sin `nextCursor`: si llegan `limite` filas, se pide otra página con `cursor = última.id`.
    func eventos(limite: Int = 40, cursor: String? = nil, cuando: String? = nil, categoria: String? = nil,
                 busca: String? = nil, general: Bool = false) async throws -> [Evento] {
        var q = ["limit=\(limite)"]
        if let cursor { q.append("cursor=\(Self.consulta(cursor))") }
        if let cuando { q.append("when=\(Self.consulta(cuando))") }
        if let categoria, categoria != "ALL" { q.append("category=\(Self.consulta(categoria))") }
        if let busca, !busca.isEmpty { q.append("q=\(Self.consulta(busca))") }
        // `/marketplace/events`: los eventos de todos los clientes, cada uno con su `tenant`.
        return try await pedir((general ? "/marketplace/events?" : "/discovery/events?") + q.joined(separator: "&"))
    }

    func facetas() async throws -> Facetas {
        try await pedir("/discovery/facets")
    }

    func camposCompra(_ slug: String) async throws -> CamposCompra {
        try await pedir("/discovery/checkout-fields/\(Self.consulta(slug))")
    }

    /// Pasarela de cobro de la organización del evento (por Host).
    func configPago(eventId: String) async throws -> ConfigPago {
        try await pedir("/payments/config?eventId=\(Self.consulta(eventId))")
    }

    /// `paseFila`: el pase de la fila virtual (`x-queue-pass`) cuando el evento la tiene encendida.
    /// `codigo`: el código de preventa (`saleCode`) si la venta lo pide. Devuelve los apartados y su `expiresAt`.
    func apartar(eventId: String, ofertaId: String, cantidad: Int, sesion: String, paseFila: String? = nil,
                 codigo: String? = nil) async throws -> ApartadoApi {
        var cabeceras: [String: String] = [:]
        if let paseFila, !paseFila.isEmpty { cabeceras["x-queue-pass"] = paseFila }
        var cuerpo: [String: Any] = ["eventId": eventId, "offerId": ofertaId, "quantity": cantidad, "sessionId": sesion]
        if let codigo, !codigo.isEmpty { cuerpo["saleCode"] = codigo }
        let r = try await pedirApartado("/inventory/holds", cuerpo: cuerpo, cabeceras: cabeceras, sesion: sesion)
        let ids = r.ids
        if ids.count < cantidad {
            // Lo que sí se apartó no se queda colgado.
            await liberar(ids, sesion: sesion)
            throw ApiError(status: 409, mensaje: "Solo quedan \(ids.count) accesos. Ajusta la cantidad.")
        }
        return ApartadoApi(ids: ids, vence: RelojServidor.enTelefono(r.expiresAt))
    }

    private struct RespuestaApartado: Decodable, @unchecked Sendable {
        struct H: Decodable, Sendable { let id: String }
        let holds: [H]?
        let expiresAt: Date?
        let seats: [ApartadoApi.Lugar]?
        var ids: [String] { (holds ?? []).map(\.id) }
    }

    /// Aparta y, si la respuesta tarda más de 20 s, avisa sin dejar de escuchar: lo que llegue después se suelta, para
    /// que el siguiente intento no encuentre esos lugares ocupados por la misma persona.
    private func pedirApartado(_ ruta: String, cuerpo: [String: Any], cabeceras: [String: String], sesion: String) async throws -> RespuestaApartado {
        let datos = try JSONSerialization.data(withJSONObject: cuerpo)
        let pedido = Task<RespuestaApartado, Error> { try await self.pedir(ruta, metodo: "POST", crudo: datos, cabeceras: cabeceras, sesion: Self.paciente) }
        if let r = try await Self.conTope(20, pedido) { return r }
        Task { if let tarde = try? await pedido.value { await self.liberar(tarde.ids, sesion: sesion) } }
        throw ApiError(status: 0, mensaje: "La conexión está muy lenta y no hubo respuesta. Inténtalo de nuevo.")
    }

    @MainActor private final class UnaVez { var hecho = false }

    /// El resultado del pedido, o `nil` si no llegó a tiempo. El pedido sigue corriendo.
    @MainActor private static func conTope<T: Sendable>(_ segundos: Double, _ pedido: Task<T, Error>) async throws -> T? {
        let una = UnaVez()
        return try await withCheckedThrowingContinuation { (c: CheckedContinuation<T?, Error>) in
            Task { @MainActor in
                let r = await pedido.result
                guard !una.hecho else { return }
                una.hecho = true
                switch r {
                case let .success(v): c.resume(returning: v)
                case let .failure(e): c.resume(throwing: e)
                }
            }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(segundos))
                guard !una.hecho else { return }
                una.hecho = true
                c.resume(returning: nil)
            }
        }
    }

    /// «Mejores lugares disponibles» de una zona de butacas (`POST /inventory/holds/best-available`, juntos si se
    /// puede). En una zona sin butacas la API aparta por cantidad, igual que `apartar`.
    func apartarMejores(eventId: String, ofertaId: String, cantidad: Int, sesion: String, paseFila: String? = nil,
                        codigo: String? = nil) async throws -> ApartadoApi {
        var cabeceras: [String: String] = [:]
        if let paseFila, !paseFila.isEmpty { cabeceras["x-queue-pass"] = paseFila }
        var cuerpo: [String: Any] = ["eventId": eventId, "offerId": ofertaId, "quantity": cantidad, "sessionId": sesion,
                                     "contiguous": true]
        if let codigo, !codigo.isEmpty { cuerpo["saleCode"] = codigo }
        let r = try await pedirApartado("/inventory/holds/best-available", cuerpo: cuerpo, cabeceras: cabeceras, sesion: sesion)
        let ids = r.ids
        if ids.count < cantidad {
            await liberar(ids, sesion: sesion)
            throw ApiError(status: 409, mensaje: "Solo quedan \(ids.count) lugares. Ajusta la cantidad.")
        }
        return ApartadoApi(ids: ids, vence: RelojServidor.enTelefono(r.expiresAt), lugares: r.seats ?? [])
    }

    /// Lugares exactos (`seatIds`). La respuesta no trae fila ni número: ya los sabemos.
    func apartarLugares(eventId: String, butacas: [Butaca], seccion: String?, sesion: String, paseFila: String? = nil,
                        codigo: String? = nil) async throws -> ApartadoApi {
        var cabeceras: [String: String] = [:]
        if let paseFila, !paseFila.isEmpty { cabeceras["x-queue-pass"] = paseFila }
        var cuerpo: [String: Any] = ["eventId": eventId, "sessionId": sesion, "seatIds": butacas.map(\.id)]
        if let codigo, !codigo.isEmpty { cuerpo["saleCode"] = codigo }
        let r = try await pedirApartado("/inventory/holds", cuerpo: cuerpo, cabeceras: cabeceras, sesion: sesion)
        let ids = r.ids
        if ids.count < butacas.count {
            await liberar(ids, sesion: sesion)
            throw ApiError(status: 409, mensaje: Modelo.lugarOcupado)
        }
        return ApartadoApi(ids: ids, vence: RelojServidor.enTelefono(r.expiresAt), lugares: butacas.map { ApartadoApi.Lugar(section: seccion, row: $0.fila, seatNumber: $0.numero) })
    }

    /// Qué lugares siguen libres (`GET /inventory/:eventId/availability`).
    func disponibilidad(eventId: String) async throws -> [BoletoLugar] {
        struct Respuesta: Decodable { let tickets: [BoletoLugar] }
        let r: Respuesta = try await pedir("/inventory/\(Self.consulta(eventId))/availability")
        return r.tickets
    }

    /// Mapa publicado del evento (`EventSeatMap.snapshotData`), crudo: lo lee `PlanoZonas.leer`.
    func mapa(eventId: String) async throws -> Data {
        try await enviar("/inventory/\(Self.consulta(eventId))/map", metodo: "GET", cuerpo: nil, cabeceras: [:])
    }

    /// Lista de espera de un evento agotado (`POST /waitlist/join`). Sin sesión: solo correo y cantidad.
    func unirseListaEspera(eventId: String, correo: String, cantidad: Int, ofertaId: String? = nil) async throws {
        struct Ok: Decodable {}
        var cuerpo: [String: Any] = [
            "eventId": eventId,
            "email": correo.trimmingCharacters(in: .whitespaces).lowercased(),
            "quantity": cantidad,
        ]
        if let ofertaId { cuerpo["offerId"] = ofertaId }
        let _: Ok = try await pedir("/waitlist/join", metodo: "POST", cuerpo: cuerpo,
                                    cabeceras: ["Idempotency-Key": UUID().uuidString])
    }

    /// `lineas`: los apartados de cada oferta, en el orden de los boletos (el mismo de `asistentes`).
    func crearOrden(eventId: String, lineas: [(ofertaId: String, apartados: [String])], nombre: String, correo: String,
                    asistentes: [Asistente] = [], promo: String? = nil, origen: String? = nil, llave: String) async throws -> OrdenCreada {
        struct Accion: Decodable { let redirectUrl: String? }
        struct Respuesta: Decodable {
            let publicId: String
            let capabilityToken: String?
            let paymentAction: Accion?
            let totalAmount: Monto?
        }
        var cuerpo: [String: Any] = [
            "eventId": eventId,
            "items": lineas.map { ["offerId": $0.ofertaId, "holdIds": $0.apartados] as [String: Any] },
            "holdIds": lineas.flatMap { $0.apartados },
            "buyerName": nombre.trimmingCharacters(in: .whitespaces),
            "buyerEmail": correo.trimmingCharacters(in: .whitespaces).lowercased(),
            "paymentMethod": "CARD",
        ]
        if !asistentes.isEmpty { cuerpo["attendees"] = asistentes.map(\.cuerpo) }
        if let promo, !promo.isEmpty { cuerpo["promotionCode"] = promo }
        if let origen { cuerpo["source"] = origen }
        let r: Respuesta = try await pedir("/orders", metodo: "POST", cuerpo: cuerpo, cabeceras: ["Idempotency-Key": llave])
        return OrdenCreada(publicId: r.publicId, token: r.capabilityToken ?? "",
                           urlPago: r.paymentAction?.redirectUrl.flatMap(URL.init(string:)), total: r.totalAmount?.valor)
    }

    /// Total real del carrito antes de pagar (mismo cálculo que `POST /orders`), con una línea por oferta.
    func calcularTotal(eventId: String, lineas: [(ofertaId: String, cantidad: Int)], promo: String? = nil) async throws -> TotalCarrito {
        var cuerpo: [String: Any] = [
            "eventId": eventId,
            "items": lineas.map { ["offerId": $0.ofertaId, "quantity": $0.cantidad] as [String: Any] },
        ]
        if let promo, !promo.isEmpty { cuerpo["promotionCode"] = promo }
        return try await pedir("/pricing/calculate-cart", metodo: "POST", cuerpo: cuerpo)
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
    /// `general`: la app ExperienceBT pide las compras de todos los clientes en un solo correo.
    func recuperar(correo: String, general: Bool = false) async throws {
        struct Ok: Decodable { let ok: Bool? }
        let _: Ok = try await pedir(general ? "/orders/recover/app" : "/orders/recover", metodo: "POST", cuerpo: [
            "email": correo.trimmingCharacters(in: .whitespaces).lowercased(),
        ])
    }

    /// `POST /assistant/ask` (ola 3). `x-device-id`: id de instalación (tope de 40 al día por teléfono).
    /// 429/503 con `ASSISTANT_LIMIT`/`ASSISTANT_OFF`: la vista contesta con la FAQ local.
    func preguntar(_ cuerpo: [String: Any], dispositivo: String) async throws -> AsistenteIa.Respuesta {
        AsistenteIa.leer(try await enviar("/assistant/ask", metodo: "POST", cuerpo: cuerpo, cabeceras: ["x-device-id": dispositivo]))
    }

    /// `POST /devices` (avisos push, ola 3): lista completa del teléfono (reemplaza la anterior).
    func registrarDispositivo(token: String, slugs: [String], ordenes: [(String, String)]) async throws {
        _ = try await enviar("/devices", metodo: "POST", cuerpo: [
            "token": token,
            "platform": "ios",
            "eventSlugs": slugs,
            "orders": ordenes.map { ["publicId": $0.0, "token": $0.1] },
        ], cabeceras: [:])
    }

    /// Lo mismo para la app ExperienceBT (`POST /devices/app`): cada evento guardado dice de qué cliente es.
    func registrarDispositivoApp(token: String, eventos: [(String, String)], ordenes: [(String, String)]) async throws {
        _ = try await enviar("/devices/app", metodo: "POST", cuerpo: [
            "token": token,
            "platform": "ios",
            "events": eventos.map { ["tenant": $0.0, "slug": $0.1] },
            "orders": ordenes.map { ["publicId": $0.0, "token": $0.1] },
        ], cabeceras: [:])
    }

    // MARK: Cuenta entre teléfonos (ola 3 §3.1)
    // Las cuentas son de toda la plataforma: cualquier host sirve. Con `X-Client-Platform: ios` la API devuelve
    // `{ accessToken, refreshToken, expiresIn, user }` y acepta el refresh en el cuerpo.

    /// `codigo`: verificación en dos pasos (el de su app o uno de respaldo); solo si la cuenta lo pide.
    func entrar(correo: String, contrasena: String, codigo: String? = nil) async throws -> [String: Any] {
        var cuerpo: [String: Any] = ["email": correo.trimmingCharacters(in: .whitespaces).lowercased(), "password": contrasena]
        if let codigo { cuerpo["code"] = codigo.trimmingCharacters(in: .whitespaces) }
        return try objeto(try await enviar("/auth/login", metodo: "POST", cuerpo: cuerpo, cabeceras: [:]))
    }

    func registrar(nombre: String, apellido: String, correo: String, contrasena: String) async throws -> [String: Any] {
        let ap = apellido.trimmingCharacters(in: .whitespaces)
        return try objeto(try await enviar("/auth/register", metodo: "POST", cuerpo: [
            "firstName": nombre.trimmingCharacters(in: .whitespaces),
            "lastName": ap.isEmpty ? "-" : ap,
            "email": correo.trimmingCharacters(in: .whitespaces).lowercased(),
            "password": contrasena,
        ], cabeceras: [:]))
    }

    /// Accesos externos con sus llaves puestas en el servidor (`google`, `apple`).
    func accesos() async throws -> Set<String> {
        let o = try objeto(try await enviar("/auth/oauth/providers", metodo: "GET", cuerpo: nil, cabeceras: [:]))
        return Set(o.filter { ($0.value as? Bool) == true }.keys)
    }

    func canjearAcceso(ticket: String, verificador: String) async throws -> [String: Any] {
        try objeto(try await enviar("/auth/oauth/exchange", metodo: "POST", cuerpo: ["ticket": ticket, "verifier": verificador], cabeceras: [:]))
    }

    func entrarConApple(token: String, nonce: String, nombre: String?, apellido: String?) async throws -> [String: Any] {
        var cuerpo: [String: Any] = ["identityToken": token, "nonce": nonce]
        if let nombre, !nombre.isEmpty { cuerpo["firstName"] = nombre }
        if let apellido, !apellido.isEmpty { cuerpo["lastName"] = apellido }
        return try objeto(try await enviar("/auth/oauth/apple/native", metodo: "POST", cuerpo: cuerpo, cabeceras: [:]))
    }

    /// Correo para elegir contraseña nueva. Al abrirlo, el correo queda verificado y salen todas sus compras.
    func olvideContrasena(correo: String) async throws {
        _ = try await enviar("/auth/forgot-password", metodo: "POST", cuerpo: [
            "email": correo.trimmingCharacters(in: .whitespaces).lowercased(),
        ], cabeceras: [:])
    }

    func renovarSesion(_ refresh: String) async throws -> [String: Any] {
        try objeto(try await enviar("/auth/refresh", metodo: "POST", cuerpo: ["refreshToken": refresh], cabeceras: [:]))
    }

    func salirSesion(_ refresh: String) async throws {
        _ = try await enviar("/auth/logout", metodo: "POST", cuerpo: ["refreshToken": refresh], cabeceras: [:])
    }

    func miCuenta(acceso: String) async throws -> [String: Any] {
        try objeto(try await enviar("/auth/me", metodo: "GET", cuerpo: nil, cabeceras: ["Authorization": "Bearer \(acceso)"]))
    }

    /// `GET /mobile/bootstrap`: puesto, cliente y eventos de una cuenta de trabajo.
    func trabajo(acceso: String) async throws -> [String: Any] {
        try objeto(try await enviar("/mobile/bootstrap", metodo: "GET", cuerpo: nil, cabeceras: ["Authorization": "Bearer \(acceso)"]))
    }

    func borrarCuenta(acceso: String, contrasena: String?) async throws {
        _ = try await enviar("/auth/me", metodo: "DELETE", cuerpo: contrasena.map { ["password": $0] } ?? [:], cabeceras: ["Authorization": "Bearer \(acceso)"])
    }

    /// `GET /orders/mine`: compras de la cuenta en todos los clientes, cada una con su host y su llave.
    func comprasDeCuenta(acceso: String) async throws -> [[String: Any]] {
        let datos = try await enviar("/orders/mine?limit=100", metodo: "GET", cuerpo: nil, cabeceras: ["Authorization": "Bearer \(acceso)"])
        guard let arr = (try? JSONSerialization.jsonObject(with: datos)) as? [[String: Any]] else {
            throw ApiError(status: 200, mensaje: "Respuesta inesperada del servidor.")
        }
        return arr
    }

    /// `POST /orders/claim`: la cuenta se queda con las compras que este teléfono ya tiene (publicId + llave).
    func ligarCompras(acceso: String, ordenes: [(String, String)]) async throws {
        _ = try await enviar("/orders/claim", metodo: "POST", cuerpo: [
            "orders": ordenes.prefix(50).map { ["publicId": $0.0, "token": $0.1] },
        ], cabeceras: ["Authorization": "Bearer \(acceso)"])
    }

    // MARK: Transferir boletos

    func transferir(acceso: String, ticketId: String, correo: String, mensaje: String) async throws {
        var cuerpo: [String: Any] = ["ticketId": ticketId, "toEmail": correo]
        if !mensaje.isEmpty { cuerpo["message"] = mensaje }
        _ = try await enviar("/tickets/transfer", metodo: "POST", cuerpo: cuerpo, cabeceras: ["Authorization": "Bearer \(acceso)"])
    }

    func aceptarTransferencia(acceso: String, codigo: String) async throws {
        _ = try await enviar("/tickets/transfer/accept", metodo: "POST", cuerpo: ["transferCode": codigo], cabeceras: ["Authorization": "Bearer \(acceso)"])
    }

    func cancelarTransferencia(acceso: String, id: String) async throws {
        _ = try await enviar("/tickets/transfer/\(Self.consulta(id))/cancel", metodo: "POST", cuerpo: [:], cabeceras: ["Authorization": "Bearer \(acceso)"])
    }

    func transferencias(acceso: String) async throws -> [String: Any] {
        try objeto(try await enviar("/tickets/transfer/mine", metodo: "GET", cuerpo: nil, cabeceras: ["Authorization": "Bearer \(acceso)"]))
    }

    func pasesRecibidos(acceso: String) async throws -> [String: Any] {
        try objeto(try await enviar("/tickets/transfer/received-passes", metodo: "GET", cuerpo: nil, cabeceras: ["Authorization": "Bearer \(acceso)"]))
    }

    private func objeto(_ datos: Data) throws -> [String: Any] {
        guard let o = (try? JSONSerialization.jsonObject(with: datos)) as? [String: Any] else {
            throw ApiError(status: 200, mensaje: "Respuesta inesperada del servidor.")
        }
        return o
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
            guard let url = URL(string: apiBase.absoluteString + "/inventory/holds/\(Self.consulta(id))?sessionId=\(Self.consulta(sesion))") else { continue }
            var r = URLRequest(url: url)
            r.httpMethod = "DELETE"
            _ = try? await Self.sesion.data(for: r)
        }
    }

    // MARK: HTTP

    private func pedir<T: Decodable>(_ ruta: String, metodo: String = "GET", cuerpo: [String: Any]? = nil, crudo: Data? = nil,
                                     cabeceras: [String: String] = [:], sesion: URLSession = Api.sesion) async throws -> T {
        let datos = try await enviar(ruta, metodo: metodo, cuerpo: cuerpo, crudo: crudo, cabeceras: cabeceras, sesion: sesion)
        do {
            return try JsonApi.decodificador.decode(T.self, from: datos)
        } catch {
            throw ApiError(status: 200, mensaje: "Respuesta inesperada del servidor.")
        }
    }

    private func enviar(_ ruta: String, metodo: String, cuerpo: [String: Any]?, crudo: Data? = nil, cabeceras: [String: String],
                        sesion: URLSession = Api.sesion) async throws -> Data {
        #if DEBUG
        // Capturas del capataz: `-sinRed YES` simula el teléfono sin señal.
        if UserDefaults.standard.bool(forKey: "sinRed") { throw ApiError(status: 0, mensaje: "Sin conexión. Revisa tu señal e inténtalo de nuevo.") }
        #endif
        guard let url = URL(string: apiBase.absoluteString + ruta) else { throw ApiError(status: -1, mensaje: "Dirección inválida.") }
        var r = URLRequest(url: url)
        r.httpMethod = metodo
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        r.setValue("ios", forHTTPHeaderField: "X-Client-Platform")
        r.setValue("es-MX", forHTTPHeaderField: "Accept-Language")
        r.setValue(Self.agente, forHTTPHeaderField: "User-Agent")
        cabeceras.forEach { r.setValue($0.value, forHTTPHeaderField: $0.key) }
        if let json = try crudo ?? cuerpo.map({ try JSONSerialization.data(withJSONObject: $0) }) {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = json
        }
        let datos: Data
        let respuesta: URLResponse
        do {
            (datos, respuesta) = try await sesion.data(for: r)
        } catch {
            throw ApiError(status: 0, mensaje: "Sin conexión. Revisa tu señal e inténtalo de nuevo.")
        }
        if let http = respuesta as? HTTPURLResponse { RelojServidor.anotar(http) }
        let codigo = (respuesta as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(codigo) else {
            let cuerpoError = (try? JSONSerialization.jsonObject(with: datos)) as? [String: Any]
            var error = ApiError(status: codigo, mensaje: Self.mensaje(codigo, datos), codigo: cuerpoError?["code"] as? String)
            if error.codigo == nil, let texto = cuerpoError?["message"] as? String, Self.apartadoYaNo(texto) { error.codigo = ApiError.apartadoVencido }
            if error.codigo == "ORDER_PENDING", let id = cuerpoError?["publicId"] as? String, let token = cuerpoError?["capabilityToken"] as? String {
                error.pendiente = (id, token)
            }
            throw error
        }
        return datos
    }

    /// Escapa un valor de consulta (el token puede traer `+`, `/` o `=`).
    static func consulta(_ valor: String) -> String {
        valor.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")) ?? valor
    }

    private static func apartadoYaNo(_ texto: String) -> Bool { texto.contains("Invalid or expired holds") || texto.contains("Hold expired") }

    /// Los avisos que la API manda en inglés y que un comprador sí puede ver el día de la apertura.
    static func traducir(_ texto: String) -> String? {
        if texto.contains("Not enough tickets") { return "Ya no quedan suficientes boletos de este tipo. Elige menos o prueba con otro." }
        if apartadoYaNo(texto) { return "Tus boletos se liberaron antes de pagar. Vuelve a elegirlos." }
        if texto.contains("fraud") { return "No pudimos completar esta compra. Inténtalo más tarde o compra en taquilla." }
        if texto.hasPrefix("Offer ") { return "Estos boletos ya no están a la venta. Elige otros." }
        return nil
    }

    private static func mensaje(_ codigo: Int, _ datos: Data) -> String {
        let api = (try? JSONSerialization.jsonObject(with: datos) as? [String: Any]).flatMap { o -> String? in
            if let arr = o["message"] as? [String] { return arr.joined(separator: ". ") }
            return o["message"] as? String
        }
        if codigo >= 500 { return "El servicio no respondió. Inténtalo en un momento." }
        if codigo == 429 { return "Hay mucha demanda. Espera unos segundos e inténtalo otra vez." }
        if let api, api.rangeOfCharacter(from: CharacterSet(charactersIn: "áéíóúñ¿")) != nil { return api }
        if let api, let claro = traducir(api) { return claro }
        if codigo == 409 || codigo == 410 { return "Los accesos cambiaron mientras comprabas. Vuelve a elegir." }
        return "No pudimos completar la operación (\(codigo))."
    }
}
