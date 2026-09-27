import Foundation

/// Control de acceso en puerta. Requiere `ticket:scan`. Espejo de `AccessApi.kt`.
enum AccessApi {

    /// `Idempotency-Key` es obligatorio desde la app: la cola offline reintenta
    /// con la misma clave y el servidor deduplica en vez de admitir dos veces.
    static func scan(_ body: ScanRequest, idempotencyKey: String) async throws -> ScanResponse {
        let data = try await ApiClient.shared.post(
            "access/scan",
            body: body,
            headers: ["Idempotency-Key": idempotencyKey]
        )
        return try ApiClient.decode(data)
    }

    static func reportLatency(scanId: String, clientLatencyMs: Int) async throws {
        _ = try await ApiClient.shared.patch(
            "access/scans/\(scanId)/latency",
            body: LatencyReport(clientLatencyMs: clientLatencyMs)
        )
    }

    static func zones(eventId: String) async throws -> [AccessZone] {
        let data = try await ApiClient.shared.get("access/events/\(eventId)/zones")
        return try ApiClient.decodeList(data)
    }

    /// Aforo en vivo. Exige `analytics:read`, que un SCANNER puro no tiene: la
    /// pantalla lo pide y, si responde 403, esconde el panel sin fallar.
    static func live(organizationId: String? = nil, eventId: String? = nil) async throws -> AccessLive {
        let data = try await ApiClient.shared.get(
            "metrics/access/live",
            query: ["organizationId": organizationId, "eventId": eventId]
        )
        return try ApiClient.decode(data)
    }
}
