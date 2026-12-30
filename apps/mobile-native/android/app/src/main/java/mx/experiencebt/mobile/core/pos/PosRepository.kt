package mx.experiencebt.mobile.core.pos

import android.content.Context
import com.squareup.moshi.JsonDataException
import com.squareup.moshi.Types
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.TaquillaApi
import mx.experiencebt.mobile.core.model.CashDropRequest
import mx.experiencebt.mobile.core.model.CheckoutData
import mx.experiencebt.mobile.core.model.CheckoutItem
import mx.experiencebt.mobile.core.model.CheckoutRequest
import mx.experiencebt.mobile.core.model.ManagerPinVerifyRequest
import mx.experiencebt.mobile.core.model.Receipt
import mx.experiencebt.mobile.core.model.SessionEndRequest
import mx.experiencebt.mobile.core.model.SessionStartRequest
import mx.experiencebt.mobile.core.model.TerminalInitRequest
import mx.experiencebt.mobile.core.model.VoidRequest
import mx.experiencebt.mobile.core.model.WillCallFulfillRequest
import mx.experiencebt.mobile.core.model.WillCallLookupRequest
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.codigo
import mx.experiencebt.mobile.core.net.httpCode
import mx.experiencebt.mobile.core.net.legible
import mx.experiencebt.mobile.core.net.serverMessage
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.offline.QueuedOp
import mx.experiencebt.mobile.core.offline.SyncState
import mx.experiencebt.mobile.core.offline.SyncStatusBus
import mx.experiencebt.mobile.core.print.ReceiptDoc
import mx.experiencebt.mobile.core.print.ReceiptLineDoc
import mx.experiencebt.mobile.core.print.ReceiptTicketDoc
import mx.experiencebt.mobile.ui.util.formatEventDate
import retrofit2.HttpException
import java.io.IOException

/** Lo que el cajero capturo para cobrar. */
data class PosSaleRequest(
    val eventId: String,
    val terminalId: String,
    val sessionId: String,
    /** Al menos una; todas con el precio de la forma de pago. */
    val lineas: List<PosLinea>,
    val paymentMethod: String,
    /** La pone la pantalla: repetir un cobro dudoso lleva la misma (ver `PosClaveDeVenta`). */
    val clientSaleId: String,
    val tendered: Double? = null,
    val buyerName: String? = null,
    val buyerEmail: String? = null,
    val buyerPhone: String? = null,
    val cardLast4: String? = null,
    val cardAuthCode: String? = null,
    val compReason: String? = null,
    val managerPin: String? = null,
) {
    val subtotal: Double get() = lineas.sumOf { it.offer.price * it.quantity }
    val feesTotal: Double get() = lineas.sumOf { it.offer.fees * it.quantity }
    val total: Double get() = lineas.sumOf { it.total }
    val change: Double? get() = tendered?.let { (it - total).coerceAtLeast(0.0) }
}

/** Resultado de vaciar la cola contra el servidor. */
data class PosSyncOutcome(
    val sent: Int,
    val failed: Int,
    val lastError: String?,
    /** Las que entraron y ya tienen boletos que imprimir. */
    val registradas: List<PosVentaRegistrada> = emptyList(),
)

/** Una venta que se guardo sin red y ya quedo en el sistema. */
data class PosVentaRegistrada(val orderId: String, val folio: String, val label: String?)

/** Una venta que sigue en la cola, con el motivo del ultimo intento. */
data class PosPendingSale(
    val id: String,
    val reference: String,
    val createdAt: Long,
    val attempts: Int,
    val lastError: String?,
    val rejected: Boolean,
    val label: String?,
    val total: Double?,
)

/**
 * Todo el trafico de la taquilla.
 *
 * Dos reglas mandan aqui:
 *
 *  1. Cobrar nunca se pierde. Si no hay red —o si se cae a media peticion— la
 *     venta se guarda en `OfflineQueue` con su `clientSaleId`, que es la llave
 *     con la que el servidor descarta duplicados al reenviarla.
 *  2. Leer puede fallar. Los resumenes y busquedas propagan el error para que
 *     la pantalla ofrezca reintentar; solo el cobro tiene red de seguridad.
 */
