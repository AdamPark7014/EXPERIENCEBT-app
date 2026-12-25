package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/**
 * Contratos del modulo `taquilla`. La API no envuelve respuestas ni tipa sus
 * DTOs en Swagger, asi que aqui van solo los campos que la pantalla usa; todo
 * nullable con default para que un campo nuevo del servidor no rompa el parseo.
 */
@JsonClass(generateAdapter = false)
data class TerminalInitRequest(
    val organizationId: String? = null,
    val name: String,
    val locationName: String,
)

@JsonClass(generateAdapter = false)
data class PosTerminal(
    val id: String,
    val name: String? = null,
    val locationName: String? = null,
    val status: String? = null,
)

@JsonClass(generateAdapter = false)
data class SessionStartRequest(
    val terminalId: String,
    val cashierId: String,
    val openingCash: Double,
)

@JsonClass(generateAdapter = false)
data class PosSession(
    val id: String,
    val terminalId: String? = null,
    val cashierId: String? = null,
    val openingCash: Double? = null,
    val startedAt: String? = null,
)

@JsonClass(generateAdapter = false)
data class HoldRequest(
    val eventId: String,
    val quantity: Int,
    val offerId: String? = null,
    val sectionId: String? = null,
    val seatIds: List<String>? = null,
)

@JsonClass(generateAdapter = false)
data class HoldResponse(
    val holdId: String? = null,
    val id: String? = null,
    val expiresAt: String? = null,
    val seats: List<Map<String, Any?>>? = null,
) {
    val effectiveId: String? get() = holdId ?: id
}

@JsonClass(generateAdapter = false)
data class CheckoutRequest(
    val terminalId: String,
    val sessionId: String,
    val checkoutData: CheckoutData,
)

@JsonClass(generateAdapter = false)
data class CheckoutData(
    val eventId: String,
    val offerId: String,
    val quantity: Int,
    val holdIds: List<String>? = null,
    val paymentMethod: String,
    /** Total que vio el cajero: si el precio cambio, el servidor no vende y lo dice. */
    val expectedTotal: Double? = null,
    val clientSaleId: String,
    val buyerName: String? = null,
    val buyerEmail: String? = null,
    val buyerPhone: String? = null,
    val cardLast4: String? = null,
    val cardAuthCode: String? = null,
    val isComp: Boolean? = null,
    val compReason: String? = null,
    val managerPin: String? = null,
)

@JsonClass(generateAdapter = false)
data class CheckoutResponse(
    val orderId: String? = null,
    val publicId: String? = null,
    val receiptNumber: String? = null,
    val total: Double? = null,
    val change: Double? = null,
    val ticketCodes: List<String>? = null,
)

@JsonClass(generateAdapter = false)
data class Receipt(
    val receiptNumber: String? = null,
    val localizador: String? = null,
    val eventTitle: String? = null,
    val eventDate: String? = null,
    val venueName: String? = null,
    val buyerName: String? = null,
    val paymentMethod: String? = null,
    val subtotal: Double? = null,
    val fees: Double? = null,
    val total: Double? = null,
    val issuedAt: String? = null,
    val ticketCodes: List<ReceiptTicket>? = null,
)

@JsonClass(generateAdapter = false)
data class ReceiptTicket(
    val barcode: String? = null,
    val seatInfo: String? = null,
    val price: Double? = null,
)

@JsonClass(generateAdapter = false)
data class WillCallLookupRequest(
    val query: String,
    val eventId: String? = null,
)

@JsonClass(generateAdapter = false)
data class WillCallFulfillRequest(val orderId: String, val terminalId: String? = null)

@JsonClass(generateAdapter = false)
data class SessionEndRequest(
    val sessionId: String,
    val cashierId: String,
    val closingCashCounted: Double,
    val managerPin: String,
)

@JsonClass(generateAdapter = false)
data class CashDropRequest(val sessionId: String, val amount: Double, val note: String? = null)

@JsonClass(generateAdapter = false)
data class ManagerPinVerifyRequest(val pin: String, val organizationId: String? = null)
