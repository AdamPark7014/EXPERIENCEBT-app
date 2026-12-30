import Foundation

/// Lo que el cajero capturó para cobrar.
struct PosSaleRequest: Sendable {
    let eventId: String
    let terminalId: String
    let sessionId: String
    /// Al menos una; todas con el precio de la forma de pago.
    let lineas: [PosLinea]
    let paymentMethod: String
    /// Llave con la que el servidor descarta duplicados. La pone quien cobra y es
    /// la misma si se reintenta la misma venta.
    let clientSaleId: String
    var tendered: Double?
    var buyerName: String?
    var buyerEmail: String?
    var buyerPhone: String?
    var cardLast4: String?
    var cardAuthCode: String?
    var compReason: String?
    var managerPin: String?

    var subtotal: Double { lineas.reduce(0) { $0 + $1.offer.price * Double($1.quantity) } }
    var feesTotal: Double { lineas.reduce(0) { $0 + $1.offer.fees * Double($1.quantity) } }
    var total: Double { lineas.reduce(0) { $0 + $1.total } }
    var change: Double? { tendered.map { max($0 - total, 0) } }
}

/// Resultado de vaciar la cola contra el servidor.
struct PosSyncOutcome: Equatable, Sendable {
    let sent: Int
    let failed: Int
    let lastError: String?
    /// Las que entraron y ya tienen boletos que imprimir.
    var registradas: [PosVentaRegistrada] = []
}

/// Una venta que se guardó sin red y ya quedó en el sistema.
struct PosVentaRegistrada: Identifiable, Equatable, Sendable {
    let orderId: String
    let folio: String
    let label: String?

    var id: String { orderId }
}

/// Una venta que sigue en la cola, con el motivo del último intento.
struct PosPendingSale: Identifiable, Equatable, Sendable {
    let id: String
    let reference: String
    let createdAt: Date
    let attempts: Int
    let lastError: String?
    let rejected: Bool
    let label: String?
    let total: Double?
}

/// La respuesta del servidor no encaja con el contrato que la app declara. No es
/// un fallo de red ni de permisos: es contrato. Se distingue para que la
/// pantalla no invite a «reintentar» eternamente y el mensaje diga a quién
/// avisar.
struct PosContractError: LocalizedError, Sendable {
    let message: String
    var errorDescription: String? { message }
}

/// `QueuedOp.kind` de una venta cobrada sin red.
let queueKindCheckout = "checkout"

/// Todo el tráfico de la taquilla. Espejo de `PosRepository.kt`.
///
/// Dos reglas mandan aquí:
///
///  1. Cobrar nunca se pierde. Si no hay red —o si se cae a media petición— la
///     venta se guarda en `OfflineQueue` con su `clientSaleId`, que es la llave
///     con la que el servidor descarta duplicados al reenviarla.
///  2. Leer puede fallar. Los resúmenes y búsquedas propagan el error para que
///     la pantalla ofrezca reintentar; solo el cobro tiene red de seguridad.
struct PosRepository: Sendable {

    // MARK: Terminal y turno

    func initTerminal(organizationId: String?, name: String, location: String) async throws -> PosTerminalInfo {
        let terminal = try await TaquillaApi.initTerminal(
            TerminalInitRequest(organizationId: organizationId, terminalName: name, locationName: location)
        )
        return PosTerminalInfo(
            id: terminal.id,
            name: nonBlank(terminal.name) ?? name,
            location: nonBlank(terminal.locationName) ?? location
        )
    }

    func startShift(terminalId: String, cashierId: String, openingCash: Double) async throws -> PosShiftInfo {
        let session: PosSession
        do {
            session = try await TaquillaApi.startSession(
                SessionStartRequest(terminalId: terminalId, cashierId: cashierId, openingCash: openingCash)
            )
        } catch let error as ApiError {
            if case .decoding = error {
                throw PosContractError(
                    message: "El servidor abrió el turno pero la app no pudo leer su identificador. "
                        + "Avisa a soporte: la respuesta de taquilla/session/start no trae el campo esperado."
                )
            }
            throw error
        }
        return PosShiftInfo(
            id: session.sessionId,
            openingCash: session.openingCash ?? openingCash,
            startedAt: session.startedAt,
            cashierId: cashierId
        )
    }