class PosRepository(@Suppress("unused") context: Context) {

    private val api: TaquillaApi = ApiClient.service()

    // --------------------------------------------------------------- terminal y turno

    suspend fun initTerminal(organizationId: String?, name: String, location: String): PosTerminalInfo =
        withContext(Dispatchers.IO) {
            val terminal = api.initTerminal(
                TerminalInitRequest(organizationId = organizationId, terminalName = name, locationName = location),
            )
            PosTerminalInfo(
                id = terminal.id,
                name = terminal.name?.takeIf { it.isNotBlank() } ?: name,
                location = terminal.locationName?.takeIf { it.isNotBlank() } ?: location,
            )
        }

    suspend fun startShift(terminalId: String, cashierId: String, openingCash: Double): PosShiftInfo =
        withContext(Dispatchers.IO) {
            val session = try {
                api.startSession(SessionStartRequest(terminalId, cashierId, openingCash))
            } catch (e: JsonDataException) {
                throw PosContractException(
                    "El servidor abrió el turno pero la app no pudo leer su identificador. " +
                        "Avisa a soporte: la respuesta de taquilla/session/start no trae el campo esperado.",
                )
            }
            PosShiftInfo(
                id = session.sessionId,
                openingCash = session.openingCash ?: openingCash,
                startedAt = session.startedAt,
                cashierId = cashierId,
            )
        }

    suspend fun summary(sessionId: String): PosShiftSummary = withContext(Dispatchers.IO) {
        val body = JsonMaps.toMap(api.sessionSummary(sessionId))
        PosShiftSummary(
            transactions = JsonMaps.int(body, "totalTransactions") ?: 0,
            revenue = JsonMaps.num(body, "totalRevenue") ?: 0.0,
            cashSales = JsonMaps.num(body, "cashSales") ?: 0.0,
            cardSales = JsonMaps.num(body, "cardSales") ?: 0.0,
            compCount = JsonMaps.int(body, "compCount") ?: 0,
            openingCash = JsonMaps.num(body, "openingCash") ?: 0.0,
            dropsTotal = JsonMaps.num(body, "dropsTotal") ?: 0.0,
            expectedCash = JsonMaps.num(body, "expectedCash") ?: 0.0,
            startedAt = JsonMaps.str(body, "startTime").takeIf { it.isNotBlank() },
            drops = JsonMaps.list(body, "cashDrops").map {
                PosCashDrop(
                    amount = JsonMaps.num(it, "amount") ?: 0.0,
                    note = JsonMaps.str(it, "note").takeIf { n -> n.isNotBlank() },
                    at = JsonMaps.str(it, "at").takeIf { a -> a.isNotBlank() },
                )
            },
            recent = JsonMaps.list(body, "recentSales").mapNotNull {
                val orderId = JsonMaps.str(it, "orderId")
                if (orderId.isBlank()) return@mapNotNull null
                PosRecentSale(
                    orderId = orderId,
                    publicId = JsonMaps.str(it, "publicId").takeIf { p -> p.isNotBlank() },
                    eventTitle = JsonMaps.str(it, "eventTitle").takeIf { t -> t.isNotBlank() },
                    total = JsonMaps.num(it, "total") ?: 0.0,
                    paymentMethod = JsonMaps.str(it, "paymentMethod").takeIf { m -> m.isNotBlank() },
                    quantity = JsonMaps.int(it, "quantity") ?: 0,
                    createdAt = JsonMaps.str(it, "createdAt").takeIf { c -> c.isNotBlank() },
                )
            },
        )
    }

    suspend fun cashDrop(sessionId: String, cashierId: String, amount: Double, note: String?) = withContext(Dispatchers.IO) {
        api.cashDrop(CashDropRequest(sessionId, cashierId, amount, note?.takeIf { it.isNotBlank() })).close()
    }

