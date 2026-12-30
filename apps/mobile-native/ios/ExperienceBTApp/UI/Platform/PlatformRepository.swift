import Foundation

/// Todas las llamadas de la consola de plataforma, en un solo sitio. Espejo de
/// `PlatformRepository.kt`.
///
/// `organizationId == nil` es «Todos los clientes». El resumen del día y la lista
/// de órdenes los junta la API; las métricas, las liquidaciones y el detalle de
/// una orden exigen un cliente (400 si falta), así que aquí se pregunta por cada
/// uno y se suma.
struct PlatformRepository: Sendable {

    static let ordersPage = 40
    static let auditPage = 50

    /// La misma pregunta a cada cliente, a la vez y en el orden de la lista. Si uno
    /// falla, falla todo: una suma incompleta se leería como el total.
    private func porCliente<T: Sendable>(
        _ pregunta: @escaping @Sendable (PlatformClient) async throws -> T
    ) async throws -> [(cliente: PlatformClient, dato: T)] {
        let clientes = try await clients()
        let datos = try await withThrowingTaskGroup(of: (Int, T).self) { grupo in
            for (i, cliente) in clientes.enumerated() {
                grupo.addTask { (i, try await pregunta(cliente)) }
            }
            var juntos: [Int: T] = [:]
            for try await (i, dato) in grupo { juntos[i] = dato }
            return juntos
        }
        return clientes.enumerated().compactMap { i, cliente in datos[i].map { (cliente, $0) } }
    }

    // MARK: Inicio

    func overview(organizationId: String?) async throws -> PlatformOverview {
        PlatformOverview(try await EventsApi.platformOverview(organizationId: organizationId))
    }

    func executive(organizationId: String?, from: String? = nil, to: String? = nil) async throws -> ExecutiveMetrics {
        if let organizationId {
            return try await EventsApi.executive(organizationId: organizationId, from: from, to: to)
        }
        return ExecutiveMetrics(sumando: try await porCliente {
            try await EventsApi.executive(organizationId: $0.id, from: from, to: to)
        }.map { $0.dato })
    }

    /// De todos los clientes. Solo se le contesta a quien opera la plataforma completa.
    func porDevolver() async throws -> [PorDevolver] {
        PorDevolver.lista(JsonMaps.toObject(try await ApiClient.shared.get("admin/platform/money-waiting")))
    }

    /// Se lee en crudo: la ruta envuelve el resultado en `{alerts:[…]}` y el
    /// desenvoltorio de `EventsApi` no conoce esa clave.
    func alerts(organizationId: String?) async throws -> [PlatformAlert] {
        guard let organizationId else {
            let orden = ["critical": 0, "warning": 1]
            return try await porCliente { try await alerts(organizationId: $0.id) }
                .flatMap { cliente, avisos in avisos.map { $0.de(cliente) } }
                .sorted { (orden[$0.severity] ?? 2) < (orden[$1.severity] ?? 2) }
        }
        let data = try await ApiClient.shared.get(
            "metrics/alerts",
            query: ["organizationId": organizationId]
        )
        return JsonMaps.list(JsonMaps.toObject(data), "alerts").compactMap(PlatformAlert.init)
    }

    // MARK: Clientes

    func clients() async throws -> [PlatformClient] {
        try await EventsApi.clients().compactMap(PlatformClient.init)
    }

    // MARK: Recintos

