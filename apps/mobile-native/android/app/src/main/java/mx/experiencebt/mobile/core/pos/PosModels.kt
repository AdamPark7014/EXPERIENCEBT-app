package mx.experiencebt.mobile.core.pos

/**
 * Modelo de trabajo de la taquilla.
 *
 * Los DTO de `core/model/Pos.kt` son el cable; esto es lo que la pantalla
 * necesita: ya normalizado, sin nulos donde el cajero no puede decidir, y con
 * los datos que la API devuelve como mapas sueltos ya interpretados.
 */

/** Tipo de boleto a la venta, tal como lo publica el hub del evento. */
data class PosOffer(
    val id: String,
    val name: String,
    val zone: String?,
    val description: String?,
    val price: Double,
    val fees: Double,
    val currency: String,
    val remaining: Int?,
    val minPerOrder: Int,
    val maxPerOrder: Int,
    val available: Boolean,
    /** Total por boleto pagando en efectivo; null = el mismo que con tarjeta. */
    val cashPrice: Double? = null,
) {
    val unitTotal: Double get() = price + fees

    /** El mismo boleto con el precio que se cobra con esa forma de pago. */
    fun forMethod(method: String): PosOffer =
        if (method == PosPayment.CASH && cashPrice != null) copy(price = cashPrice, fees = 0.0) else this
    val label: String get() = if (!zone.isNullOrBlank() && !zone.equals(name, true)) "$name · $zone" else name
}

/** Cuantos de un tipo de boleto van en la compra. */
data class PosLinea(val offer: PosOffer, val quantity: Int) {
    val total: Double get() = offer.unitTotal * quantity
}

/** Lo mas que esta caja puede vender de ese tipo en una compra. */
val PosOffer.tope: Int get() = minOf(maxPerOrder, remaining ?: maxPerOrder).coerceIn(0, 50)

/** Terminal dada de alta en este dispositivo. */
data class PosTerminalInfo(
    val id: String,
    val name: String,
    val location: String,
)

/** Turno abierto. */
data class PosShiftInfo(
    val id: String,
    val openingCash: Double,
    val startedAt: String?,
    val cashierId: String,
)

data class PosCashDrop(
    val amount: Double,
    val note: String?,
    val at: String?,
)

data class PosRecentSale(
    val orderId: String,
    val publicId: String?,
    val eventTitle: String?,
    val total: Double,
    val paymentMethod: String?,
    val quantity: Int,
    val createdAt: String?,
)

/** Resumen en vivo del turno (`GET taquilla/session/summary`). */
data class PosShiftSummary(
    val transactions: Int,
    val revenue: Double,
    val cashSales: Double,
    val cardSales: Double,
    val compCount: Int,
    val openingCash: Double,
    val dropsTotal: Double,
    val expectedCash: Double,
    val startedAt: String?,
    val drops: List<PosCashDrop>,
    val recent: List<PosRecentSale>,
)

data class PosWillCallTicket(
    val code: String,
    val status: String?,
    val seatInfo: String?,
)

/** Orden encontrada en will call. */
data class PosWillCallOrder(
    val orderId: String,
    val publicId: String?,
    val buyerName: String?,
    val buyerEmail: String?,
    val total: Double?,
    val eventTitle: String?,
    val eventStartsAt: String?,
    val channel: String?,
    val pickedUpAt: String?,
    val tickets: List<PosWillCallTicket>,
) {
    val delivered: Boolean get() = !pickedUpAt.isNullOrBlank()
    val porEntregar: Boolean get() = faltaEntregar(channel, pickedUpAt)
}

/**
 * Comprada en linea y sin recoger: la puerta rechaza su papel hasta que se registra la entrega
 * (`staticCodeAllowed` en la API), asi que reimprimirla sola no sirve.
 */
fun faltaEntregar(channel: String?, pickedUpAt: String?): Boolean =
    pickedUpAt.isNullOrBlank() && !channel.isNullOrBlank() && channel.uppercase() !in setOf("TAQUILLA", "ADMIN")

/** [yaEntregada]: otra caja la entrego antes; [pickedUpAt] dice cuando. */
data class PosEntrega(val pickedUpAt: String?, val yaEntregada: Boolean)

/** Resultado de leer un codigo con la camara (`POST taquilla/scan`). */
data class PosScanResult(
    val valid: Boolean,
    val status: String?,
    val orderId: String?,
    val publicId: String?,
    val eventTitle: String?,
    val seatInfo: String?,
    val total: Double?,
    val paymentMethod: String?,
    val channel: String? = null,
    val pickedUpAt: String? = null,
    /** Boletos de la compra completa; 0 si no vienen. */
    val boletos: Int = 0,
) {
    val porEntregar: Boolean get() = valid && faltaEntregar(channel, pickedUpAt)
}

/** Corte Z archivado. */
data class PosZReport(
    val sessionId: String,
    val terminalName: String?,
    val cashierId: String?,
    val endedAt: String?,
    val revenue: Double?,
    val transactions: Int?,
    val closingCash: Double?,
    val variance: Double?,
)

data class PosTicket(
    val code: String,
    val seatInfo: String?,
)

/**
 * Una venta cerrada en esta terminal. `pending` significa que se cobro sin red:
 * la orden todavia no existe en el servidor y por eso no hay codigos de boleto.
 */
data class PosSale(
    val orderId: String?,
    val localizador: String?,
    val receiptNumber: String?,
    val lineas: List<PosLinea>,
    val subtotal: Double?,
    val fees: Double?,
    val total: Double,
    val paymentMethod: String,
    val tendered: Double?,
    val change: Double?,
    val buyerName: String?,
    val tickets: List<PosTicket>,
    val pending: Boolean,
    val pendingReference: String?,
    val issuedAtMs: Long,
)

/** Datos fijos de la cabecera del recibo: no cambian dentro del turno. */
data class PosPrintContext(
    val brandName: String,
    val eventTitle: String,
    val eventDate: String?,
    val venue: String?,
    val terminalName: String?,
    val cashierName: String?,
)

/** Metodos de cobro que acepta la API de taquilla. */
object PosPayment {
    const val CASH = "CASH"
    const val CARD = "CARD"
    const val CHECK = "CHECK"
    const val COMP = "COMP"

    val all: List<String> = listOf(CASH, CARD, CHECK, COMP)

    fun label(method: String?): String = when (method?.uppercase()) {
        CASH -> "Efectivo"
        CARD -> "Tarjeta"
        CHECK -> "Cheque"
        COMP -> "Cortesía"
        null, "" -> "—"
        else -> method
    }
}

/**
 * La respuesta del servidor no encaja con el DTO que la app declara. No es un
 * fallo de red ni de permisos: es contrato. Se distingue para que la pantalla
 * no invite a "reintentar" eternamente y el mensaje diga a quien avisar.
 */
class PosContractException(message: String) : Exception(message)