    /** Verificacion previa del PIN: falla aqui y el turno sigue abierto. */
    suspend fun verifyManagerPin(pin: String, organizationId: String?) = withContext(Dispatchers.IO) {
        api.verifyManagerPin(ManagerPinVerifyRequest(pin, organizationId)).close()
    }

    suspend fun endShift(
        sessionId: String,
        cashierId: String,
        closingCashCounted: Double,
        managerPin: String,
    ): PosZReport = withContext(Dispatchers.IO) {
        val body = JsonMaps.toMap(api.endSession(SessionEndRequest(sessionId, cashierId, closingCashCounted, managerPin)))
        PosZReport(
            sessionId = JsonMaps.str(body, "sessionId").ifBlank { sessionId },
            terminalName = null,
            cashierId = JsonMaps.str(body, "cashierId").takeIf { it.isNotBlank() },
            endedAt = JsonMaps.str(body, "endTime").takeIf { it.isNotBlank() },
            revenue = JsonMaps.num(body, "totalRevenue"),
            transactions = JsonMaps.int(body, "totalTransactions"),
            closingCash = JsonMaps.num(body, "closingCashCounted"),
            variance = JsonMaps.num(body, "variance"),
        )
    }

    suspend fun zReports(organizationId: String?): List<PosZReport> = withContext(Dispatchers.IO) {
        JsonMaps.toList(api.zReports(organizationId)).mapNotNull { row ->
            val sessionId = JsonMaps.str(row, "sessionId")
            if (sessionId.isBlank()) return@mapNotNull null
            val report = JsonMaps.map(row, "report")
            PosZReport(
                sessionId = sessionId,
                terminalName = JsonMaps.str(row, "terminalName").takeIf { it.isNotBlank() },
                cashierId = JsonMaps.str(row, "cashierId").takeIf { it.isNotBlank() },
                endedAt = JsonMaps.str(row, "endedAt").takeIf { it.isNotBlank() },
                revenue = JsonMaps.num(report, "totalRevenue"),
                transactions = JsonMaps.int(report, "totalTransactions"),
                closingCash = JsonMaps.num(report, "closingCashCounted"),
                variance = JsonMaps.num(report, "variance"),
            )
        }
    }

    // --------------------------------------------------------------- catalogo

    /** Tipos de boleto del evento, con lo que cobra la taquilla por cada forma de pago, ya con cargos. */
    suspend fun offers(eventId: String): List<PosOffer> = withContext(Dispatchers.IO) {
        val event = JsonMaps.toList(api.events()).firstOrNull { JsonMaps.str(it, "id") == eventId }
            ?: throw PosContractException("Este evento no está a la venta en taquilla. Revisa con el organizador que ya esté publicado.")
        JsonMaps.list(event, "offers").mapNotNull { raw ->
            val id = JsonMaps.str(raw, "id")
            if (id.isBlank()) return@mapNotNull null
            val pos = raw["prices"] as? Map<*, *>
            val card = (pos?.get("CARD") as? Number)?.toDouble()
            val cash = (pos?.get("CASH") as? Number)?.toDouble()
            PosOffer(
                id = id,
                name = JsonMaps.str(raw, "name").ifBlank { "Boleto" },
                zone = JsonMaps.str(raw, "zone").takeIf { it.isNotBlank() },
                description = null,
                price = card ?: JsonMaps.num(raw, "basePrice") ?: 0.0,
                fees = 0.0,
                currency = JsonMaps.str(event, "currency").ifBlank { "MXN" },
                remaining = JsonMaps.int(raw, "remainingQuantity"),
                minPerOrder = 1,
                maxPerOrder = 10,
                available = JsonMaps.bool(raw, "isAvailable") ?: true,
                cashPrice = cash?.takeIf { it != card },
            )
        }
    }

    // --------------------------------------------------------------- venta

