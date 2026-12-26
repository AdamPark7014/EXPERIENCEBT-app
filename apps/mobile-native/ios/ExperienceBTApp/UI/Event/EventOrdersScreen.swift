import SwiftUI

/*
 * Órdenes del evento.
 *
 * `GET /admin/orders` pagina por cursor pero es de TODA la organización: no
 * acepta `eventId` (la API rechaza cualquier query que no declare). El filtro
 * por evento se hace aquí contra `event.slug`, que sí viene en cada fila, y la
 * pantalla dice cuántas órdenes de la organización tuvo que revisar para que el
 * conteo no parezca magia.
 */

private let ordersPageSize = 60
private let ordersMaxPagesPerRequest = 5
private let ordersMinRowsPerRequest = 12

struct OrderRowUi: Identifiable, Equatable, Sendable {
    let id: String
    let publicId: String
    let status: String
    let channel: String
    let total: Double?
    let currency: String
    let buyerName: String
    let buyerEmail: String
    let createdAt: String
    let tickets: Int?

    init(_ row: JsonObject) {
        id = JsonMaps.str(row, "id")
        publicId = JsonMaps.str(row, "publicId", "id")
        status = JsonMaps.str(row, "status")
        channel = JsonMaps.str(row, "channel")
        total = JsonMaps.num(row, "totalAmount", "total")
        let rawCurrency = JsonMaps.str(row, "currency")
        currency = rawCurrency.isEmpty ? "MXN" : rawCurrency
        buyerName = JsonMaps.str(row, "buyerName")
        buyerEmail = JsonMaps.str(row, "buyerEmail")
        createdAt = JsonMaps.str(row, "createdAt")
        tickets = JsonMaps.int(row, "ticketsCount")
    }
}

struct OrdersUiState: Equatable, Sendable {
    var load = LoadState()
    var rows: [OrderRowUi] = []
    var cursor: String?
    var endReached = false
    var loadingMore = false
    var moreError: String?
    var scanned = 0
}

final class EventOrdersViewModel: ObservableObject {

    @Published private(set) var state = OrdersUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventSlug: String, organizationId: String) async {
        guard bound != eventSlug else { return }
        bound = eventSlug
        await reload(eventSlug: eventSlug, organizationId: organizationId)
    }

    @MainActor
    func reload(eventSlug: String, organizationId: String) async {
        state = OrdersUiState(load: LoadState(loading: true))
        await fetch(eventSlug: eventSlug, organizationId: organizationId, reset: true)
    }

    @MainActor
    func refresh(eventSlug: String, organizationId: String) async {
        state.load.refreshing = true
        state.moreError = nil
        await fetch(eventSlug: eventSlug, organizationId: organizationId, reset: true)
    }

    @MainActor
    func loadMore(eventSlug: String, organizationId: String) async {
        guard !state.loadingMore, !state.endReached else { return }
        state.loadingMore = true
        state.moreError = nil
        await fetch(eventSlug: eventSlug, organizationId: organizationId, reset: false)
    }

    @MainActor
    private func fetch(eventSlug: String, organizationId: String, reset: Bool) async {
        var cursor = reset ? nil : state.cursor
        var scanned = reset ? 0 : state.scanned
        var end = false
        var pages = 0
        var accumulated: [OrderRowUi] = []

        do {
            while pages < ordersMaxPagesPerRequest && !end && accumulated.count < ordersMinRowsPerRequest {
                let raw = try await repository.orders(
                    organizationId: organizationId,
                    cursor: cursor,
                    limit: ordersPageSize
                )
                pages += 1
                scanned += raw.count
                if raw.count < ordersPageSize { end = true }
                let last = raw.last.map { JsonMaps.str($0, "id") } ?? ""
                cursor = last.isEmpty ? nil : last
                if cursor == nil { end = true }
                accumulated += raw
                    .filter { JsonMaps.str(JsonMaps.object($0, "event"), "slug") == eventSlug }
                    .map(OrderRowUi.init)
            }
            state.load = .idle
            state.loadingMore = false
            state.rows = reset ? accumulated : state.rows + accumulated
            state.cursor = cursor
            state.endReached = end
            state.scanned = scanned
        } catch {
            if reset {
                state.load = LoadState(error)
                state.loadingMore = false
            } else {
                state.loadingMore = false
                state.moreError = error.toUserMessage()
            }
        }
    }
}

struct EventOrdersScreen: View {