    func summary(sessionId: String) async throws -> PosShiftSummary {
        let body = try await TaquillaApi.sessionSummary(sessionId: sessionId)
        return PosShiftSummary(
            transactions: JsonMaps.int(body, "totalTransactions") ?? 0,
            revenue: JsonMaps.num(body, "totalRevenue") ?? 0,
            cashSales: JsonMaps.num(body, "cashSales") ?? 0,
            cardSales: JsonMaps.num(body, "cardSales") ?? 0,
            compCount: JsonMaps.int(body, "compCount") ?? 0,
            openingCash: JsonMaps.num(body, "openingCash") ?? 0,
            dropsTotal: JsonMaps.num(body, "dropsTotal") ?? 0,
            expectedCash: JsonMaps.num(body, "expectedCash") ?? 0,
            startedAt: JsonMaps.optionalStr(body, "startTime"),
            drops: JsonMaps.list(body, "cashDrops").map { row in
                PosCashDrop(
                    amount: JsonMaps.num(row, "amount") ?? 0,
                    note: JsonMaps.optionalStr(row, "note"),
                    at: JsonMaps.optionalStr(row, "at")
                )
            },
            recent: JsonMaps.list(body, "recentSales").compactMap { row in
                let orderId = JsonMaps.str(row, "orderId")
                guard !orderId.isEmpty else { return nil }
                return PosRecentSale(
                    orderId: orderId,
                    publicId: JsonMaps.optionalStr(row, "publicId"),
                    eventTitle: JsonMaps.optionalStr(row, "eventTitle"),
                    total: JsonMaps.num(row, "total") ?? 0,
                    paymentMethod: JsonMaps.optionalStr(row, "paymentMethod"),
                    quantity: JsonMaps.int(row, "quantity") ?? 0,
                    createdAt: JsonMaps.optionalStr(row, "createdAt")
                )
            }
        )
    }

    func cashDrop(sessionId: String, cashierId: String, amount: Double, note: String?) async throws {
        _ = try await TaquillaApi.cashDrop(
            CashDropRequest(sessionId: sessionId, cashierId: cashierId, amount: amount, note: nonBlank(note))
        )
    }

    /// Verificación previa del PIN: falla aquí y el turno sigue abierto.
    func verifyManagerPin(_ pin: String, organizationId: String?) async throws {
        _ = try await TaquillaApi.verifyManagerPin(
            ManagerPinVerifyRequest(pin: pin, organizationId: organizationId)
        )
    }

    func endShift(
        sessionId: String,
        cashierId: String,
        closingCashCounted: Double,
        managerPin: String
    ) async throws -> PosZReport {
        let body = try await TaquillaApi.endSession(
            SessionEndRequest(
                sessionId: sessionId,
                cashierId: cashierId,
                closingCashCounted: closingCashCounted,
                managerPin: managerPin
            )
        )
        let reported = JsonMaps.str(body, "sessionId")
        return PosZReport(
            sessionId: reported.isEmpty ? sessionId : reported,
            terminalName: nil,
            cashierId: JsonMaps.optionalStr(body, "cashierId"),
            endedAt: JsonMaps.optionalStr(body, "endTime"),
            revenue: JsonMaps.num(body, "totalRevenue"),
            transactions: JsonMaps.int(body, "totalTransactions"),
            closingCash: JsonMaps.num(body, "closingCashCounted"),
            variance: JsonMaps.num(body, "variance")
        )
    }

    func zReports(organizationId: String?) async throws -> [PosZReport] {
        try await TaquillaApi.zReports(organizationId: organizationId).compactMap { row in
            let sessionId = JsonMaps.str(row, "sessionId")
            guard !sessionId.isEmpty else { return nil }
            let report = JsonMaps.object(row, "report")
            return PosZReport(
                sessionId: sessionId,
                terminalName: JsonMaps.optionalStr(row, "terminalName"),
                cashierId: JsonMaps.optionalStr(row, "cashierId"),
                endedAt: JsonMaps.optionalStr(row, "endedAt"),
                revenue: JsonMaps.num(report, "totalRevenue"),
                transactions: JsonMaps.int(report, "totalTransactions"),
                closingCash: JsonMaps.num(report, "closingCashCounted"),
                variance: JsonMaps.num(report, "variance")
            )
        }
    }