    /**
     * Cobra. Online cierra la orden y trae el recibo con los codigos; sin red
     * guarda la venta en la cola y devuelve un recibo marcado como pendiente.
     *
     * Los lugares los aparta el servidor en la misma peticion. Ya empezado no se cancela: salir de la pantalla a
     * medio cobro dejaria una venta sin saber si entro.
     */
    suspend fun sell(request: PosSaleRequest): PosSale = withContext(NonCancellable) { cobrar(request, request.clientSaleId) }

    private suspend fun cobrar(request: PosSaleRequest, clientSaleId: String): PosSale {
        if (!NetworkMonitor.isOnline.value) return queueSale(request, clientSaleId)
        // Si la respuesta se perdio, se pregunta otra vez con la misma clave: si ya habia entrado, el servidor
        // contesta con esa venta y sus boletos en vez de hacer otra.
        for (intento in 1..INTENTOS_DE_COBRO) {
            try {
                return withContext(Dispatchers.IO) { checkoutOnline(request, clientSaleId) }
            } catch (e: IOException) {
                if (intento == INTENTOS_DE_COBRO || !NetworkMonitor.isOnline.value) return queueSale(request, clientSaleId, e.toUserMessage())
            } catch (e: HttpException) {
                if (e.codigo() != VENTA_EN_CURSO) throw e
            }
            delay(ESPERA_ENTRE_INTENTOS)
        }
        return queueSale(request, clientSaleId)
    }

    private suspend fun checkoutOnline(request: PosSaleRequest, clientSaleId: String): PosSale {
        val response = api.checkout(
            CheckoutRequest(
                terminalId = request.terminalId,
                sessionId = request.sessionId,
                checkoutData = CheckoutData(
                    eventId = request.eventId,
                    offerId = request.lineas.first().offer.id,
                    quantity = request.lineas.first().quantity,
                    items = request.lineas.takeIf { it.size > 1 }?.map { CheckoutItem(it.offer.id, it.quantity) },
                    paymentMethod = request.paymentMethod,
                    expectedTotal = request.total.takeIf { request.paymentMethod != PosPayment.COMP }
                        ?.let { Math.round(it * 100) / 100.0 },
                    clientSaleId = clientSaleId,
                    buyerName = request.buyerName?.takeIf { it.isNotBlank() },
                    buyerEmail = request.buyerEmail?.takeIf { it.isNotBlank() },
                    buyerPhone = request.buyerPhone?.takeIf { it.isNotBlank() },
                    cardLast4 = request.cardLast4?.takeIf { it.isNotBlank() },
                    cardAuthCode = request.cardAuthCode?.takeIf { it.isNotBlank() },
                    isComp = true.takeIf { request.paymentMethod == PosPayment.COMP },
                    compReason = request.compReason?.takeIf { it.isNotBlank() },
                    managerPin = request.managerPin?.takeIf { it.isNotBlank() },
                ),
            ),
            idempotencyKey = clientSaleId,
        )
        val orderId = response.orderId?.takeIf { it.isNotBlank() }
        val receipt = orderId?.let { runCatching { api.receipt(it, request.terminalId) }.getOrNull() }
        val total = response.total ?: receipt?.total ?: request.total
        return PosSale(
            orderId = orderId,
            localizador = receipt?.localizador ?: response.publicId,
            receiptNumber = receipt?.receiptNumber,
            lineas = request.lineas,
            subtotal = receipt?.subtotal ?: request.subtotal,
            fees = receipt?.fees ?: request.feesTotal,
            total = total,
            paymentMethod = request.paymentMethod,
            tendered = request.tendered,
            change = request.tendered?.let { (it - total).coerceAtLeast(0.0) },
            buyerName = request.buyerName?.takeIf { it.isNotBlank() } ?: receipt?.buyerName,
            tickets = receipt?.ticketCodes.orEmpty().mapNotNull { ticket ->
                ticket.barcode?.takeIf { it.isNotBlank() }?.let { PosTicket(it, ticket.seatInfo) }
            },
            pending = false,
            pendingReference = null,
            issuedAtMs = System.currentTimeMillis(),
        )
    }

