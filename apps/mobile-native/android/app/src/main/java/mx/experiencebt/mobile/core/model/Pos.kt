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
    val terminalName: String,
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
    val sessionId: String,
    val openingCash: Double? = null,
    val startedAt: String? = null,
)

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
    /** Solo con dos tipos o mas; con uno bastan `offerId` y `quantity`. */
    val items: List<CheckoutItem>? = null,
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
data class CheckoutItem(val offerId: String, val quantity: Int)

@JsonClass(generateAdapter = false)
data class CheckoutResponse(
    val orderId: String? = null,
    val publicId: String? = null,
    val total: Double? = null,
)

@JsonClass(generateAdapter = false)
data class Receipt(
    val receiptNumber: String? = null,
    val localizador: String? = null,
    val eventName: String? = null,
    val eventStartsAt: String? = null,
    val eventTimezone: String? = null,
    val venueLabel: String? = null,
    val buyerName: String? = null,
    val paymentMethod: String? = null,
    val subtotal: Double? = null,
    val fees: Double? = null,
    val total: Double? = null,
    val ticketCodes: List<ReceiptTicket>? = null,
)

@JsonClass(generateAdapter = false)
data class ReceiptTicket(
    val barcode: String? = null,
    val seatInfo: String? = null,
)

@JsonClass(generateAdapter = false)
data class WillCallLookupRequest(
    val q: String,
    val organizationId: String? = null,
)

@JsonClass(generateAdapter = false)
data class WillCallFulfillRequest(val orderId: String, val cashierId: String, val terminalId: String? = null)

@JsonClass(generateAdapter = false)
data class VoidRequest(
    val orderId: String,
    val sessionId: String,
    val cashierId: String,
    val reason: String,
    val managerPin: String,
)

@JsonClass(generateAdapter = false)
data class SessionEndRequest(
    val sessionId: String,
    val cashierId: String,
    val closingCashCounted: Double,
    val managerPin: String,
)

@JsonClass(generateAdapter = false)
data class CashDropRequest(val sessionId: String, val cashierId: String, val amount: Double, val note: String? = null)

@JsonClass(generateAdapter = false)
data class ManagerPinVerifyRequest(val pin: String, val organizationId: String? = null)
