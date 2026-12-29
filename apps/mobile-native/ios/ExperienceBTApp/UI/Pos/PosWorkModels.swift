import Foundation

/*
 * Modelo de trabajo de la taquilla. Espejo de `core/pos/PosModels.kt`.
 *
 * Los DTO de `Data/PosModels.swift` son el cable; esto es lo que la pantalla
 * necesita: ya normalizado, sin nulos donde el cajero no puede decidir, y con
 * los datos que la API devuelve como objetos sueltos ya interpretados.
 */

/// Tipo de boleto a la venta, tal como lo da `taquilla/events`.
struct PosOffer: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let zone: String?
    let description: String?
    var price: Double
    var fees: Double
    let currency: String
    let remaining: Int?
    let minPerOrder: Int
    let maxPerOrder: Int
    let available: Bool
    /// Total por boleto pagando en efectivo; nil = el mismo que con tarjeta.
    var cashPrice: Double?

    var unitTotal: Double { price + fees }

    /// El mismo boleto con el precio que se cobra con esa forma de pago.
    func forMethod(_ method: String) -> PosOffer {
        guard method == PosPayment.cash, let cashPrice else { return self }
        var copy = self
        copy.price = cashPrice
        copy.fees = 0
        return copy
    }

    var label: String {
        guard let zone, !zone.isEmpty, zone.caseInsensitiveCompare(name) != .orderedSame else { return name }
        return "\(name) · \(zone)"
    }
}

extension PosOffer {
    /// Lo más que esta caja puede vender de ese tipo en una compra.
    var tope: Int { min(max(min(maxPerOrder, remaining ?? maxPerOrder), 0), 50) }
}

/// Cuántos de un tipo de boleto van en la compra.
struct PosLinea: Identifiable, Equatable, Sendable {
    let offer: PosOffer
    let quantity: Int

    var id: String { offer.id }
    var total: Double { offer.unitTotal * Double(quantity) }
}

/// Terminal dada de alta en este dispositivo.
struct PosTerminalInfo: Equatable, Sendable {
    let id: String
    let name: String
    let location: String
}

/// Turno abierto.
struct PosShiftInfo: Equatable, Sendable {
    let id: String
    let openingCash: Double
    let startedAt: String?
    let cashierId: String
}

struct PosCashDrop: Identifiable, Equatable, Sendable {
    let amount: Double
    let note: String?
    let at: String?

    var id: String { "\(at ?? "")-\(amount)" }
}

struct PosRecentSale: Identifiable, Equatable, Sendable {
    let orderId: String
    let publicId: String?
    let eventTitle: String?
    let total: Double
    let paymentMethod: String?
    let quantity: Int
    let createdAt: String?

    var id: String { orderId }
}

/// Resumen en vivo del turno (`GET taquilla/session/summary`).
struct PosShiftSummary: Equatable, Sendable {
    let transactions: Int
    let revenue: Double
    let cashSales: Double
    let cardSales: Double
    let compCount: Int
    let openingCash: Double
    let dropsTotal: Double
    let expectedCash: Double
    let startedAt: String?
    let drops: [PosCashDrop]
    let recent: [PosRecentSale]
}

struct PosWillCallTicket: Identifiable, Equatable, Sendable {
    let code: String
    let status: String?
    let seatInfo: String?

    var id: String { code }
}

/// Orden encontrada en will call.
struct PosWillCallOrder: Identifiable, Equatable, Sendable {
    let orderId: String
    let publicId: String?
    let buyerName: String?
    let buyerEmail: String?
    let total: Double?
    let eventTitle: String?
    let eventStartsAt: String?
    let channel: String?
    var pickedUpAt: String?
    let tickets: [PosWillCallTicket]
    var orderStatus: String?
    var paymentMethod: String?
    var cardLast4: String?
    var cardAuthCode: String?

    var id: String { orderId }

    var delivered: Bool {
        !(pickedUpAt?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true)
    }

    var vigente: Bool { ordenVigente(orderStatus) }
    var porEntregar: Bool { vigente && faltaEntregar(channel: channel, pickedUpAt: pickedUpAt) }

    /// Lo que se puede anular desde esta caja; lo comprado en línea se reembolsa en el panel.
    var anulable: PosAnulable? {
        guard orderStatus?.uppercased() == "COMPLETED", channel?.uppercased() == "TAQUILLA" else { return nil }
        return PosAnulable(
            orderId: orderId, publicId: publicId, buyerName: buyerName, total: total ?? 0, boletos: tickets.count,
            paymentMethod: paymentMethod, cardLast4: cardLast4, cardAuthCode: cardAuthCode
        )
    }
}

/// Pagada y sin devolver: solo esa se entrega o se reimprime. Sin dato (servidor viejo) se deja pasar.
func ordenVigente(_ estado: String?) -> Bool {
    guard let estado else { return true }
    return ["COMPLETED", "PARTIALLY_REFUNDED"].contains(estado.uppercased())
}

/// Una venta de esta caja lista para anularse.
struct PosAnulable: Identifiable, Equatable, Sendable {
    let orderId: String
    let publicId: String?
    let buyerName: String?
    let total: Double
    let boletos: Int
    let paymentMethod: String?
    let cardLast4: String?
    let cardAuthCode: String?