    private fun queueSale(request: PosSaleRequest, clientSaleId: String, reason: String? = null): PosSale {
        val payload = mutableMapOf<String, Any?>(
            "sessionId" to request.sessionId,
            "clientSaleId" to clientSaleId,
            "checkoutData" to buildCheckoutData(request, clientSaleId),
        )
        OfflineQueue.enqueue(
            QueuedOp(
                kind = KIND_CHECKOUT,
                eventId = request.eventId,
                payloadJson = mapAdapter.toJson(payload),
                idempotencyKey = clientSaleId,
                lastError = reason,
                label = request.lineas.joinToString(" + ") { "${it.quantity} × ${it.offer.label}" },
                total = request.total.takeIf { request.paymentMethod != PosPayment.COMP } ?: 0.0,
            ),
        )
        publishStatus(SyncState.OFFLINE, lastError = reason)
        return PosSale(
            orderId = null,
            localizador = null,
            receiptNumber = null,
            lineas = request.lineas,
            subtotal = request.subtotal,
            fees = request.feesTotal,
            total = request.total,
            paymentMethod = request.paymentMethod,
            tendered = request.tendered,
            change = request.change,
            buyerName = request.buyerName?.takeIf { it.isNotBlank() },
            tickets = emptyList(),
            pending = true,
            pendingReference = clientSaleId.take(8).uppercase(),
            issuedAtMs = System.currentTimeMillis(),
        )
    }

    private fun buildCheckoutData(request: PosSaleRequest, clientSaleId: String): Map<String, Any?> {
        val data = mutableMapOf<String, Any?>(
            "eventId" to request.eventId,
            "offerId" to request.lineas.first().offer.id,
            "quantity" to request.lineas.first().quantity,
            "paymentMethod" to request.paymentMethod,
            "clientSaleId" to clientSaleId,
        )
        if (request.lineas.size > 1) data["items"] = request.lineas.map { mapOf("offerId" to it.offer.id, "quantity" to it.quantity) }
        request.buyerName?.takeIf { it.isNotBlank() }?.let { data["buyerName"] = it }
        request.buyerEmail?.takeIf { it.isNotBlank() }?.let { data["buyerEmail"] = it }
        request.buyerPhone?.takeIf { it.isNotBlank() }?.let { data["buyerPhone"] = it }
        request.cardLast4?.takeIf { it.isNotBlank() }?.let { data["cardLast4"] = it }
        request.cardAuthCode?.takeIf { it.isNotBlank() }?.let { data["cardAuthCode"] = it }
        request.managerPin?.takeIf { it.isNotBlank() }?.let { data["managerPin"] = it }
        request.compReason?.takeIf { it.isNotBlank() }?.let { data["compReason"] = it }
        if (request.paymentMethod == PosPayment.COMP) data["isComp"] = true
        return data
    }

    // --------------------------------------------------------------- cola

    fun pendingSales(): List<PosPendingSale> = OfflineQueue.load()
        .filter { it.kind == KIND_CHECKOUT }
        .map {
            PosPendingSale(
                id = it.id,
                reference = it.idempotencyKey.take(8).uppercase(),
                createdAt = it.createdAt,
                attempts = it.attempts,
                lastError = it.lastError,
                rejected = it.rejected,
                label = it.label,
                total = it.total,
            )
        }

    /** Solo cuando el cajero ya resolvio con el cliente una venta que el servidor no acepto. */
    fun descartar(id: String) = OfflineQueue.remove(setOf(id))

