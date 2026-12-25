import Foundation

/// Todas las llamadas de la consola de plataforma, en un solo sitio. Espejo de
/// `PlatformRepository.kt`.
///
/// Detalle que manda en el diseño de estas pantallas: salvo
/// `admin/platform/clients`, cada endpoint de esta consola resuelve el cliente
/// con `resolveOrganization()`. Una cuenta de plataforma sin organización en su
/// token DEBE nombrar el cliente por `organizationId`; si no, la API responde 400
/// pidiéndolo. De ahí el selector de cliente que comparten Inicio, Órdenes,
/// Liquidaciones, Reportes y Auditoría.
struct PlatformRepository: Sendable {

    static let ordersPage = 40
    static let auditPage = 50

    // MARK: Inicio

    func overview() async throws -> PlatformOverview {
        PlatformOverview(try await EventsApi.platformOverview())
    }

    func executive(organizationId: String?, from: String? = nil, to: String? = nil) async throws -> ExecutiveMetrics {
        try await EventsApi.executive(organizationId: organizationId, from: from, to: to)
    }

    /// Se lee en crudo: la ruta envuelve el resultado en `{alerts:[…]}` y el
    /// desenvoltorio de `EventsApi` no conoce esa clave.
    func alerts(organizationId: String?) async throws -> [PlatformAlert] {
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

    /// `admin/orders` pagina por cursor y no dice si quedan más: se infiere de
    /// que la página venga llena. Ojo con `status`/`eventId`: la API valida el
    /// query con lista blanca y rechaza (400) cualquier parámetro que no declare
    /// su DTO, así que solo se mandan `organizationId`, `cursor` y `limit`.
    func orders(organizationId: String?, cursor: String?, limit: Int = ordersPage) async throws -> OrdersPage {
        let rows = try await EventsApi.orders(organizationId: organizationId, cursor: cursor, limit: limit)
            .compactMap(OrderRowView.init)
        return OrdersPage(rows: rows, cursor: rows.last?.id, hasMore: rows.count >= limit)
    }

    func order(orderId: String, organizationId: String?) async throws -> OrderDetailView? {
        OrderDetailView(try await EventsApi.order(orderId: orderId, organizationId: organizationId))
    }

    func refund(orderId: String, reason: String, organizationId: String?) async throws {
        _ = try await EventsApi.refund(orderId: orderId, body: ["reason": .string(reason)], organizationId: organizationId)
    }

    // MARK: Liquidaciones

    /// También en crudo: `admin/payouts` responde `{byChannel:[…], payouts:[…]}`
    /// y el camino tipado devolvería una lista vacía.
    func payouts(organizationId: String?) async throws -> PayoutsView {
        let data = try await ApiClient.shared.get(
            "admin/payouts",
            query: ["organizationId": organizationId]
        )
        return PayoutsView(JsonMaps.toObject(data))
    }

    // MARK: Reportes

    func salesPace(organizationId: String?) async throws -> [SalesPaceRow] {
        let root = try await EventsApi.salesPace(organizationId: organizationId)
        return JsonMaps.list(root, "events").compactMap(SalesPaceRow.init)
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