    // MARK: Catálogo

    /// Tipos de boleto del evento, con lo que cobra la taquilla por cada forma de pago, ya con cargos.
    func offers(eventId: String) async throws -> [PosOffer] {
        guard let event = try await TaquillaApi.events().first(where: { JsonMaps.str($0, "id") == eventId }) else {
            throw PosContractError(message: "Este evento no está a la venta en taquilla. Revisa con el organizador que ya esté publicado.")
        }
        let currency = JsonMaps.str(event, "currency")
        return JsonMaps.list(event, "offers").compactMap { raw in
            let id = JsonMaps.str(raw, "id")
            guard !id.isEmpty else { return nil }
            let name = JsonMaps.str(raw, "name")
            let pos = JsonMaps.object(raw, "prices")
            let card = JsonMaps.num(pos, "CARD")
            let cash = JsonMaps.num(pos, "CASH")
            return PosOffer(
                id: id,
                name: name.isEmpty ? "Boleto" : name,
                zone: JsonMaps.optionalStr(raw, "zone"),
                description: nil,
                price: card ?? JsonMaps.num(raw, "basePrice") ?? 0,
                fees: 0,
                currency: currency.isEmpty ? "MXN" : currency,
                remaining: JsonMaps.int(raw, "remainingQuantity"),
                minPerOrder: 1,
                maxPerOrder: 10,
                available: JsonMaps.bool(raw, "isAvailable") ?? true,
                cashPrice: cash == card ? nil : cash
            )
        }
    }

    // MARK: Venta

    /// Cobra. El servidor aparta los lugares y cierra la orden en la misma
    /// petición. En línea cierra la orden y trae el recibo con los códigos; sin red
    /// guarda la venta en la cola y devuelve un recibo marcado como pendiente.
    @MainActor
    func sell(_ request: PosSaleRequest) async throws -> PosSale {
        let clientSaleId = request.clientSaleId
        guard NetworkMonitor.shared.isOnline else {
            return queueSale(request, clientSaleId: clientSaleId, reason: nil)
        }
        // Si la respuesta se perdió, se pregunta otra vez con la misma clave: si ya había entrado, el servidor
        // contesta con esa venta y sus boletos en vez de hacer otra.
        for intento in 1...Self.intentosDeCobro {
            do {
                return try await checkoutOnline(request, clientSaleId: clientSaleId)
            } catch {
                // Solo la caída de red se guarda. Un rechazo del servidor —inventario
                // agotado, sesión cerrada, PIN inválido— se le dice al cajero: encolar
                // algo que la API ya negó sería prometerle una venta que no existe.
                if error.isOffline {
                    if intento == Self.intentosDeCobro || !NetworkMonitor.shared.isOnline {
                        return queueSale(request, clientSaleId: clientSaleId, reason: error.toUserMessage())
                    }
                } else if (error as? ApiError)?.codigo != "SALE_IN_PROGRESS" {
                    throw error
                }
            }
            try? await Task.sleep(nanoseconds: 1_500_000_000)
        }
        return queueSale(request, clientSaleId: clientSaleId, reason: nil)
    }

    private static let intentosDeCobro = 2
    /// Respuestas en las que el servidor sí entendió y dijo que no.
    private static let rechazos: Set<Int> = [400, 403, 404, 409, 422]