    /**
     * Reenvia las ventas guardadas, de una en una: la respuesta de la API dice
     * cuantas entraron pero no cuales, y una venta no se borra de la cola sin
     * saber que quedo registrada. Las rechazadas solo se repiten si alguien lo pide (`forzar`).
     */
    suspend fun flushPending(terminalId: String, forzar: Boolean): PosSyncOutcome = withContext(Dispatchers.IO) {
        val queued = OfflineQueue.load().filter { it.kind == KIND_CHECKOUT && (forzar || !it.rejected) }
        if (queued.isEmpty()) {
            publishStatus(SyncState.SYNCED, lastSyncAt = System.currentTimeMillis())
            return@withContext PosSyncOutcome(0, 0, null)
        }
        publishStatus(SyncState.SYNCING)
        var sent = 0
        var failed = 0
        var lastError: String? = null
        val registradas = mutableListOf<PosVentaRegistrada>()
        for (op in queued) {
            val transaction = JsonMaps.toMap(op.payloadJson)
            if (transaction.isEmpty()) {
                OfflineQueue.remove(setOf(op.id))
                continue
            }
            val result = runCatching {
                JsonMaps.toMap(api.syncOffline(terminalId, mapOf("transactions" to listOf(transaction))))
            }
            val body = result.getOrNull()
            when {
                body == null -> {
                    val message = result.exceptionOrNull()?.toUserMessage() ?: "No se pudo sincronizar la venta."
                    lastError = message
                    failed += 1
                    OfflineQueue.upsert(
                        op.copy(
                            attempts = op.attempts + 1, lastAttemptAt = System.currentTimeMillis(), lastError = message,
                            // Sin codigo y sin ser la red es una falla de la app: insistir sola no la arregla, se avisa.
                            rejected = result.exceptionOrNull().let { it !is IOException && (it?.httpCode() == null || it.httpCode() in RECHAZOS) },
                        ),
                    )
                    // Sin red no tiene sentido seguir gastando intentos.
                    if (result.exceptionOrNull() is IOException) break
                }
                (JsonMaps.int(body, "synced") ?: 0) >= 1 -> {
                    OfflineQueue.remove(setOf(op.id))
                    sent += 1
                    JsonMaps.list(body, "orders").firstOrNull()?.let {
                        registradas += PosVentaRegistrada(JsonMaps.str(it, "orderId"), JsonMaps.str(it, "publicId"), op.label)
                    }
                }
                else -> {
                    val motivo = (body["errors"] as? List<*>)?.firstOrNull()?.toString()
                    // Otro envio de la misma venta sigue en camino: no es un rechazo, se vuelve a preguntar.
                    val enCurso = motivo != null && ("already in progress" in motivo || "Duplicate sale claim" in motivo)
                    val message = if (enCurso) "Todavía se está registrando." else if (motivo == "Active session required") "El turno en que se cobró ya está cerrado." else legible(motivo) ?: "El sistema no la aceptó."
                    lastError = message
                    failed += 1
                    OfflineQueue.upsert(
                        op.copy(attempts = op.attempts + 1, lastAttemptAt = System.currentTimeMillis(), lastError = message, rejected = !enCurso),
                    )
                }
            }
        }
        publishStatus(
            if (failed > 0) SyncState.OFFLINE else SyncState.SYNCED,
            lastSyncAt = System.currentTimeMillis(),
            lastError = lastError,
        )
        PosSyncOutcome(sent, failed, lastError, registradas.filter { it.orderId.isNotBlank() })
    }

    fun publishStatus(state: SyncState, lastSyncAt: Long? = null, lastError: String? = null) {
        SyncStatusBus.update { current ->
            current.copy(
                state = state,
                pending = OfflineQueue.pendingCount.value,
                lastSyncAt = lastSyncAt ?: current.lastSyncAt,
                lastError = lastError,
            )
        }
    }

    // --------------------------------------------------------------- will call

