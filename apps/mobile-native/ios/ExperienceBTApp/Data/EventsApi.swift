import Foundation

/// Consola de evento y plataforma: eventos, fechas, canales, metricas, ordenes.
/// Espejo de `EventsApi.kt`.
///
/// Las rutas sin DTO fijo devuelven `JsonObject` / `[JsonObject]` y se leen con
/// `JsonMaps`, igual que en Android con `ResponseBody` + `JsonMaps`.
enum EventsApi {

    // MARK: Evento

    static func hub(eventId: String) async throws -> EventHub {
        let data = try await ApiClient.shared.get("events/manage/\(eventId)/hub")
        return try ApiClient.decode(data)
    }

    // MARK: Fechas y funciones

    static func schedule(eventId: String) async throws -> EventSchedule {
        let data = try await ApiClient.shared.get("events/schedule/events/\(eventId)")
        return try ApiClient.decode(data)
    }

    static func reschedule(eventId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.patch("events/schedule/events/\(eventId)/reschedule", body: body)
        return JsonMaps.toObject(data)
    }

    static func cancelar(eventId: String, body: JsonObject) async throws {
        _ = try await ApiClient.shared.patch("events/schedule/events/\(eventId)/cancel", body: body)
    }

    /// `{ people }`: a cuántas personas les llegaría el aviso.
    static func compradores(eventId: String) async throws -> Int? {
        JsonMaps.int(JsonMaps.toObject(try await ApiClient.shared.get("events/schedule/events/\(eventId)/buyers")), "people")
    }

    /// Cuánto vendió cada enlace compartido.
    static func origenes(eventId: String) async throws -> OrigenesVenta {
        OrigenesVenta(JsonMaps.toObject(try await ApiClient.shared.get("admin/events/\(eventId)/sources")))
    }

    static func setWindows(eventId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.put("events/schedule/events/\(eventId)/windows", body: body)
        return JsonMaps.toObject(data)
    }

    static func calendar(from: String, to: String) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get(
            "events/schedule/calendar",
            query: ["from": from, "to": to]
        )
        return JsonMaps.toList(data)
    }

    // MARK: Canales

    static func channelHealth(eventId: String) async throws -> [ChannelHealth] {
        let data = try await ApiClient.shared.get("channels/\(eventId)/health")
        return try ApiClient.decodeList(data)
    }

    static func allocateInventory(eventId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("channels/\(eventId)/allocate-inventory", body: body)
        return JsonMaps.toObject(data)
    }

    // MARK: Metricas

    static func executive(
        organizationId: String?,
        eventId: String? = nil,
        from: String? = nil,
        to: String? = nil
    ) async throws -> ExecutiveMetrics {
        let data = try await ApiClient.shared.get(
            "metrics/executive",
            query: ["organizationId": organizationId, "eventId": eventId, "from": from, "to": to]
        )
        return try ApiClient.decode(data)
    }

    static func ordersMetrics(organizationId: String?, eventId: String? = nil) async throws -> JsonObject {
        let data = try await ApiClient.shared.get(
            "metrics/orders",
            query: ["organizationId": organizationId, "eventId": eventId]
        )
        return JsonMaps.toObject(data)
    }

    static func salesPace(organizationId: String?, eventId: String? = nil, from: String? = nil, to: String? = nil) async throws -> JsonObject {
        let data = try await ApiClient.shared.get(
            "metrics/events/sales-pace",
            query: ["organizationId": organizationId, "eventId": eventId, "from": from, "to": to]
        )
        return JsonMaps.toObject(data)
    }

    static func timeseries(
        organizationId: String?,
        metric: String,
        granularity: String = "day",
        eventId: String? = nil,
        from: String? = nil,
        to: String? = nil
    ) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get(
            "metrics/timeseries",
            query: [
                "organizationId": organizationId,
                "metric": metric,
                "granularity": granularity,
                "eventId": eventId,
                "from": from,
                "to": to
            ]
        )
        return JsonMaps.toList(data)
    }

    static func alerts(organizationId: String?) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get("metrics/alerts", query: ["organizationId": organizationId])
        return JsonMaps.toList(data)
    }

    // MARK: Ordenes

    static func orders(
        organizationId: String? = nil,
        eventId: String? = nil,
        status: String? = nil,
        cursor: String? = nil,
        limit: Int = 40,
        q: String? = nil
    ) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get(
            "admin/orders",
            query: [
                "organizationId": organizationId,
                "eventId": eventId,
                "status": status,
                "cursor": cursor,
                "limit": String(limit),
                "q": q
            ]
        )
        return JsonMaps.toList(data)
    }

    static func order(orderId: String, organizationId: String?) async throws -> JsonObject {
        let data = try await ApiClient.shared.get("admin/orders/\(orderId)", query: ["organizationId": organizationId])
        return JsonMaps.toObject(data)
    }

    static func refund(orderId: String, body: JsonObject, organizationId: String?) async throws -> JsonObject {
        let data = try await ApiClient.shared.post(
            "admin/orders/\(orderId)/refund",
            body: body,
            query: ["organizationId": organizationId]
        )
        return JsonMaps.toObject(data)
    }

    // MARK: Plataforma

    static func platformOverview(organizationId: String? = nil) async throws -> JsonObject {
        let data = try await ApiClient.shared.get("admin/platform/overview", query: ["organizationId": organizationId])
        return JsonMaps.toObject(data)
    }

    static func clients() async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get("admin/platform/clients")
        return JsonMaps.toList(data)
    }

    static func payouts(organizationId: String? = nil) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get("admin/payouts", query: ["organizationId": organizationId])
        return JsonMaps.toList(data)
    }

    static func audit(
        organizationId: String,
        cursor: String? = nil,
        limit: Int = 50,
        action: String? = nil
    ) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get(
            "organization/\(organizationId)/audit",
            query: ["cursor": cursor, "limit": String(limit), "action": action]
        )
        return JsonMaps.toList(data)
    }

    // MARK: Zonas de acceso del recinto

    static func accessZones(venueId: String) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get("venues/\(venueId)/access-zones")
        return JsonMaps.toList(data)
    }

    static func createZone(venueId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("venues/\(venueId)/access-zones", body: body)
        return JsonMaps.toObject(data)
    }

    static func updateZone(venueId: String, zoneId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.patch("venues/\(venueId)/access-zones/\(zoneId)", body: body)
        return JsonMaps.toObject(data)
    }
}