    var id: String { orderId }

    /// Qué hacer con el dinero: el sistema registra la devolución, pero la entrega el cajero.
    func devolucion(_ importe: String) -> String {
        switch paymentMethod?.uppercased() {
        case PosPayment.comp: return "Fue una cortesía: no hay dinero que devolver."
        case PosPayment.cash: return "Entrega \(importe) en efectivo."
        default:
            let tarjeta = cardLast4.map { "a la tarjeta que termina en \($0)" } ?? "a la misma tarjeta"
            let autorizacion = cardAuthCode.map { " (autorización \($0))" } ?? ""
            return "Devuelve \(importe) en la terminal del banco \(tarjeta)\(autorizacion)."
        }
    }
}

/// El motivo del rechazo como se le dice a un cajero; la API manda algunos en inglés.
func motivoDeNoAnular(_ mensaje: String?) -> String {
    guard let mensaje else { return "No se pudo anular la venta." }
    if mensaje.contains("current shift") { return "Solo puedes anular ventas de tu turno actual." }
    if mensaje.contains("Cannot void order") { return "Esta orden ya no se puede anular." }
    if mensaje.contains("another cashier") { return "Esta venta es de otro cajero. La anula quien la hizo." }
    if mensaje.contains("PIN is not configured") {
        return "Falta crear el PIN de gerente. Pide al gerente que lo cree en Ajustes de la taquilla web."
    }
    return mensaje
}

/// Comprada en línea y sin recoger: la puerta rechaza su papel hasta que se registra la entrega
/// (`staticCodeAllowed` en la API), así que reimprimirla sola no sirve.
func faltaEntregar(channel: String?, pickedUpAt: String?) -> Bool {
    guard (pickedUpAt ?? "").isEmpty, let channel, !channel.isEmpty else { return false }
    return !["TAQUILLA", "ADMIN"].contains(channel.uppercased())
}

/// `yaEntregada`: otra caja la entregó antes; `pickedUpAt` dice cuándo.
struct PosEntrega: Sendable {
    let pickedUpAt: String?
    let yaEntregada: Bool
}

/// Resultado de leer un código con la cámara (`POST taquilla/scan`).
struct PosScanResult: Equatable, Sendable {
    var valid: Bool
    var status: String?
    let orderId: String?
    let publicId: String?
    let eventTitle: String?
    let seatInfo: String?
    let total: Double?
    let paymentMethod: String?
    var channel: String?
    var pickedUpAt: String?
    /// Boletos de la compra completa; 0 si no vienen.
    var boletos = 0
    var buyerName: String?
    var orderStatus: String?
    var cardLast4: String?
    var cardAuthCode: String?

    var porEntregar: Bool { valid && ordenVigente(orderStatus) && faltaEntregar(channel: channel, pickedUpAt: pickedUpAt) }

    var anulable: PosAnulable? {
        guard let orderId, valid, orderStatus?.uppercased() == "COMPLETED", channel?.uppercased() == "TAQUILLA" else { return nil }
        return PosAnulable(
            orderId: orderId, publicId: publicId, buyerName: buyerName, total: total ?? 0, boletos: boletos,
            paymentMethod: paymentMethod, cardLast4: cardLast4, cardAuthCode: cardAuthCode
        )
    }
}

/// Corte Z archivado.
struct PosZReport: Identifiable, Equatable, Sendable {
    let sessionId: String
    let terminalName: String?
    let cashierId: String?
    let endedAt: String?
    let revenue: Double?
    let transactions: Int?
    let closingCash: Double?
    let variance: Double?

    var id: String { sessionId }
}

struct PosTicket: Identifiable, Equatable, Sendable {
    let code: String
    let seatInfo: String?

    var id: String { code }
}

/// Una venta cerrada en esta terminal. `pending` significa que se cobró sin red:
/// la orden todavía no existe en el servidor y por eso no hay códigos de boleto.
struct PosSale: Equatable, Sendable {
    let orderId: String?
    let localizador: String?
    let receiptNumber: String?
    let lineas: [PosLinea]
    let subtotal: Double?
    let fees: Double?
    let total: Double
    let paymentMethod: String
    let tendered: Double?
    let change: Double?
    let buyerName: String?
    let tickets: [PosTicket]
    let pending: Bool
    let pendingReference: String?
    let issuedAt: Date
}

/// Datos fijos de la cabecera del recibo: no cambian dentro del turno.
struct PosPrintContext: Equatable, Sendable {
    let brandName: String
    let eventTitle: String
    let eventDate: String?
    let venue: String?
    let terminalName: String?
    let cashierName: String?
}

/// Métodos de cobro que acepta la API de taquilla.
enum PosPayment {
    static let cash = "CASH"
    static let card = "CARD"
    static let check = "CHECK"
    static let comp = "COMP"

    static let all: [String] = [cash, card, check, comp]

    static func label(_ method: String?) -> String {
        switch (method ?? "").uppercased() {
        case cash: return "Efectivo"
        case card: return "Tarjeta"
        case check: return "Cheque"
        case comp: return "Cortesía"
        case "": return "—"
        default: return method ?? "—"
        }
    }
}