    suspend fun willCall(query: String, organizationId: String?): List<PosWillCallOrder> = withContext(Dispatchers.IO) {
        JsonMaps.toList(api.willCallLookup(WillCallLookupRequest(q = query, organizationId = organizationId))).mapNotNull { row ->
            val orderId = JsonMaps.str(row, "orderId", "id")
            if (orderId.isBlank()) return@mapNotNull null
            PosWillCallOrder(
                orderId = orderId,
                publicId = JsonMaps.str(row, "publicId").takeIf { it.isNotBlank() },
                buyerName = JsonMaps.str(row, "buyerName").takeIf { it.isNotBlank() },
                buyerEmail = JsonMaps.str(row, "buyerEmail").takeIf { it.isNotBlank() },
                total = JsonMaps.num(row, "total"),
                eventTitle = JsonMaps.str(row, "eventTitle").takeIf { it.isNotBlank() },
                eventStartsAt = JsonMaps.str(row, "eventStartsAt").takeIf { it.isNotBlank() },
                channel = JsonMaps.str(row, "channel").takeIf { it.isNotBlank() },
                pickedUpAt = JsonMaps.str(row, "pickedUpAt").takeIf { it.isNotBlank() },
                orderStatus = JsonMaps.str(row, "orderStatus").takeIf { it.isNotBlank() },
                paymentMethod = JsonMaps.str(row, "paymentMethod").takeIf { it.isNotBlank() },
                cardLast4 = JsonMaps.str(row, "cardLast4").takeIf { it.isNotBlank() },
                cardAuthCode = JsonMaps.str(row, "cardAuthCode").takeIf { it.isNotBlank() },
                tickets = JsonMaps.list(row, "tickets").mapNotNull { ticket ->
                    val code = JsonMaps.str(ticket, "code")
                    if (code.isBlank()) null
                    else PosWillCallTicket(
                        code = code,
                        status = JsonMaps.str(ticket, "status").takeIf { it.isNotBlank() },
                        seatInfo = JsonMaps.str(ticket, "seatInfo").takeIf { it.isNotBlank() },
                    )
                },
            )
        }
    }

    suspend fun fulfillWillCall(orderId: String, cashierId: String, terminalId: String): PosEntrega = withContext(Dispatchers.IO) {
        val body = JsonMaps.toMap(api.willCallFulfill(WillCallFulfillRequest(orderId = orderId, cashierId = cashierId, terminalId = terminalId)))
        PosEntrega(JsonMaps.str(body, "pickedUpAt").takeIf { it.isNotBlank() }, JsonMaps.bool(body, "idempotent") ?: false)
    }

    /** Devuelve todo y cancela los boletos. Solo ventas del turno abierto, con PIN de gerente. */
    suspend fun anular(orderId: String, sessionId: String, cashierId: String, managerPin: String) = withContext(Dispatchers.IO) {
        try {
            api.voidOrder(VoidRequest(orderId, sessionId, cashierId, "Anulación desde taquilla", managerPin)).close()
        } catch (e: HttpException) {
            throw if (e.code() == 401) e else PosContractException(motivoDeNoAnular(e.serverMessage()))
        }
    }

    suspend fun scan(terminalId: String, barcode: String): PosScanResult = withContext(Dispatchers.IO) {
        val body = JsonMaps.toMap(api.posScan(mapOf("terminalId" to terminalId, "barcode" to barcode)))
        PosScanResult(
            valid = JsonMaps.bool(body, "valid") ?: false,
            status = JsonMaps.str(body, "status").takeIf { it.isNotBlank() },
            orderId = JsonMaps.str(body, "orderId").takeIf { it.isNotBlank() },
            publicId = JsonMaps.str(body, "publicId").takeIf { it.isNotBlank() },
            eventTitle = JsonMaps.str(body, "eventTitle").takeIf { it.isNotBlank() },
            seatInfo = JsonMaps.str(body, "seatInfo").takeIf { it.isNotBlank() },
            total = JsonMaps.num(body, "total"),
            paymentMethod = JsonMaps.str(body, "paymentMethod").takeIf { it.isNotBlank() },
            channel = JsonMaps.str(body, "channel").takeIf { it.isNotBlank() },
            pickedUpAt = JsonMaps.str(body, "pickedUpAt").takeIf { it.isNotBlank() },
            boletos = (body["tickets"] as? List<*>)?.size ?: 0,
            buyerName = JsonMaps.str(body, "buyerName").takeIf { it.isNotBlank() },
            orderStatus = JsonMaps.str(body, "orderStatus").takeIf { it.isNotBlank() },
            cardLast4 = JsonMaps.str(body, "cardLast4").takeIf { it.isNotBlank() },
            cardAuthCode = JsonMaps.str(body, "cardAuthCode").takeIf { it.isNotBlank() },
        )
    }

