import Foundation

/// Taquilla. Espejo de `TaquillaApi.kt`.
///
/// `X-Channel: TAQUILLA` va en las rutas de venta porque la API reparte
/// inventario por canal y sin la cabecera cuenta la venta como si fuera web.
enum TaquillaApi {

    private static let channelHeader = ["X-Channel": "TAQUILLA"]

    static func initTerminal(_ body: TerminalInitRequest) async throws -> PosTerminal {
        let data = try await ApiClient.shared.post("taquilla/terminal/init", body: body)
        return try ApiClient.decode(data)
    }

    static func startSession(_ body: SessionStartRequest) async throws -> PosSession {
        let data = try await ApiClient.shared.post("taquilla/session/start", body: body)
        return try ApiClient.decode(data)
    }

    static func sessionSummary(sessionId: String) async throws -> JsonObject {
        let data = try await ApiClient.shared.get("taquilla/session/summary", query: ["sessionId": sessionId])
        return JsonMaps.toObject(data)
    }

    static func hold(_ body: HoldRequest) async throws -> HoldResponse {
        let data = try await ApiClient.shared.post("taquilla/holds", body: body, headers: channelHeader)
        return try ApiClient.decode(data)
    }

    static func releaseHold(holdId: String) async throws {
        _ = try await ApiClient.shared.post("taquilla/holds/release", body: ["holdId": holdId])
    }

    /// `Idempotency-Key` obligatoria: un cobro reintentado con la misma clave no
    /// vende dos veces el mismo asiento.
    static func checkout(_ body: CheckoutRequest, idempotencyKey: String) async throws -> CheckoutResponse {
        var headers = channelHeader
        headers["Idempotency-Key"] = idempotencyKey
        let data = try await ApiClient.shared.post("taquilla/checkout", body: body, headers: headers)
        return try ApiClient.decode(data)
    }

    static func receipt(orderId: String, terminalId: String?) async throws -> Receipt {
        let data = try await ApiClient.shared.get(
            "taquilla/receipt/\(orderId)",
            query: ["terminalId": terminalId]
        )
        return try ApiClient.decode(data)
    }

    static func willCallLookup(_ body: WillCallLookupRequest) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.post("taquilla/willcall/lookup", body: body)
        return JsonMaps.toList(data)
    }

    static func willCallFulfill(_ body: WillCallFulfillRequest) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/willcall/fulfill", body: body)
        return JsonMaps.toObject(data)
    }

    static func posScan(code: String) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/scan", body: ["code": code])
        return JsonMaps.toObject(data)
    }

    static func cashDrop(_ body: CashDropRequest) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/session/cash-drop", body: body)
        return JsonMaps.toObject(data)
    }

    static func endSession(_ body: SessionEndRequest) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/session/end", body: body)
        return JsonMaps.toObject(data)
    }

    static func verifyManagerPin(_ body: ManagerPinVerifyRequest) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/manager-pin/verify", body: body)
        return JsonMaps.toObject(data)
    }

    static func zReports(organizationId: String?, take: Int = 20, skip: Int = 0) async throws -> [JsonObject] {
        let data = try await ApiClient.shared.get(
            "taquilla/z-reports",
            query: ["organizationId": organizationId, "take": String(take), "skip": String(skip)]
        )
        return JsonMaps.toList(data)
    }

    static func syncOffline(terminalId: String, body: JsonObject) async throws -> JsonObject {
        let data = try await ApiClient.shared.post("taquilla/offline/sync/\(terminalId)", body: body)
        return JsonMaps.toObject(data)
    }
}
