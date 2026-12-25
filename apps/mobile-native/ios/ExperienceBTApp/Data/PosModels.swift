import Foundation

/// Contratos del modulo `taquilla`.
///
/// La API no envuelve respuestas ni tipa sus DTO, asi que aqui van solo los
/// campos que la pantalla usa; todo opcional con valor por omision para que un
/// campo nuevo del servidor no rompa el parseo.

struct TerminalInitRequest: Encodable, Sendable {
    let organizationId: String?
    let name: String
    let locationName: String
}

struct PosTerminal: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String?
    let locationName: String?
    let status: String?

    enum CodingKeys: String, CodingKey { case id, name, locationName, status }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        name = container.trimmed(.name)
        locationName = container.trimmed(.locationName)
        status = container.trimmed(.status)
    }
}

struct SessionStartRequest: Encodable, Sendable {
    let terminalId: String
    let cashierId: String
    let openingCash: Double
}

struct PosSession: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let terminalId: String?
    let cashierId: String?
    let openingCash: Double?
    let startedAt: String?

    enum CodingKeys: String, CodingKey {
        case id, terminalId, cashierId, openingCash, startedAt
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        terminalId = container.trimmed(.terminalId)
        cashierId = container.trimmed(.cashierId)
        openingCash = container.value(Double.self, .openingCash)
        startedAt = container.trimmed(.startedAt)
    }
}

struct HoldRequest: Encodable, Sendable {
    let eventId: String
    let quantity: Int
    var offerId: String?
    var sectionId: String?
    var seatIds: [String]?
}

struct HoldResponse: Codable, Equatable, Sendable {
    let holdId: String?
    let id: String?
    let expiresAt: String?
    let seats: [JsonObject]?

    enum CodingKeys: String, CodingKey { case holdId, id, expiresAt, seats }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        holdId = container.trimmed(.holdId)
        id = container.trimmed(.id)
        expiresAt = container.trimmed(.expiresAt)
        seats = container.value([JsonObject].self, .seats)
    }

    var effectiveId: String? { holdId ?? id }
}

struct CheckoutRequest: Encodable, Sendable {
    let terminalId: String
    let sessionId: String
    let checkoutData: CheckoutData
}

struct CheckoutData: Encodable, Sendable {
    let eventId: String
    let offerId: String
    let quantity: Int
    var holdIds: [String]?
    let paymentMethod: String
    /// Total que vio el cajero: si el precio cambió, el servidor no vende y lo dice.
    var expectedTotal: Double?
    let clientSaleId: String
    var buyerName: String?
    var buyerEmail: String?
    var buyerPhone: String?
    var cardLast4: String?
    var cardAuthCode: String?
    var isComp: Bool?
    var compReason: String?
    var managerPin: String?
}

struct CheckoutResponse: Codable, Equatable, Sendable {
    let orderId: String?
    let publicId: String?
    let receiptNumber: String?
    let total: Double?
    let change: Double?
    let ticketCodes: [String]?

    enum CodingKeys: String, CodingKey {
        case orderId, publicId, receiptNumber, total, change, ticketCodes
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        orderId = container.trimmed(.orderId)
        publicId = container.trimmed(.publicId)
        receiptNumber = container.trimmed(.receiptNumber)
        total = container.value(Double.self, .total)
        change = container.value(Double.self, .change)
        ticketCodes = container.value([String].self, .ticketCodes)
    }
}

struct Receipt: Codable, Equatable, Sendable {
    let receiptNumber: String?
    let localizador: String?
    let eventTitle: String?
    let eventDate: String?
    let venueName: String?
    let buyerName: String?
    let paymentMethod: String?
    let subtotal: Double?
    let fees: Double?
    let total: Double?
    let issuedAt: String?
    let ticketCodes: [ReceiptTicket]?

    enum CodingKeys: String, CodingKey {
        case receiptNumber, localizador, eventTitle, eventDate, venueName
        case buyerName, paymentMethod, subtotal, fees, total, issuedAt, ticketCodes
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        receiptNumber = container.trimmed(.receiptNumber)
        localizador = container.trimmed(.localizador)
        eventTitle = container.trimmed(.eventTitle)
        eventDate = container.trimmed(.eventDate)
        venueName = container.trimmed(.venueName)
        buyerName = container.trimmed(.buyerName)
        paymentMethod = container.trimmed(.paymentMethod)
        subtotal = container.value(Double.self, .subtotal)
        fees = container.value(Double.self, .fees)
        total = container.value(Double.self, .total)
        issuedAt = container.trimmed(.issuedAt)
        ticketCodes = container.value([ReceiptTicket].self, .ticketCodes)
    }
}

struct ReceiptTicket: Codable, Equatable, Identifiable, Hashable, Sendable {
    let barcode: String?
    let seatInfo: String?
    let price: Double?

    var id: String { barcode ?? seatInfo ?? "boleto-sin-codigo" }

    enum CodingKeys: String, CodingKey { case barcode, seatInfo, price }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        barcode = container.trimmed(.barcode)
        seatInfo = container.trimmed(.seatInfo)
        price = container.value(Double.self, .price)
    }
}

struct WillCallLookupRequest: Encodable, Sendable {
    let query: String
    var eventId: String?
}

struct WillCallFulfillRequest: Encodable, Sendable {
    let orderId: String
    var terminalId: String?
}

struct SessionEndRequest: Encodable, Sendable {
    let sessionId: String
    let cashierId: String
    let closingCashCounted: Double
    let managerPin: String
}

struct CashDropRequest: Encodable, Sendable {
    let sessionId: String
    let amount: Double
    var note: String?
}

struct ManagerPinVerifyRequest: Encodable, Sendable {
    let pin: String
    var organizationId: String?
}
