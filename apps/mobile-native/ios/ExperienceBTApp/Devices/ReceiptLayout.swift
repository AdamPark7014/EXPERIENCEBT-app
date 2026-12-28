import Foundation

/// Un renglón de concepto del recibo.
struct ReceiptLineDoc: Equatable, Sendable {
    let quantity: Int
    let label: String
    var unitAmount: Double?
    var amount: Double?
}

/// Un boleto impreso: su código va como QR y, de respaldo, como CODE128.
struct ReceiptTicketDoc: Equatable, Sendable {
    let code: String
    var seatInfo: String?
}

/// Todo lo que se imprime, ya resuelto. La capa de impresión no consulta a la
/// red ni al almacén: recibe esto y lo pinta. Así el mismo documento sirve para
/// el recibo de una venta, para una reimpresión y para una entrega de will call.
struct ReceiptDoc: Equatable, Sendable {
    let brandName: String
    let eventTitle: String
    var eventDate: String?
    var venue: String?
    var receiptNumber: String?
    var localizador: String?
    var terminalName: String?
    var cashierName: String?
    var issuedAt: String?
    var lines: [ReceiptLineDoc] = []
    var subtotal: Double?
    var fees: Double?
    var total: Double?
    var paymentLabel: String?
    var tendered: Double?
    var change: Double?
    var buyerName: String?
    var tickets: [ReceiptTicketDoc] = []
    /// Venta cobrada sin red: el boleto todavía no existe en el servidor.
    var pending: Bool = false
    var pendingReference: String?
    var footer: String?
}

/// Composición del recibo en 58 y 80 mm. Espejo de `ReceiptLayout.kt`.
///
/// El orden es el que espera un taquillero: primero para qué sirve el papel
/// (evento y fecha), luego el folio con el que se le reclama, luego el dinero, y
/// al final los códigos, que son lo que corta y entrega.
enum ReceiptLayout {

    static func render(_ doc: ReceiptDoc, paper: PaperWidth, columns: Int? = nil) -> Data {
        let b = EscPosBuilder(paper, columns: columns)
        b.start()

        b.align(.center)
        b.bold(true).size(doubleWidth: paper == .mm80, doubleHeight: true)
        b.wrapped(doc.brandName)
        b.size().bold(false)
        b.wrapped(doc.eventTitle)
        if let value = clean(doc.eventDate) { b.wrapped(value) }
        if let value = clean(doc.venue) { b.wrapped(value) }
        b.line()

        if doc.pending {
            b.bold(true)
            b.wrapped("*** PENDIENTE DE SINCRONIZAR ***")
            b.bold(false)
            b.wrapped("Esta venta se registrará al volver la red. Los boletos se emiten al sincronizar.")
            if let reference = clean(doc.pendingReference) {
                b.wrapped("Referencia local: \(reference)")
            }
            b.line()
        }

        b.align(.left)
        b.rule()
        if let value = clean(doc.receiptNumber) { b.row("Folio", value) }
        if let value = clean(doc.localizador) { b.row("Localizador", value) }
        if let value = clean(doc.buyerName) { b.row("Comprador", String(value.prefix(b.columns / 2))) }
        if let value = clean(doc.terminalName) { b.row("Terminal", String(value.prefix(b.columns / 2))) }
        if let value = clean(doc.cashierName) { b.row("Cajero", String(value.prefix(b.columns / 2))) }
        if let value = clean(doc.issuedAt) { b.row("Impreso", value) }
        b.rule()

        for item in doc.lines {
            b.wrapped("\(item.quantity) x \(item.label)")
            if let unit = item.unitAmount {
                b.row("   c/u \(printMoney(unit))", printMoney(item.amount))
            } else if item.amount != nil {
                b.row("   importe", printMoney(item.amount))
            }
        }
        if !doc.lines.isEmpty { b.rule() }

        if let subtotal = doc.subtotal { b.row("Subtotal", printMoney(subtotal)) }
        if let fees = doc.fees, fees != 0 { b.row("Cargos", printMoney(fees)) }
        if let total = doc.total {
            b.bold(true).size(doubleHeight: true)
            b.row("TOTAL", printMoney(total))
            b.size().bold(false)
        }
        if let payment = clean(doc.paymentLabel) { b.row("Pago", payment) }
        if let tendered = doc.tendered { b.row("Recibido", printMoney(tendered)) }
        if let change = doc.change { b.row("Cambio", printMoney(change)) }
        b.rule()

        if !doc.tickets.isEmpty {
            b.align(.center)
            for ticket in doc.tickets {
                if let seat = clean(ticket.seatInfo) { b.wrapped(seat) }
                b.qr(ticket.code, moduleSize: paper == .mm58 ? 5 : 6)
                b.line()
                if !b.code128(ticket.code) { b.line(ticket.code) }
                b.line()
            }
            b.align(.left)
            b.rule()
        }

        b.align(.center)
        b.wrapped(doc.footer ?? "Conserva este comprobante para cualquier aclaración.")
        b.feed(3)
        b.cut()
        return b.build()
    }

    /// Prueba de impresora: verifica papel, ancho, acentos y lectura de código.
    static func renderTest(
        paper: PaperWidth,
        terminalName: String?,
        issuedAt: String?,
        columns: Int? = nil
    ) -> Data {
        let b = EscPosBuilder(paper, columns: columns)
        b.start()
        b.align(.center)
        b.bold(true).size(doubleHeight: true)
        b.line("PRUEBA DE IMPRESIÓN")
        b.size().bold(false)
        b.line("ExperienceBT · Taquilla")
        b.line()
        b.align(.left)
        b.rule()
        b.row("Ancho", paper.label)
        b.row("Columnas", String(b.columns))
        if let value = clean(terminalName) { b.row("Terminal", String(value.prefix(b.columns / 2))) }
        if let value = clean(issuedAt) { b.row("Fecha", value) }
        b.rule()
        b.line("Acentos: áéíóú ñÑ ¿? ¡!")
        b.row("Importe de ejemplo", printMoney(1234.5))
        b.rule()
        b.align(.center)
        b.line("Código de prueba")
        b.qr("EXPERIENCEBT-PRUEBA", moduleSize: paper == .mm58 ? 5 : 6)
        b.line()
        if !b.code128("EBT-PRUEBA-128") { b.line("EBT-PRUEBA-128") }
        b.line()
        b.line("Si lees este texto y el código,")
        b.line("la impresora quedó lista.")
        b.feed(3)
        b.cut()
        return b.build()
    }

    private static func clean(_ value: String?) -> String? {
        let text = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return text.isEmpty ? nil : text
    }
}