    private func checkoutOnline(_ request: PosSaleRequest, clientSaleId: String) async throws -> PosSale {
        let primera = request.lineas[0]
        let response = try await TaquillaApi.checkout(
            CheckoutRequest(
                terminalId: request.terminalId,
                sessionId: request.sessionId,
                checkoutData: CheckoutData(
                    eventId: request.eventId,
                    offerId: primera.offer.id,
                    quantity: primera.quantity,
                    items: request.lineas.count > 1 ? request.lineas.map { CheckoutItem(offerId: $0.offer.id, quantity: $0.quantity) } : nil,
                    paymentMethod: request.paymentMethod,
                    expectedTotal: request.paymentMethod == PosPayment.comp ? nil : (request.total * 100).rounded() / 100,
                    clientSaleId: clientSaleId,
                    buyerName: nonBlank(request.buyerName),
                    buyerEmail: nonBlank(request.buyerEmail),
                    buyerPhone: nonBlank(request.buyerPhone),
                    cardLast4: nonBlank(request.cardLast4),
                    cardAuthCode: nonBlank(request.cardAuthCode),
                    isComp: request.paymentMethod == PosPayment.comp ? true : nil,
                    compReason: nonBlank(request.compReason),
                    managerPin: nonBlank(request.managerPin)
                )
            ),
            idempotencyKey: clientSaleId
        )
        let orderId = nonBlank(response.orderId)
        var receipt: Receipt?
        if let orderId {
            receipt = try? await TaquillaApi.receipt(orderId: orderId, terminalId: request.terminalId)
        }
        let total = response.total ?? receipt?.total ?? request.total
        return PosSale(
            orderId: orderId,
            localizador: receipt?.localizador ?? response.publicId,
            receiptNumber: receipt?.receiptNumber,
            lineas: request.lineas,
            subtotal: receipt?.subtotal ?? request.subtotal,
            fees: receipt?.fees ?? request.feesTotal,
            total: total,
            paymentMethod: request.paymentMethod,
            tendered: request.tendered,
            change: request.tendered.map { max($0 - total, 0) },
            buyerName: nonBlank(request.buyerName) ?? receipt?.buyerName,
            tickets: (receipt?.ticketCodes ?? []).compactMap { ticket in
                guard let code = nonBlank(ticket.barcode) else { return nil }
                return PosTicket(code: code, seatInfo: ticket.seatInfo)
            },
            pending: false,
            pendingReference: nil,
            issuedAt: Date()
        )
    }

    @MainActor
    private func queueSale(_ request: PosSaleRequest, clientSaleId: String, reason: String?) -> PosSale {
        let payload: JsonObject = [
            "sessionId": .string(request.sessionId),
            "clientSaleId": .string(clientSaleId),
            "checkoutData": .object(buildCheckoutData(request, clientSaleId: clientSaleId))
        ]
        OfflineQueue.shared.enqueue(
            QueuedOp(
                kind: queueKindCheckout,
                eventId: request.eventId,
                payloadJson: encodeJson(payload),
                idempotencyKey: clientSaleId,
                lastError: reason,
                label: request.lineas.map { "\($0.quantity) × \($0.offer.label)" }.joined(separator: " + "),
                total: request.paymentMethod == PosPayment.comp ? 0 : request.total
            )
        )
        publishStatus(.offline, lastError: reason)
        return PosSale(
            orderId: nil,
            localizador: nil,
            receiptNumber: nil,
            lineas: request.lineas,
            subtotal: request.subtotal,
            fees: request.feesTotal,
            total: request.total,
            paymentMethod: request.paymentMethod,
            tendered: request.tendered,
            change: request.change,
            buyerName: nonBlank(request.buyerName),
            tickets: [],
            pending: true,
            pendingReference: String(clientSaleId.prefix(8)).uppercased(),
            issuedAt: Date()
        )
    }

    private func buildCheckoutData(_ request: PosSaleRequest, clientSaleId: String) -> JsonObject {
        let primera = request.lineas[0]
        var data: JsonObject = [
            "eventId": .string(request.eventId),
            "offerId": .string(primera.offer.id),
            "quantity": .number(Double(primera.quantity)),
            "paymentMethod": .string(request.paymentMethod),
            "clientSaleId": .string(clientSaleId)
        ]
        if request.lineas.count > 1 {
            data["items"] = .array(request.lineas.map { .object(["offerId": .string($0.offer.id), "quantity": .number(Double($0.quantity))]) })
        }
        if let value = nonBlank(request.buyerName) { data["buyerName"] = .string(value) }
        if let value = nonBlank(request.buyerEmail) { data["buyerEmail"] = .string(value) }
        if let value = nonBlank(request.buyerPhone) { data["buyerPhone"] = .string(value) }
        if let value = nonBlank(request.cardLast4) { data["cardLast4"] = .string(value) }
        if let value = nonBlank(request.cardAuthCode) { data["cardAuthCode"] = .string(value) }
        if let value = nonBlank(request.managerPin) { data["managerPin"] = .string(value) }
        if let value = nonBlank(request.compReason) { data["compReason"] = .string(value) }
        if request.paymentMethod == PosPayment.comp { data["isComp"] = .bool(true) }
        return data
    }

    // MARK: Cola