    let event: EventCard
    let onOpenOrder: (String) -> Void

    @StateObject private var viewModel = EventOrdersViewModel()
    @State private var buscar = ""
    @State private var estado: String?

    private var state: OrdersUiState { viewModel.state }

    /// Los estados que hay entre las órdenes cargadas, en el orden en que importan.
    private var estados: [String] {
        let hay = Set(state.rows.map(\.status))
        let orden = ["COMPLETED", "PENDING", "REFUNDED", "FAILED"]
        return orden.filter(hay.contains) + hay.subtracting(orden).sorted()
    }

    private var visibles: [OrderRowUi] {
        let q = buscar.trimmingCharacters(in: .whitespacesAndNewlines)
        return state.rows.filter { r in
            (estado == nil || r.status == estado)
                && (q.isEmpty || [r.buyerName, r.buyerEmail, r.publicId].contains { $0.localizedStandardContains(q) })
        }
    }
    private var organizationId: String { event.organization.id }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: !state.rows.isEmpty,
            what: "las órdenes de este evento",
            onRetry: { Task { await viewModel.reload(eventSlug: event.slug, organizationId: organizationId) } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(eventSlug: event.slug, organizationId: organizationId)
        }
    }

    private var content: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if state.rows.isEmpty {
                    EbtEmpty(
                        "Sin órdenes de este evento",
                        body: "Se revisaron \(EbtFormat.int(state.scanned)) órdenes de \(event.organization.name) y ninguna es de este evento. Puede haber más: sigue buscando.",
                        actionLabel: state.endReached ? "Reintentar" : "Buscar en más páginas",
                        onAction: {
                            Task {
                                if state.endReached {
                                    await viewModel.reload(eventSlug: event.slug, organizationId: organizationId)
                                } else {
                                    await viewModel.loadMore(eventSlug: event.slug, organizationId: organizationId)
                                }
                            }
                        }
                    )
                } else {
                    EbtTextField("Buscar por comprador, correo o folio", text: $buscar, submitLabel: .search)
                        .padding(.horizontal, EbtDimens.gutter)
                    if estados.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: EbtDimens.gapSmall) {
                                EbtFilterChip("Todas", isSelected: estado == nil) { estado = nil }
                                ForEach(estados, id: \.self) { e in
                                    EbtFilterChip(EbtFormat.statusLabel(e), isSelected: estado == e) { estado = e }
                                }
                            }
                            .padding(.horizontal, EbtDimens.gutter)
                        }
                        .padding(.top, EbtDimens.gapSmall)
                    }
                    EbtSectionHeader(
                        visibles.count == 1 ? "1 orden" : "\(EbtFormat.int(visibles.count)) órdenes",
                        // Solo lo cobrado: una pendiente, fallida o reembolsada no es venta.
                        subtitle: EbtFormat.money(
                            visibles.filter { $0.status == "COMPLETED" }.reduce(0.0) { $0 + ($1.total ?? 0) },
                            currency: state.rows.first?.currency ?? "MXN"
                        ) + " en completadas"
                    )
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, 10)

                    ForEach(visibles) { row in
                        EbtRow(
                            title: buyerLine(row),
                            subtitle: [row.publicId.isEmpty ? row.id : row.publicId, channelLabel(row.channel)].joinedNonEmpty(),
                            meta: EbtFormat.eventDate(row.createdAt),
                            action: { onOpenOrder(row.id) }
                        ) {
                            VStack(alignment: .trailing, spacing: 5) {
                                Text(EbtFormat.money(row.total, currency: row.currency))
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(EbtColors.paper)
                                EbtChip(EbtFormat.statusLabel(row.status), tone: EbtFormat.statusTone(row.status))
                            }
                        }
                        EbtRowDivider()
                    }
                    if visibles.isEmpty {
                        Text(state.endReached ? "Ninguna orden coincide." : "Ninguna de las órdenes cargadas coincide. Carga más para seguir buscando.")
                            .font(.subheadline)
                            .foregroundStyle(EbtColors.muted)
                            .padding(EbtDimens.gutter)
                    }
                }

                if let moreError = state.moreError {
                    ConsoleNote(moreError, tone: .danger)
                        .padding(.horizontal, EbtDimens.gutter)
                }

                if !state.endReached {
                    EbtSecondaryButton(
                        state.loadingMore ? "Buscando…" : "Cargar más",
                        isEnabled: !state.loadingMore
                    ) {
                        Task { await viewModel.loadMore(eventSlug: event.slug, organizationId: organizationId) }
                    }
                    .padding(EbtDimens.gutter)
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.refresh(eventSlug: event.slug, organizationId: organizationId) }
    }

    private func buyerLine(_ row: OrderRowUi) -> String {
        [row.buyerName, row.buyerEmail].first { !$0.isEmpty } ?? "Sin datos del comprador"
    }
}

