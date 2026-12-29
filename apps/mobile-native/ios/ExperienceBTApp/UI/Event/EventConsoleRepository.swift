import Foundation

/// Una serie de `metrics/timeseries`, ya desenvuelta.
struct TimeSeriesResult: Equatable, Sendable {
    let label: String
    let unit: String
    let points: [JsonObject]
}

/// Acceso a la API para toda la consola de evento. Espejo de
/// `EventConsoleRepository.kt`.
///
/// Las respuestas con DTO fijo se devuelven tipadas; las demás se leen con
/// `JsonMaps` porque la API no envuelve ni tipa: unas rutas devuelven un array
/// pelado (`admin/orders`, `venues/:id/access-zones`, `taquilla/z-reports`) y
/// otras un objeto con la lista dentro (las rutas de `metrics`).
struct EventConsoleRepository: Sendable {

    private let access = AccessRepository()

    // MARK: Evento

    func hub(eventId: String) async throws -> EventHub {
        // Lo usan cinco módulos: el que se abra después sale al instante con lo que trajo el anterior.
        let hub = try await EventsApi.hub(eventId: eventId)
        Memoria.shared.guardar(hub, en: "hub:\(eventId)")
        return hub
    }

    func schedule(eventId: String) async throws -> EventSchedule {
        try await EventsApi.schedule(eventId: eventId)
    }

    /// `reason` es obligatorio en la API (1..500) y queda en la auditoría; por
    /// eso la pantalla lo pide en vez de inventar un texto.
    func reschedule(eventId: String, startsAtIso: String, reason: String, avisar: Bool, aunqueChoque: Bool) async throws {
        _ = try await EventsApi.reschedule(
            eventId: eventId,
            body: ["startsAt": .string(startsAtIso), "reason": .string(reason), "notify": .bool(avisar), "force": .bool(aunqueChoque)]
        )
    }

    func cancelar(eventId: String, reason: String, avisar: Bool) async throws {
        try await EventsApi.cancelar(eventId: eventId, body: ["reason": .string(reason), "notify": .bool(avisar)])
    }

    func compradores(eventId: String) async throws -> Int? {
        try await EventsApi.compradores(eventId: eventId)
    }

    func setWindows(eventId: String, body: JsonObject) async throws {
        _ = try await EventsApi.setWindows(eventId: eventId, body: body)
    }

    // MARK: Venta

    func updateOffer(eventId: String, offerId: String, body: JsonObject) async throws {
        _ = try await ApiClient.shared.put("events/manage/\(eventId)/offers/\(offerId)", body: body)
    }

    func saleSettings(eventId: String) async throws -> JsonObject {
        JsonMaps.toObject(try await ApiClient.shared.get("events/manage/\(eventId)/sale-settings"))
    }

    func saveSaleSettings(eventId: String, body: JsonObject) async throws -> JsonObject {
        JsonMaps.toObject(try await ApiClient.shared.put("events/manage/\(eventId)/sale-settings", body: body))
    }

    func salesCsv(organizationId: String, page: Int) async throws -> String {
        let data = try await ApiClient.shared.get("reports/export/sales/\(organizationId)", query: ["page": String(page), "pageSize": "5000"])
        return String(decoding: data, as: UTF8.self)
    }

    // MARK: Métricas

    func executive(organizationId: String, eventId: String) async throws -> ExecutiveMetrics {
        try await EventsApi.executive(organizationId: organizationId, eventId: eventId)
    }

    func accessLive(organizationId: String, eventId: String) async throws -> AforoSnapshot {
        try await access.live(organizationId: organizationId, eventId: eventId)
    }

    /// Filas de `metrics/events/sales-pace`; la API las devuelve de toda la
    /// organización.
    func salesPace(organizationId: String) async throws -> [JsonObject] {
        let root = try await EventsApi.salesPace(organizationId: organizationId)
        return JsonMaps.list(root, "events")
    }