    func pendingSales() -> [PosPendingSale] {
        OfflineQueue.shared.load()
            .filter { $0.kind == queueKindCheckout }
            .map { op in
                PosPendingSale(
                    id: op.id,
                    reference: String(op.idempotencyKey.prefix(8)).uppercased(),
                    createdAt: Date(timeIntervalSince1970: op.createdAt / 1000),
                    attempts: op.attempts,
                    lastError: op.lastError,
                    rejected: op.rejected,
                    label: op.label,
                    total: op.total
                )
            }
    }

    /// Solo cuando el cajero ya resolvió con el cliente una venta que el servidor no aceptó.
    func descartar(id: String) { OfflineQueue.shared.remove(ids: [id]) }

    /// Reenvía las ventas guardadas, de una en una: la respuesta de la API dice
    /// cuántas entraron pero no cuáles, y una venta no se borra de la cola sin
    /// saber que quedó registrada. Las rechazadas solo se repiten si alguien lo pide (`forzar`).
    @MainActor
    func flushPending(terminalId: String, forzar: Bool) async -> PosSyncOutcome {
        let queued = OfflineQueue.shared.load().filter { $0.kind == queueKindCheckout && (forzar || !$0.rejected) }
        guard !queued.isEmpty else {
            publishStatus(.synced, lastSyncAt: Date().timeIntervalSince1970 * 1000)
            return PosSyncOutcome(sent: 0, failed: 0, lastError: nil)
        }
        publishStatus(.syncing)
        var sent = 0
        var failed = 0
        var lastError: String?
        var registradas: [PosVentaRegistrada] = []

        for op in queued {
            let transaction = JsonMaps.toObject(Data(op.payloadJson.utf8))
            if transaction.isEmpty {
                OfflineQueue.shared.remove(ids: [op.id])
                continue
            }
            do {
                let body = try await TaquillaApi.syncOffline(
                    terminalId: terminalId,
                    body: ["transactions": .array([.object(transaction)])]
                )
                if (JsonMaps.int(body, "synced") ?? 0) >= 1 {
                    OfflineQueue.shared.remove(ids: [op.id])
                    sent += 1
                    if let orden = JsonMaps.list(body, "orders").first, let id = JsonMaps.optionalStr(orden, "orderId") {
                        registradas.append(PosVentaRegistrada(orderId: id, folio: JsonMaps.str(orden, "publicId"), label: op.label))
                    }
                } else {
                    let motivo = firstError(body) ?? ""
                    // Otro envío de la misma venta sigue en camino: no es un rechazo, se vuelve a preguntar.
                    let enCurso = motivo.contains("already in progress") || motivo.contains("Duplicate sale claim")
                    let legible = motivo.isEmpty ? nil : ApiError.legible(motivo)
                    let message = enCurso ? "Todavía se está registrando."
                        : motivo == "Active session required" ? "El turno en que se cobró ya está cerrado." : legible ?? "El sistema no la aceptó."
                    lastError = message
                    failed += 1
                    keep(op, error: message, rejected: !enCurso)
                }
            } catch {
                let message = error.toUserMessage(fallback: "No se pudo sincronizar la venta.")
                lastError = message
                failed += 1
                keep(op, error: message, rejected: (error as? ApiError)?.httpCode.map(Self.rechazos.contains) ?? false)
                // Sin red no tiene sentido seguir gastando intentos.
                if error.isOffline { break }
            }
        }

        publishStatus(
            failed > 0 ? .offline : .synced,
            lastSyncAt: Date().timeIntervalSince1970 * 1000,
            lastError: lastError
        )
        return PosSyncOutcome(sent: sent, failed: failed, lastError: lastError, registradas: registradas)
    }

    private func keep(_ op: QueuedOp, error: String, rejected: Bool) {
        OfflineQueue.shared.upsert(
            QueuedOp(
                id: op.id,
                kind: op.kind,
                eventId: op.eventId,
                payloadJson: op.payloadJson,
                idempotencyKey: op.idempotencyKey,
                createdAt: op.createdAt,
                attempts: op.attempts + 1,
                lastAttemptAt: Date().timeIntervalSince1970 * 1000,
                lastError: error,
                rejected: rejected,
                label: op.label,
                total: op.total
            )
        )
    }