// MARK: - Detalle

struct OrderDetailUiState: Equatable, Sendable {
    var load = LoadState()
    var order: JsonObject?
    var working = false
    var actionError: String?
}

final class EventOrderDetailViewModel: ObservableObject {

    @Published private(set) var state = OrderDetailUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(orderId: String, organizationId: String) async {
        guard bound != orderId else { return }
        bound = orderId
        await load(orderId: orderId, organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(orderId: String, organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            state.order = try await repository.order(orderId: orderId, organizationId: organizationId)
            state.load = .idle
        } catch {
            state.load = LoadState(error)
        }
    }

    /// - Returns: `true` si el reembolso quedó solicitado.
    @MainActor
    func refund(orderId: String, reason: String, notes: String?, organizationId: String) async -> Bool {
        state.working = true
        state.actionError = nil
        do {
            try await repository.refund(orderId: orderId, reason: reason, notes: notes, organizationId: organizationId)
            state.working = false
            await load(orderId: orderId, organizationId: organizationId, initial: false)
            return true
        } catch {
            state.working = false
            state.actionError = error.toUserMessage()
            return false
        }
    }

    func clearActionError() {
        state.actionError = nil
    }
}

struct EventOrderDetailScreen: View {

    let event: EventCard
    let orderId: String

    @StateObject private var viewModel = EventOrderDetailViewModel()
    @State private var showRefund = false

    private var state: OrderDetailUiState { viewModel.state }
    private var order: JsonObject { state.order ?? [:] }
    private var canRefund: Bool { event.can("payment:refund") }

    private var currency: String {
        let raw = JsonMaps.str(order, "currency")
        return raw.isEmpty ? "MXN" : raw
    }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.order != nil,
            what: "esta orden",
            onRetry: { Task { await viewModel.load(orderId: orderId, organizationId: event.organization.id, initial: false) } }
        ) {
            content
        }
        .task(id: orderId) { await viewModel.bind(orderId: orderId, organizationId: event.organization.id) }
        .sheet(isPresented: $showRefund) {
            RefundSheet(
                working: state.working,
                error: state.actionError,
                onDismiss: {
                    showRefund = false
                    viewModel.clearActionError()
                },
                onConfirm: { reason, notes in
                    Task {
                        if await viewModel.refund(orderId: orderId, reason: reason, notes: notes, organizationId: event.organization.id) {
                            showRefund = false
                        }
                    }
                }
            )
        }
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                headerCard
                buyerCard
                amountsCard
                paymentCard
                itemsSection
                refundsSection
                fraudSection
                actionsSection
                ConsoleNote("Reenviar el correo, cambiar el correo del comprador o cancelar la orden no están disponibles desde la app.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(orderId: orderId, organizationId: event.organization.id, initial: false) }
    }