    /// Puntos de la primera serie de `metrics/timeseries`, ya filtrados por
    /// evento.
    ///
    /// Se lee en crudo: la respuesta envuelve las series en `{series:[…]}` y
    /// `EventsApi.timeseries` desenvuelve `items|data|results|rows`, que no
    /// incluye esa clave.
    func timeseries(
        organizationId: String,
        eventId: String,
        metric: String,
        granularity: String = "day"
    ) async throws -> TimeSeriesResult {
        let data = try await ApiClient.shared.get(
            "metrics/timeseries",
            query: [
                "organizationId": organizationId,
                "metric": metric,
                "granularity": granularity,
                "eventId": eventId
            ]
        )
        let root = JsonMaps.toObject(data)
        let series = JsonMaps.list(root, "series").first ?? [:]
        let label = JsonMaps.str(series, "label")
        return TimeSeriesResult(
            label: label.isEmpty ? metric : label,
            unit: JsonMaps.str(series, "unit"),
            points: JsonMaps.list(series, "points")
        )
    }

    // MARK: Órdenes

    func orders(organizationId: String, cursor: String?, limit: Int) async throws -> [JsonObject] {
        // `eventId` y `status` van en nil a propósito: la API rechaza con 400
        // cualquier query que no declare (`forbidNonWhitelisted`), y
        // `admin/orders` solo acepta organizationId, cursor y limit.
        try await EventsApi.orders(organizationId: organizationId, cursor: cursor, limit: limit)
    }

    func order(orderId: String, organizationId: String) async throws -> JsonObject {
        try await EventsApi.order(orderId: orderId, organizationId: organizationId)
    }

    func refund(orderId: String, pedido: JsonObject, organizationId: String) async throws {
        _ = try await EventsApi.refund(orderId: orderId, body: pedido, organizationId: organizationId)
    }

    // MARK: Canales

    func channelHealth(eventId: String) async throws -> [ChannelHealth] {
        try await EventsApi.channelHealth(eventId: eventId)
    }

    func configureChannels(eventId: String, body: JsonObject) async throws {
        _ = try await ApiClient.shared.post("channels/\(eventId)/configure", body: body)
    }

    func allocate(eventId: String, totalTickets: Int) async throws {
        _ = try await EventsApi.allocateInventory(
            eventId: eventId,
            body: ["totalTickets": .number(Double(totalTickets))]
        )
    }

    // MARK: Taquillas

    func zReports(organizationId: String, take: Int, skip: Int) async throws -> [JsonObject] {
        try await TaquillaApi.zReports(organizationId: organizationId, take: take, skip: skip)
    }

    func sessionSummary(sessionId: String) async throws -> JsonObject {
        try await TaquillaApi.sessionSummary(sessionId: sessionId)
    }

    // MARK: Zonas

    func zones(venueId: String) async throws -> [JsonObject] {
        try await EventsApi.accessZones(venueId: venueId)
    }

    func createZone(venueId: String, name: String, capacity: Int?) async throws {
        var body: JsonObject = ["name": .string(name)]
        if let capacity { body["capacity"] = .number(Double(capacity)) }
        _ = try await EventsApi.createZone(venueId: venueId, body: body)
    }

    func updateZone(venueId: String, zoneId: String, name: String?, capacity: Int?) async throws {
        var body: JsonObject = [:]
        if let name, !name.isEmpty { body["name"] = .string(name) }
        if let capacity { body["capacity"] = .number(Double(capacity)) }
        _ = try await EventsApi.updateZone(venueId: venueId, zoneId: zoneId, body: body)
    }

    // MARK: Auditoría

    func audit(organizationId: String, cursor: String?, limit: Int) async throws -> [JsonObject] {
        try await EventsApi.audit(organizationId: organizationId, cursor: cursor, limit: limit)
    }
}

// MARK: - Lectura del hub

/// Importe de una fila de `hub.channels`. La API la agrupa con Prisma, así que
/// llega como `_sum.totalAmount`.
func channelRevenue(_ row: JsonObject) -> Double {
    JsonMaps.num(JsonMaps.object(row, "_sum"), "totalAmount")
        ?? JsonMaps.num(row, "revenue", "totalAmount")
        ?? 0
}

func channelOrders(_ row: JsonObject) -> Int {
    JsonMaps.int(row, "_count") ?? JsonMaps.int(JsonMaps.object(row, "_count"), "_all") ?? 0
}