    func venues() async throws -> [VenueRow] {
        let data = try await ApiClient.shared.get("admin/platform/venue-catalog", query: ["take": "200"])
        let rows = (try JSONSerialization.jsonObject(with: data)) as? [[String: Any]] ?? []
        return rows.compactMap(VenueRow.init).sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    func venue(_ id: String) async throws -> VenueDetail {
        try Self.venueDetail(await ApiClient.shared.get("admin/platform/venue-catalog/\(id)"))
    }

    /// El servidor entiende la frase y arma la vista con el plano guardado.
    func buildVenue3D(_ id: String) async throws -> VenueDetail {
        let body: [String: AnyJSON] = ["message": .string("Hazme este mapa en 3D realista"), "history": .array([])]
        return try Self.venueDetail(await ApiClient.shared.post("admin/platform/venue-catalog/\(id)/chat", body: body))
    }

    private static func venueDetail(_ data: Data) throws -> VenueDetail {
        guard let detail = VenueDetail(data) else { throw URLError(.cannotParseResponse) }
        return detail
    }

    func buscarRecintos(_ q: String) async throws -> [VenueSuggestion] {
        let data = try await ApiClient.shared.get("admin/platform/venue-catalog", query: ["q": q])
        return JsonMaps.toList(data).compactMap { VenueSuggestion($0, delCatalogo: true) }
    }

    /// Recintos que este cliente ya usó.
    func recintosDeCliente(_ orgId: String) async throws -> [VenueSuggestion] {
        let data = try await ApiClient.shared.get("admin/platform/clients/\(orgId)/venues")
        return JsonMaps.toList(data).compactMap { VenueSuggestion($0, delCatalogo: false) }
    }

    // MARK: Altas de clientes y eventos

    /// Lee carteles, fotos y logos. No guarda nada.
    func interpretarArte(_ body: JsonObject) async throws -> LecturaArte {
        LecturaArte(try await enviar("ai-studio/arte/interpretar", body))
    }

    func crearCliente(_ body: JsonObject) async throws -> JsonObject { try await enviar("admin/platform/clients", body) }

    func crearEvento(_ orgId: String, _ body: JsonObject) async throws -> JsonObject {
        try await enviar("admin/platform/clients/\(orgId)/events", body)
    }

    func cambiarCliente(_ orgId: String, _ body: JsonObject) async throws {
        _ = try await ApiClient.shared.patch("admin/platform/clients/\(orgId)", body: body)
    }

    func abrirDominio(_ orgId: String) async throws {
        _ = try await enviar(
            "ai-studio/domains/\(orgId)/provision",
            ["surfaces": .array([.string("storefront")]), "mode": .string("event_end"), "graceDays": .number(7)]
        )
    }

    /// `kind`: "logo" o "cover".
    func imagenDeCliente(_ orgId: String, kind: String, dataUrl: String) async throws {
        _ = try await enviar("admin/platform/clients/\(orgId)/assets", ["kind": .string(kind), "dataUrl": .string(dataUrl)])
    }

    func fotoDeCliente(_ orgId: String, dataUrl: String) async throws {
        _ = try await enviar("ai-studio/storefront/\(orgId)/photos", ["dataUrl": .string(dataUrl)])
    }

    func arteDeEvento(_ eventIds: [String], dataUrl: String, tipo: String) async throws {
        _ = try await enviar(
            "ai-studio/arte/evento",
            ["eventIds": .array(eventIds.map { .string($0) }), "dataUrl": .string(dataUrl), "tipo": .string(tipo)]
        )
    }

    /// El logotipo que propuso la IA; sin él, el primero que arma la plataforma.
    /// También si el servidor no lo acepta: la receta lleva el nombre escrito, y
    /// la persona pudo cambiarlo después.
    func ponerLogotipo(_ orgId: String, receta: JsonObject?) async throws {
        let ruta = "admin/platform/clients/\(orgId)/logotipo"
        if let receta, (try? await ApiClient.shared.put(ruta, body: ["receta": AnyJSON.object(receta)])) != nil { return }
        let opciones = JsonMaps.toObject(try await ApiClient.shared.get(ruta))
        guard let primera = JsonMaps.list(opciones, "propuestas").first else { throw URLError(.cannotParseResponse) }
        _ = try await ApiClient.shared.put(ruta, body: ["receta": AnyJSON.object(primera)])
    }

    private func enviar(_ ruta: String, _ body: JsonObject) async throws -> JsonObject {
        JsonMaps.toObject(try await ApiClient.shared.post(ruta, body: body))
    }

    // MARK: Órdenes

    /// `admin/orders` pagina por cursor y no dice si quedan más: se infiere de que la página venga llena.
    func orders(organizationId: String?, cursor: String?, limit: Int = ordersPage, eventId: String? = nil, q: String? = nil) async throws -> OrdersPage {
        let rows = try await EventsApi.orders(organizationId: organizationId, eventId: eventId, cursor: cursor, limit: limit, q: q)
            .compactMap(OrderRowView.init)
        return OrdersPage(rows: rows, cursor: rows.last?.id, hasMore: rows.count >= limit)
    }

    func order(orderId: String, organizationId: String?) async throws -> OrderDetailView? {
        let dueno = try await cliente(deLaOrden: orderId, elegido: organizationId)
        return OrderDetailView(try await EventsApi.order(orderId: orderId, organizationId: dueno))
    }

    /// Con «Todos», de quién es la orden: solo su cliente la encuentra, los demás responden 403 o 404.
    private func cliente(deLaOrden orderId: String, elegido: String?) async throws -> String? {
        if let elegido { return elegido }
        let hallazgos = try await porCliente { cliente -> Bool in
            do {
                _ = try await EventsApi.order(orderId: orderId, organizationId: cliente.id)
                return true
            } catch let error as ApiError where error.isForbidden || error.isNotFound {
                return false
            }
        }
        guard let dueno = hallazgos.first(where: { $0.dato }) else { throw ApiError.http(404, nil) }
        return dueno.cliente.id
    }

    func refund(orderId: String, pedido: JsonObject, organizationId: String?) async throws {
        let organizationId = try await cliente(deLaOrden: orderId, elegido: organizationId)
        _ = try await EventsApi.refund(orderId: orderId, body: pedido, organizationId: organizationId)
    }

    /// Vuelve a mandar la confirmación y los boletos. `forzar`: aunque ya haya entrado.
    func reenviarBoletos(orderId: String, organizationId: String?, forzar: Bool) async throws {
        let dueno = try await cliente(deLaOrden: orderId, elegido: organizationId)
        let cuerpo: JsonObject = forzar ? ["force": .bool(true)] : [:]
        _ = try await ApiClient.shared.post("admin/orders/\(orderId)/resend-email", body: cuerpo, query: ["organizationId": dueno])
    }

    func corregirCorreo(orderId: String, organizationId: String?, correo: String, reenviar: Bool) async throws {
        let dueno = try await cliente(deLaOrden: orderId, elegido: organizationId)
        let cuerpo: JsonObject = ["email": .string(correo), "resend": .bool(reenviar)]
        _ = try await ApiClient.shared.patch("admin/orders/\(orderId)/buyer-email", body: cuerpo, query: ["organizationId": dueno])
    }

    /// Solo una compra sin pagar: la pagada se reembolsa.
    func cancelarOrden(orderId: String, organizationId: String?) async throws {
        let dueno = try await cliente(deLaOrden: orderId, elegido: organizationId)
        _ = try await ApiClient.shared.post("admin/orders/\(orderId)/cancel", body: JsonObject(), query: ["organizationId": dueno])
    }

    // MARK: Liquidaciones

    /// También en crudo: `admin/payouts` responde `{byChannel:[…], payouts:[…]}`
    /// y el camino tipado devolvería una lista vacía.
    func payouts(organizationId: String?) async throws -> PayoutsView {
        guard let organizationId else {
            return PayoutsView(juntando: try await porCliente { try await payouts(organizationId: $0.id) }
                .map { (cliente: $0.cliente.name, vista: $0.dato) })
        }
        let data = try await ApiClient.shared.get(
            "admin/payouts",
            query: ["organizationId": organizationId]
        )
        return PayoutsView(JsonMaps.toObject(data))
    }

    // MARK: Reportes

    func salesPace(organizationId: String?, from: String? = nil, to: String? = nil) async throws -> [SalesPaceRow] {
        guard let organizationId else {
            return try await porCliente { try await salesPace(organizationId: $0.id, from: from, to: to) }
                .flatMap { $0.dato }
                .sorted { ($0.startsAt ?? "9") < ($1.startsAt ?? "9") }
        }
        let root = try await EventsApi.salesPace(organizationId: organizationId, from: from, to: to)
        return JsonMaps.list(root, "events").compactMap(SalesPaceRow.init)
    }

    /// Lo cobrado por día, con los días en cero. Se pide por hora y se junta aquí:
    /// el día del servidor cierra a las 6 de la tarde de México.
    func ventaPorDia(organizationId: String?, desde: Date, hasta: Date = Date()) async throws -> [EbtPunto] {
        let texto = ISO8601DateFormatter()
        let from = texto.string(from: desde), to = texto.string(from: hasta)
        let porHora: [(Date, Double)]
        if let organizationId {
            porHora = try await Self.horas(organizationId, from, to)
        } else {
            porHora = try await porCliente { try await Self.horas($0.id, from, to) }.flatMap { $0.dato }
        }
        var suma: [Date: Double] = [:]
        for (hora, valor) in porHora { suma[EbtFormat.calendario.startOfDay(for: hora), default: 0] += valor }
        var puntos: [EbtPunto] = []
        var dia = EbtFormat.calendario.startOfDay(for: desde)
        while dia <= hasta {
            let valor = suma[dia] ?? 0
            puntos.append(EbtPunto(eje: EbtFormat.diaCorto(dia), valor: valor, texto: EbtFormat.moneyCorto(valor)))
            guard let siguiente = EbtFormat.calendario.date(byAdding: .day, value: 1, to: dia) else { break }
            dia = siguiente
        }
        return puntos
    }

    private static func horas(_ organizationId: String, _ from: String, _ to: String) async throws -> [(Date, Double)] {
        let data = try await ApiClient.shared.get(
            "metrics/timeseries",
            query: ["organizationId": organizationId, "metric": "revenue", "granularity": "hour", "from": from, "to": to]
        )
        let serie = JsonMaps.list(JsonMaps.toObject(data), "series").first ?? [:]
        return JsonMaps.list(serie, "points").compactMap { punto in
            EbtFormat.parseDate(JsonMaps.str(punto, "bucket")).map { ($0, JsonMaps.num(punto, "value") ?? 0) }
        }
    }

    /// Cuántas compras se pagaron y cuántas no, de todas las que empezaron en el periodo.
    func compras(organizationId: String?, desde: Date, hasta: Date = Date()) async throws -> ResumenCompras {
        guard let organizationId else {
            return try await porCliente { try await compras(organizationId: $0.id, desde: desde, hasta: hasta) }
                .reduce(into: ResumenCompras()) { $0.sumar($1.dato) }
        }
        let texto = ISO8601DateFormatter()
        let data = try await ApiClient.shared.get(
            "metrics/orders",
            query: ["organizationId": organizationId, "from": texto.string(from: desde), "to": texto.string(from: hasta)]
        )
        let grupos = JsonMaps.list(JsonMaps.object(JsonMaps.toObject(data), "volumeByStatus"), "rows")
        return grupos.reduce(into: ResumenCompras()) { $0.sumar(JsonMaps.str($1, "key"), JsonMaps.int($1, "value") ?? 0) }
    }

    /// El día 1 del mes en curso, en hora de México.
    static func inicioDeMes(_ hoy: Date = Date()) -> Date {
        EbtFormat.calendario.date(from: EbtFormat.calendario.dateComponents([.year, .month], from: hoy)) ?? hoy
    }

    // MARK: Auditoría

    func audit(organizationId: String, cursor: String?, limit: Int = auditPage) async throws -> [AuditEntry] {
        try await EventsApi.audit(organizationId: organizationId, cursor: cursor, limit: limit)
            .compactMap(AuditEntry.init)
    }

    /// Rango en ISO-8601 que acepta `@IsDateString` de la API.
    static func range(days: Int) -> (from: String, to: String) {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        let to = Date()
        let from = to.addingTimeInterval(-Double(days) * 24 * 60 * 60)
        return (formatter.string(from: from), formatter.string(from: to))
    }
}