    private var headerCard: some View {
        let status = JsonMaps.str(order, "status")
        let publicId = JsonMaps.str(order, "publicId", "id")
        let eventTitle = JsonMaps.str(JsonMaps.object(order, "event"), "title")
        return EbtCard {
            EbtSectionHeader(
                publicId.isEmpty ? orderId : publicId,
                subtitle: eventTitle.isEmpty ? event.title : eventTitle
            ) {
                EbtChip(EbtFormat.statusLabel(status), tone: EbtFormat.statusTone(status))
            }
            DataRow("Total", EbtFormat.money(JsonMaps.num(order, "totalAmount"), currency: currency))
            DataRow("Canal", channelLabel(JsonMaps.str(order, "channel")))
            DataRow("Creada", EbtFormat.eventDate(JsonMaps.optionalStr(order, "createdAt")) ?? "—")
            if let completed = EbtFormat.eventDate(JsonMaps.optionalStr(order, "completedAt")) {
                DataRow("Completada", completed)
            }
            if let refunded = EbtFormat.eventDate(JsonMaps.optionalStr(order, "refundedAt")) {
                DataRow("Reembolsada", refunded)
            }
            if let cashier = JsonMaps.optionalStr(order, "cashierName") {
                DataRow("Cajero", cashier)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var buyerCard: some View {
        EbtCard {
            EbtSectionHeader("Comprador")
            DataRow("Nombre", JsonMaps.optionalStr(order, "buyerName") ?? "Sin nombre")
            DataRow("Correo", JsonMaps.optionalStr(order, "buyerEmail") ?? "Sin correo")
            if let phone = JsonMaps.optionalStr(order, "buyerPhone") {
                DataRow("Teléfono", phone)
            }
            if JsonMaps.bool(order, "emailDeliveryBlocked") == true {
                EbtChip("Envío de correo bloqueado", tone: .warning)
                    .padding(.top, EbtDimens.gapSmall)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var amountsCard: some View {
        EbtCard {
            EbtSectionHeader("Importes", subtitle: currency)
            DataRow("Subtotal", EbtFormat.money(JsonMaps.num(order, "subtotal"), currency: currency))
            DataRow("Cargos por servicio", EbtFormat.money(JsonMaps.num(order, "fees"), currency: currency))
            DataRow("Descuento", EbtFormat.money(JsonMaps.num(order, "discountAmount"), currency: currency))
            DataRow("Impuestos", EbtFormat.money(JsonMaps.num(order, "taxAmount"), currency: currency))
            DataRow("Comisión", EbtFormat.money(JsonMaps.num(order, "commissionAmount"), currency: currency))
            EbtDivider().padding(.vertical, 6)
            DataRow("Total", EbtFormat.money(JsonMaps.num(order, "totalAmount"), currency: currency))
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var paymentCard: some View {
        let payment = JsonMaps.object(order, "payment")
        if !payment.isEmpty {
            EbtCard {
                EbtSectionHeader("Pago", subtitle: JsonMaps.optionalStr(payment, "gateway")) {
                    let status = JsonMaps.str(payment, "status")
                    EbtChip(EbtFormat.statusLabel(status), tone: EbtFormat.statusTone(status))
                }
                DataRow(
                    "Método",
                    EbtFormat.paymentMethodLabel(JsonMaps.optionalStr(payment, "method") ?? JsonMaps.optionalStr(order, "paymentMethod"))
                )
                if let card = cardLine(payment) {
                    DataRow("Tarjeta", card)
                }
                DataRow("Importe", EbtFormat.money(JsonMaps.num(payment, "amount"), currency: currency))
                if let processed = EbtFormat.eventDate(JsonMaps.optionalStr(payment, "processedAt")) {
                    DataRow("Procesado", processed)
                }
                if let failure = JsonMaps.optionalStr(payment, "errorMessage") {
                    DataRow("Error del cobro", failure)
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private func cardLine(_ payment: JsonObject) -> String? {
        var parts: [String] = []
        if let brand = JsonMaps.optionalStr(payment, "brand") { parts.append(brand) }
        if let last4 = JsonMaps.optionalStr(payment, "lastFourDigits") { parts.append("•••• \(last4)") }
        return parts.isEmpty ? nil : parts.joined(separator: " ")
    }

    @ViewBuilder
    private var itemsSection: some View {
        let lines = JsonMaps.list(order, "items")
        if !lines.isEmpty {
            let total = lines.reduce(0) { $0 + (JsonMaps.int($1, "quantity") ?? 0) }
            EbtSectionHeader("Boletos", subtitle: "\(total) en la orden")
                .padding(.horizontal, EbtDimens.gutter)
            ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                EbtCard {
                    DataRow("Cantidad", EbtFormat.int(JsonMaps.int(line, "quantity")))
                    DataRow("Precio unitario", EbtFormat.money(JsonMaps.num(line, "unitPrice"), currency: currency))
                    DataRow("Subtotal", EbtFormat.money(JsonMaps.num(line, "subtotal"), currency: currency))
                    ForEach(Array(JsonMaps.list(line, "tickets").enumerated()), id: \.offset) { _, ticket in
                        EbtDivider().padding(.vertical, 6)
                        DataRow(ticketTitle(ticket), ticketSubtitle(ticket))
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        }
    }

    private func ticketTitle(_ ticket: JsonObject) -> String {
        JsonMaps.optionalStr(ticket, "code") ?? "Boleto"
    }

    private func ticketSubtitle(_ ticket: JsonObject) -> String {
        let seat = [
            JsonMaps.optionalStr(ticket, "section"),
            JsonMaps.optionalStr(ticket, "row"),
            JsonMaps.optionalStr(ticket, "seatNumber")
        ].compactMap { $0 }.joined(separator: " · ")
        let parts = [EbtFormat.statusLabel(JsonMaps.str(ticket, "status")), seat].filter { !$0.isEmpty }
        return parts.joined(separator: " · ")
    }

    @ViewBuilder
    private var refundsSection: some View {
        let refunds = JsonMaps.list(order, "refunds")
        if !refunds.isEmpty {
            EbtSectionHeader("Reembolsos", subtitle: "\(refunds.count) registrados")
                .padding(.horizontal, EbtDimens.gutter)
            ForEach(Array(refunds.enumerated()), id: \.offset) { _, refund in
                EbtCard {
                    EbtSectionHeader(
                        EbtFormat.money(JsonMaps.num(refund, "amount"), currency: currency),
                        subtitle: JsonMaps.optionalStr(refund, "reason")
                    ) {
                        let status = JsonMaps.str(refund, "status")
                        EbtChip(EbtFormat.statusLabel(status), tone: EbtFormat.statusTone(status))
                    }
                    if let requested = EbtFormat.eventDate(JsonMaps.optionalStr(refund, "requestedAt")) {
                        DataRow("Solicitado", requested)
                    }
                    if let processed = EbtFormat.eventDate(JsonMaps.optionalStr(refund, "processedAt")) {
                        DataRow("Procesado", processed)
                    }
                    if let by = JsonMaps.optionalStr(refund, "requestedBy") {
                        DataRow("Solicitado por", by)
                    }
                    if let notes = JsonMaps.optionalStr(refund, "notes") {
                        DataRow("Notas", notes)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        }
    }

    @ViewBuilder
    private var fraudSection: some View {
        let flags = JsonMaps.list(order, "fraudFlags")
        if !flags.isEmpty {
            EbtCard {
                EbtSectionHeader("Señales de riesgo", subtitle: "\(flags.count) marcadas")
                ForEach(Array(flags.enumerated()), id: \.offset) { _, flag in
                    DataRow(
                        JsonMaps.optionalStr(flag, "type") ?? "Señal",
                        [JsonMaps.optionalStr(flag, "severity"), JsonMaps.optionalStr(flag, "reason")]
                            .compactMap { $0 }
                            .joined(separator: " · ")
                    )
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    @ViewBuilder
    private var actionsSection: some View {
        if canRefund {
            EbtDangerButton("Solicitar reembolso", isEnabled: !state.working) { showRefund = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Tu cuenta no puede hacer reembolsos en este evento. Pídeselo a quien lo administra.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }
}

private struct RefundSheet: View {

    let working: Bool
    let error: String?
    let onDismiss: () -> Void
    let onConfirm: (String, String?) -> Void

    @State private var reason = ""
    @State private var notes = ""
    @State private var confirming = false

    private var reasonOk: Bool {
        let clean = reason.trimmingCharacters(in: .whitespacesAndNewlines)
        return !clean.isEmpty && clean.count <= 120
    }

    var body: some View {
        if confirming {
            ConsoleFormSheet(
                title: "Confirmar reembolso",
                confirmLabel: "Sí, reembolsar",
                working: working,
                onConfirm: {
                    let clean = notes.trimmingCharacters(in: .whitespacesAndNewlines)
                    onConfirm(reason.trimmingCharacters(in: .whitespacesAndNewlines), clean.isEmpty ? nil : clean)
                },
                onDismiss: { if !working { confirming = false } }
            ) {
                Text("Se solicita el reembolso completo de la orden a la pasarela. La operación queda en la auditoría y no se puede deshacer desde la app.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        } else {
            ConsoleFormSheet(
                title: "Solicitar reembolso",
                confirmLabel: "Continuar",
                isConfirmEnabled: reasonOk,
                working: working,
                onConfirm: { confirming = true },
                onDismiss: onDismiss
            ) {
                EbtTextField(
                    "Motivo",
                    text: Binding(get: { reason }, set: { reason = String($0.prefix(120)) }),
                    hint: "Obligatorio, máximo 120 caracteres"
                )
                EbtTextField(
                    "Notas (opcional)",
                    text: Binding(get: { notes }, set: { notes = String($0.prefix(500)) }),
                    submitLabel: .done
                )
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        }
    }
}