    private func firstError(_ body: JsonObject) -> String? {
        guard let list = body["errors"]?.arrayValue else { return nil }
        for entry in list {
            if let text = entry.stringValue, !text.isEmpty { return text }
            if let object = entry.objectValue, let message = JsonMaps.optionalStr(object, "message", "error") {
                return message
            }
        }
        return nil
    }

    @MainActor
    func publishStatus(_ state: SyncState, lastSyncAt: Double? = nil, lastError: String? = nil) {
        let pending = OfflineQueue.shared.pendingCount
        SyncStatusBus.shared.update { current in
            var next = current
            next.state = state
            next.pending = pending
            next.lastSyncAt = lastSyncAt ?? current.lastSyncAt
            next.lastError = lastError
            return next
        }
    }

    // MARK: Will call

    func willCall(query: String, organizationId: String?) async throws -> [PosWillCallOrder] {
        try await TaquillaApi.willCallLookup(
            WillCallLookupRequest(q: query, organizationId: organizationId)
        ).compactMap { row in
            let orderId = JsonMaps.str(row, "orderId", "id")
            guard !orderId.isEmpty else { return nil }
            return PosWillCallOrder(
                orderId: orderId,
                publicId: JsonMaps.optionalStr(row, "publicId"),
                buyerName: JsonMaps.optionalStr(row, "buyerName"),
                buyerEmail: JsonMaps.optionalStr(row, "buyerEmail"),
                total: JsonMaps.num(row, "total"),
                eventTitle: JsonMaps.optionalStr(row, "eventTitle"),
                eventStartsAt: JsonMaps.optionalStr(row, "eventStartsAt"),
                channel: JsonMaps.optionalStr(row, "channel"),
                pickedUpAt: JsonMaps.optionalStr(row, "pickedUpAt"),
                tickets: JsonMaps.list(row, "tickets").compactMap { ticket in
                    let code = JsonMaps.str(ticket, "code")
                    guard !code.isEmpty else { return nil }
                    return PosWillCallTicket(
                        code: code,
                        status: JsonMaps.optionalStr(ticket, "status"),
                        seatInfo: JsonMaps.optionalStr(ticket, "seatInfo")
                    )
                },
                orderStatus: JsonMaps.optionalStr(row, "orderStatus"),
                paymentMethod: JsonMaps.optionalStr(row, "paymentMethod"),
                cardLast4: JsonMaps.optionalStr(row, "cardLast4"),
                cardAuthCode: JsonMaps.optionalStr(row, "cardAuthCode")
            )
        }
    }

    func fulfillWillCall(orderId: String, cashierId: String, terminalId: String) async throws -> PosEntrega {
        let body = try await TaquillaApi.willCallFulfill(
            WillCallFulfillRequest(orderId: orderId, cashierId: cashierId, terminalId: terminalId)
        )
        return PosEntrega(pickedUpAt: JsonMaps.optionalStr(body, "pickedUpAt"), yaEntregada: JsonMaps.bool(body, "idempotent") ?? false)
    }

    /// Devuelve todo y cancela los boletos. Solo ventas del turno abierto, con PIN de gerente.
    func anular(orderId: String, sessionId: String, cashierId: String, managerPin: String) async throws {
        do {
            try await TaquillaApi.voidOrder(VoidRequest(
                orderId: orderId, sessionId: sessionId, cashierId: cashierId,
                reason: "Anulación desde taquilla", managerPin: managerPin
            ))
        } catch let error as ApiError {
            guard case .http(let code, let body) = error, code != 401 else { throw error }
            throw PosContractError(message: motivoDeNoAnular(ApiError.parseServerErrorBody(body).flatMap(ApiError.legible)))
        }
    }

