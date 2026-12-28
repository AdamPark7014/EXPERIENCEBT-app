package mx.experiencebt.mobile.core.print

/** Un renglon de concepto del recibo. */
data class ReceiptLineDoc(
    val quantity: Int,
    val label: String,
    val unitAmount: Double?,
    val amount: Double?,
)

/** Un boleto impreso: su codigo va como QR y, de respaldo, como CODE128. */
data class ReceiptTicketDoc(
    val code: String,
    val seatInfo: String? = null,
)

/**
 * Todo lo que se imprime, ya resuelto. La capa de impresion no consulta a la
 * red ni al almacen: recibe esto y lo pinta. Asi el mismo documento sirve para
 * el recibo de una venta, para una reimpresion y para una entrega de will call.
 */
data class ReceiptDoc(
    val brandName: String,
    val eventTitle: String,
    val eventDate: String? = null,
    val venue: String? = null,
    val receiptNumber: String? = null,
    val localizador: String? = null,
    val terminalName: String? = null,
    val cashierName: String? = null,
    val issuedAt: String? = null,
    val lines: List<ReceiptLineDoc> = emptyList(),
    val subtotal: Double? = null,
    val fees: Double? = null,
    val total: Double? = null,
    val paymentLabel: String? = null,
    val tendered: Double? = null,
    val change: Double? = null,
    val buyerName: String? = null,
    val tickets: List<ReceiptTicketDoc> = emptyList(),
    /** Venta cobrada sin red: el boleto todavia no existe en el servidor. */
    val pending: Boolean = false,
    val pendingReference: String? = null,
    val footer: String? = null,
)

/**
 * Composicion del recibo en 58 y 80 mm.
 *
 * El orden es el que espera un taquillero: primero para que sirve el papel
 * (evento y fecha), luego el folio con el que se le reclama, luego el dinero, y
 * al final los codigos, que son lo que corta y entrega.
 */
object ReceiptLayout {

    fun render(doc: ReceiptDoc, paper: PaperWidth, columns: Int = paper.columns): ByteArray {
        val b = EscPosBuilder(paper, columns).init()

        b.align(EscPosAlign.CENTER)
        b.bold(true).size(doubleWidth = paper == PaperWidth.MM80, doubleHeight = true)
        b.wrapped(doc.brandName)
        b.size().bold(false)
        b.wrapped(doc.eventTitle)
        doc.eventDate?.takeIf { it.isNotBlank() }?.let { b.wrapped(it) }
        doc.venue?.takeIf { it.isNotBlank() }?.let { b.wrapped(it) }
        b.line()

        if (doc.pending) {
            b.bold(true)
            b.wrapped("*** PENDIENTE DE SINCRONIZAR ***")
            b.bold(false)
            b.wrapped("Esta venta se registrará al volver la red. Los boletos se emiten al sincronizar.")
            doc.pendingReference?.takeIf { it.isNotBlank() }?.let { b.wrapped("Referencia local: $it") }
            b.line()
        }

        b.align(EscPosAlign.LEFT)
        b.rule()
        doc.receiptNumber?.takeIf { it.isNotBlank() }?.let { b.row("Folio", it) }
        doc.localizador?.takeIf { it.isNotBlank() }?.let { b.row("Localizador", it) }
        doc.buyerName?.takeIf { it.isNotBlank() }?.let { b.row("Comprador", it.take(columns / 2)) }
        doc.terminalName?.takeIf { it.isNotBlank() }?.let { b.row("Terminal", it.take(columns / 2)) }
        doc.cashierName?.takeIf { it.isNotBlank() }?.let { b.row("Cajero", it.take(columns / 2)) }
        doc.issuedAt?.takeIf { it.isNotBlank() }?.let { b.row("Impreso", it) }
        b.rule()

        for (item in doc.lines) {
            b.wrapped("${item.quantity} x ${item.label}")
            if (item.unitAmount != null) {
                b.row("   c/u ${printMoney(item.unitAmount)}", printMoney(item.amount))
            } else if (item.amount != null) {
                b.row("   importe", printMoney(item.amount))
            }
        }
        if (doc.lines.isNotEmpty()) b.rule()

        doc.subtotal?.let { b.row("Subtotal", printMoney(it)) }
        doc.fees?.takeIf { it != 0.0 }?.let { b.row("Cargos", printMoney(it)) }
        if (doc.total != null) {
            b.bold(true).size(doubleHeight = true)
            b.row("TOTAL", printMoney(doc.total))
            b.size().bold(false)
        }
        doc.paymentLabel?.takeIf { it.isNotBlank() }?.let { b.row("Pago", it) }
        doc.tendered?.let { b.row("Recibido", printMoney(it)) }
        doc.change?.let { b.row("Cambio", printMoney(it)) }
        b.rule()

        if (doc.tickets.isNotEmpty()) {
            b.align(EscPosAlign.CENTER)
            for (ticket in doc.tickets) {
                ticket.seatInfo?.takeIf { it.isNotBlank() }?.let { b.wrapped(it) }
                b.qr(ticket.code, if (paper == PaperWidth.MM58) 5 else 6)
                b.line()
                if (!b.code128(ticket.code)) b.line(ticket.code)
                b.line()
            }
            b.align(EscPosAlign.LEFT)
            b.rule()
        }

        b.align(EscPosAlign.CENTER)
        b.wrapped(doc.footer ?: "Conserva este comprobante para cualquier aclaración.")
        b.feed(3)
        b.cut()
        return b.build()
    }

    /** Prueba de impresora: verifica papel, ancho, acentos y lectura de codigo. */
    fun renderTest(paper: PaperWidth, terminalName: String?, issuedAt: String?, columns: Int = paper.columns): ByteArray {
        val b = EscPosBuilder(paper, columns).init()
        b.align(EscPosAlign.CENTER)
        b.bold(true).size(doubleHeight = true)
        b.line("PRUEBA DE IMPRESIÓN")
        b.size().bold(false)
        b.line("ExperienceBT · Taquilla")
        b.line()
        b.align(EscPosAlign.LEFT)
        b.rule()
        b.row("Ancho", paper.label)
        b.row("Columnas", columns.toString())
        terminalName?.takeIf { it.isNotBlank() }?.let { b.row("Terminal", it.take(columns / 2)) }
        issuedAt?.takeIf { it.isNotBlank() }?.let { b.row("Fecha", it) }
        b.rule()
        b.line("Acentos: áéíóú ñÑ ¿? ¡!")
        b.row("Importe de ejemplo", printMoney(1234.5))
        b.rule()
        b.align(EscPosAlign.CENTER)
        b.line("Código de prueba")
        b.qr("EXPERIENCEBT-PRUEBA", if (paper == PaperWidth.MM58) 5 else 6)
        b.line()
        if (!b.code128("EBT-PRUEBA-128")) b.line("EBT-PRUEBA-128")
        b.line()
        b.line("Si lees este texto y el código,")
        b.line("la impresora quedó lista.")
        b.feed(3)
        b.cut()
        return b.build()
    }
}
