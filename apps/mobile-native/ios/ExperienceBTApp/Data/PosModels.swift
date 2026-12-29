import Foundation

/// Contratos del modulo `taquilla`.
///
/// La API no envuelve respuestas ni tipa sus DTO, asi que aqui van solo los
/// campos que la pantalla usa; todo opcional con valor por omision para que un
/// campo nuevo del servidor no rompa el parseo.

struct TerminalInitRequest: Encodable, Sendable {
    let organizationId: String?
    let terminalName: String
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

struct PosSession: Codable, Equatable, Sendable {
    let sessionId: String
    let openingCash: Double?
    let startedAt: String?

    enum CodingKeys: String, CodingKey { case sessionId, openingCash, startedAt }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        sessionId = try container.decode(String.self, forKey: .sessionId)
        openingCash = container.value(Double.self, .openingCash)
        startedAt = container.trimmed(.startedAt)
    }
}

struct CheckoutRequest: Encodable, Sendable {
    let terminalId: String
    let sessionId: String
    let checkoutData: CheckoutData
}

struct CheckoutItem: Encodable, Sendable {
    let offerId: String
    let quantity: Int
}

struct CheckoutData: Encodable, Sendable {
    let eventId: String
    let offerId: String
    let quantity: Int
    /// Solo con dos tipos o más; con uno bastan `offerId` y `quantity`.
    var items: [CheckoutItem]?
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
    let total: Double?

    enum CodingKeys: String, CodingKey { case orderId, publicId, total }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        orderId = container.trimmed(.orderId)
        publicId = container.trimmed(.publicId)
        total = container.value(Double.self, .total)
    }
}

struct Receipt: Codable, Equatable, Sendable {
    let receiptNumber: String?
    let localizador: String?
    let eventName: String?
    let eventStartsAt: String?
    let eventTimezone: String?
    let venueLabel: String?
    let buyerName: String?
    let paymentMethod: String?
    let subtotal: Double?
    let fees: Double?
    let total: Double?
    let ticketCodes: [ReceiptTicket]?

    enum CodingKeys: String, CodingKey {
        case receiptNumber, localizador, eventName, eventStartsAt, eventTimezone, venueLabel
        case buyerName, paymentMethod, subtotal, fees, total, ticketCodes
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        receiptNumber = container.trimmed(.receiptNumber)
        localizador = container.trimmed(.localizador)
        eventName = container.trimmed(.eventName)
        eventStartsAt = container.trimmed(.eventStartsAt)
        eventTimezone = container.trimmed(.eventTimezone)
        venueLabel = container.trimmed(.venueLabel)
        buyerName = container.trimmed(.buyerName)
        paymentMethod = container.trimmed(.paymentMethod)
        subtotal = container.value(Double.self, .subtotal)
        fees = container.value(Double.self, .fees)
        total = container.value(Double.self, .total)
        ticketCodes = container.value([ReceiptTicket].self, .ticketCodes)
    }
}

struct ReceiptTicket: Codable, Equatable, Identifiable, Hashable, Sendable {
    let barcode: String?
    let seatInfo: String?

    var id: String { barcode ?? seatInfo ?? "boleto-sin-codigo" }

    enum CodingKeys: String, CodingKey { case barcode, seatInfo }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        barcode = container.trimmed(.barcode)
        seatInfo = container.trimmed(.seatInfo)
    }
}

struct WillCallLookupRequest: Encodable, Sendable {
    let q: String
    var organizationId: String?
}

struct WillCallFulfillRequest: Encodable, Sendable {
    let orderId: String
    let cashierId: String
    var terminalId: String?
}

struct VoidRequest: Encodable, Sendable {
    let orderId: String
    let sessionId: String
    let cashierId: String
    let reason: String
    let managerPin: String
}

struct SessionEndRequest: Encodable, Sendable {
    let sessionId: String
    let cashierId: String
    let closingCashCounted: Double
    let managerPin: String
}

struct CashDropRequest: Encodable, Sendable {
    let sessionId: String
    let cashierId: String
    let amount: Double
    var note: String?
}

struct ManagerPinVerifyRequest: Encodable, Sendable {
    let pin: String
    var organizationId: String?
}
