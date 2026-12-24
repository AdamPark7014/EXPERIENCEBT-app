import Foundation

/// `POST access/scan`. `qrPayload` es el JSON crudo que trae el QR.
struct ScanRequest: Encodable, Sendable {
    var qrPayload: String?
    var ticketCode: String?
    var zoneId: String?
    var scannedBy: String?
    var direction: String = "ENTRY"
    var channel: String?
    var clientLatencyMs: Int?
    /// Solo en envíos de la cola: hora ISO en que se leyó el boleto. Una API
    /// anterior al 24-12-2026 lo rechaza.
    var offlineScannedAt: String?

    init(
        qrPayload: String? = nil,
        ticketCode: String? = nil,
        zoneId: String? = nil,
        scannedBy: String? = nil,
        direction: String = "ENTRY",
        channel: String? = nil,
        clientLatencyMs: Int? = nil,
        offlineScannedAt: String? = nil
    ) {
        self.qrPayload = qrPayload
        self.ticketCode = ticketCode
        self.zoneId = zoneId
        self.scannedBy = scannedBy
        self.direction = direction
        self.channel = channel
        self.clientLatencyMs = clientLatencyMs
        self.offlineScannedAt = offlineScannedAt
    }
}

struct ScanResponse: Codable, Equatable, Sendable {
    let success: Bool
    let direction: String?
    let scanId: String?
    let ticket: ScannedTicket?
    let replayed: Bool?
    let serverMs: Int?

    enum CodingKeys: String, CodingKey {
        case success, direction, scanId, ticket, replayed, serverMs
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        success = container.value(.success, or: false)
        direction = container.trimmed(.direction)
        scanId = container.trimmed(.scanId)
        ticket = container.value(ScannedTicket.self, .ticket)
        replayed = container.value(Bool.self, .replayed)
        serverMs = container.value(Int.self, .serverMs)
    }
}

struct ScannedTicket: Codable, Equatable, Hashable, Sendable {
    let code: String?
    let section: String?
    let row: String?
    let seatNumber: String?
    let eventTitle: String?

    enum CodingKeys: String, CodingKey {
        case code, section, row, seatNumber, eventTitle
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        code = container.trimmed(.code)
        section = container.trimmed(.section)
        row = container.trimmed(.row)
        seatNumber = container.trimmed(.seatNumber)
        eventTitle = container.trimmed(.eventTitle)
    }

    /// "Sección A · Fila 3 · Asiento 12", con lo que haya.
    var seatDescription: String? {
        [
            section.map { "Sección \($0)" },
            row.map { "Fila \($0)" },
            seatNumber.map { "Asiento \($0)" }
        ].joinedNonEmpty()
    }
}

struct AccessZone: Codable, Equatable, Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let capacity: Int?
    let occupancy: Int?
    let venueId: String?

    enum CodingKeys: String, CodingKey {
        case id, name, capacity, occupancy, venueId
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        name = container.value(.name, or: "Zona")
        capacity = container.value(Int.self, .capacity)
        occupancy = container.value(Int.self, .occupancy)
        venueId = container.trimmed(.venueId)
    }
}

struct LatencyReport: Encodable, Sendable {
    let clientLatencyMs: Int
}

/// Resultado local de un escaneo, ya interpretado para la pantalla.
///
/// El servidor no manda codigos tipados (solo mensajes en espanol), asi que la
/// clasificacion se hace en la app a partir del texto y del status HTTP, igual
/// que en `AccessRepository` de Android.
enum ScanVerdict: String, Codable, Sendable {
    case admitted, exited, alreadyInside, notInside, zoneFull, zoneRequired
    case invalid, notFound, offlineQueued, error
}

struct ScanOutcome: Identifiable, Equatable, Sendable {
    let id: String
    let verdict: ScanVerdict
    let message: String
    let ticket: ScannedTicket?
    let scanId: String?
    let serverMs: Int?
    let at: Date

    init(
        verdict: ScanVerdict,
        message: String,
        ticket: ScannedTicket? = nil,
        scanId: String? = nil,
        serverMs: Int? = nil,
        at: Date = Date()
    ) {
        self.id = UUID().uuidString
        self.verdict = verdict
        self.message = message
        self.ticket = ticket
        self.scanId = scanId
        self.serverMs = serverMs
        self.at = at
    }

    var isPositive: Bool { verdict == .admitted || verdict == .exited }
}