    suspend fun receipt(orderId: String, terminalId: String?): Receipt = withContext(Dispatchers.IO) {
        api.receipt(orderId, terminalId)
    }

    // --------------------------------------------------------------- impresion

    /** Documento de una venta recien cobrada. */
    fun receiptDoc(sale: PosSale, context: PosPrintContext, issuedAt: String): ReceiptDoc = ReceiptDoc(
        brandName = context.brandName,
        eventTitle = context.eventTitle,
        eventDate = context.eventDate,
        venue = context.venue,
        receiptNumber = sale.receiptNumber,
        localizador = sale.localizador,
        terminalName = context.terminalName,
        cashierName = context.cashierName,
        issuedAt = issuedAt,
        lines = sale.lineas.map { linea ->
            ReceiptLineDoc(
                quantity = linea.quantity,
                label = linea.offer.label,
                unitAmount = linea.offer.unitTotal,
                amount = if (sale.lineas.size == 1) sale.total else linea.total,
            )
        },
        subtotal = sale.subtotal,
        fees = sale.fees,
        total = sale.total,
        paymentLabel = PosPayment.label(sale.paymentMethod),
        tendered = sale.tendered,
        change = sale.change,
        buyerName = sale.buyerName,
        tickets = sale.tickets.map { ReceiptTicketDoc(it.code, it.seatInfo) },
        pending = sale.pending,
        pendingReference = sale.pendingReference,
        footer = null,
    )

    /** Documento de una reimpresion: los datos salen del recibo del servidor. */
    fun receiptDoc(receipt: Receipt, context: PosPrintContext, issuedAt: String): ReceiptDoc = ReceiptDoc(
        brandName = context.brandName,
        eventTitle = receipt.eventName?.takeIf { it.isNotBlank() } ?: context.eventTitle,
        eventDate = formatEventDate(receipt.eventStartsAt, receipt.eventTimezone) ?: context.eventDate,
        venue = receipt.venueLabel?.takeIf { it.isNotBlank() } ?: context.venue,
        receiptNumber = receipt.receiptNumber,
        localizador = receipt.localizador,
        terminalName = context.terminalName,
        cashierName = context.cashierName,
        issuedAt = issuedAt,
        lines = emptyList(),
        subtotal = receipt.subtotal,
        fees = receipt.fees,
        total = receipt.total,
        paymentLabel = PosPayment.label(receipt.paymentMethod),
        tendered = null,
        change = null,
        buyerName = receipt.buyerName,
        tickets = receipt.ticketCodes.orEmpty().mapNotNull { ticket ->
            ticket.barcode?.takeIf { it.isNotBlank() }?.let { ReceiptTicketDoc(it, ticket.seatInfo) }
        },
        pending = false,
        pendingReference = null,
        footer = "Reimpresión",
    )

    companion object {
        const val KIND_CHECKOUT = "checkout"
        private const val INTENTOS_DE_COBRO = 2
        private const val ESPERA_ENTRE_INTENTOS = 1_500L
        private const val VENTA_EN_CURSO = "SALE_IN_PROGRESS"
        /** Respuestas en las que el servidor si entendio y dijo que no. */
        private val RECHAZOS = setOf(400, 403, 404, 409, 422)

        private val mapType = Types.newParameterizedType(Map::class.java, String::class.java, Any::class.java)
        private val mapAdapter = ApiClient.moshi.adapter<Map<String, Any?>>(mapType)
    }
}