    /// Lectura del código impreso en el recibo.
    ///
    /// Se manda `{terminalId, barcode}`, que es lo que espera la ruta y lo que
    /// usa Android.
    func scan(terminalId: String, barcode: String) async throws -> PosScanResult {
        let data = try await ApiClient.shared.post(
            "taquilla/scan",
            body: ["terminalId": AnyJSON.string(terminalId), "barcode": AnyJSON.string(barcode)] as JsonObject,
            headers: ["X-Channel": "TAQUILLA"]
        )
        let body = JsonMaps.toObject(data)
        return PosScanResult(
            valid: JsonMaps.bool(body, "valid") ?? false,
            status: JsonMaps.optionalStr(body, "status"),
            orderId: JsonMaps.optionalStr(body, "orderId"),
            publicId: JsonMaps.optionalStr(body, "publicId"),
            eventTitle: JsonMaps.optionalStr(body, "eventTitle"),
            seatInfo: JsonMaps.optionalStr(body, "seatInfo"),
            total: JsonMaps.num(body, "total"),
            paymentMethod: JsonMaps.optionalStr(body, "paymentMethod"),
            channel: JsonMaps.optionalStr(body, "channel"),
            pickedUpAt: JsonMaps.optionalStr(body, "pickedUpAt"),
            boletos: JsonMaps.list(body, "tickets").count,
            buyerName: JsonMaps.optionalStr(body, "buyerName"),
            orderStatus: JsonMaps.optionalStr(body, "orderStatus"),
            cardLast4: JsonMaps.optionalStr(body, "cardLast4"),
            cardAuthCode: JsonMaps.optionalStr(body, "cardAuthCode")
        )
    }

    func receipt(orderId: String, terminalId: String?) async throws -> Receipt {
        try await TaquillaApi.receipt(orderId: orderId, terminalId: terminalId)
    }

    // MARK: Impresión

    /// Documento de una venta recién cobrada.
    func receiptDoc(sale: PosSale, context: PosPrintContext, issuedAt: String) -> ReceiptDoc {
        ReceiptDoc(
            brandName: context.brandName,
            eventTitle: context.eventTitle,
            eventDate: context.eventDate,
            venue: context.venue,
            receiptNumber: sale.receiptNumber,
            localizador: sale.localizador,
            terminalName: context.terminalName,
            cashierName: context.cashierName,
            issuedAt: issuedAt,
            lines: sale.lineas.map { linea in
                ReceiptLineDoc(
                    quantity: linea.quantity,
                    label: linea.offer.label,
                    unitAmount: linea.offer.unitTotal,
                    amount: sale.lineas.count == 1 ? sale.total : linea.total
                )
            },
            subtotal: sale.subtotal,
            fees: sale.fees,
            total: sale.total,
            paymentLabel: PosPayment.label(sale.paymentMethod),
            tendered: sale.tendered,
            change: sale.change,
            buyerName: sale.buyerName,
            tickets: sale.tickets.map { ReceiptTicketDoc(code: $0.code, seatInfo: $0.seatInfo) },
            pending: sale.pending,
            pendingReference: sale.pendingReference,
            footer: nil
        )
    }

    /// Documento de una reimpresión: los datos salen del recibo del servidor.
    func receiptDoc(receipt: Receipt, context: PosPrintContext, issuedAt: String) -> ReceiptDoc {
        ReceiptDoc(
            brandName: context.brandName,
            eventTitle: nonBlank(receipt.eventName) ?? context.eventTitle,
            eventDate: EbtFormat.eventDate(receipt.eventStartsAt, en: receipt.eventTimezone) ?? context.eventDate,
            venue: nonBlank(receipt.venueLabel) ?? context.venue,
            receiptNumber: receipt.receiptNumber,
            localizador: receipt.localizador,
            terminalName: context.terminalName,
            cashierName: context.cashierName,
            issuedAt: issuedAt,
            lines: [],
            subtotal: receipt.subtotal,
            fees: receipt.fees,
            total: receipt.total,
            paymentLabel: PosPayment.label(receipt.paymentMethod),
            tendered: nil,
            change: nil,
            buyerName: receipt.buyerName,
            tickets: (receipt.ticketCodes ?? []).compactMap { ticket in
                guard let code = nonBlank(ticket.barcode) else { return nil }
                return ReceiptTicketDoc(code: code, seatInfo: ticket.seatInfo)
            },
            pending: false,
            pendingReference: nil,
            footer: "Reimpresión"
        )
    }

    // MARK: Utilidades

    private func nonBlank(_ value: String?) -> String? {
        let clean = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return clean.isEmpty ? nil : clean
    }

    private func encodeJson(_ object: JsonObject) -> String {
        guard let data = try? JSONEncoder().encode(object),
              let text = String(data: data, encoding: .utf8) else {
            return "{}"
        }
        return text
    }
}
