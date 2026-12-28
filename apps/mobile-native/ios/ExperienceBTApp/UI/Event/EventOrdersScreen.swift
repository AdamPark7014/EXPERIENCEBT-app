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

struct OrdersUiState: Equatable, Sendable {
    var load = LoadState()
    var rows: [OrderRowView] = []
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
        var accumulated: [OrderRowView] = []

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
                    .compactMap(OrderRowView.init)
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

    private var state: OrdersUiState { viewModel.state }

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

    @ViewBuilder
    private var content: some View {
        if state.rows.isEmpty {
            ScrollView {
                EbtEmpty(
                    "Sin órdenes de este evento",
                    body: state.endReached
                        ? "Aquí verás cada compra en cuanto llegue."
                        : "Se revisaron \(EbtFormat.int(state.scanned)) órdenes de \(event.organization.name) y ninguna es de este evento. Puede haber más.",
                    actionLabel: state.endReached ? "Recargar" : state.loadingMore ? "Buscando…" : "Seguir buscando",
                    onAction: { Task { await seguir() } }
                )
                if let moreError = state.moreError {
                    ConsoleNote(moreError, tone: .danger).padding(.horizontal, EbtDimens.gutter)
                }
            }
            .refreshable { await viewModel.refresh(eventSlug: event.slug, organizationId: organizationId) }
        } else {
            ListaOrdenes(
                filas: state.rows,
                hayMas: !state.endReached,
                fotos: [event.id: event.image],
                conEvento: false,
                abrir: onOpenOrder
            ) {
                PlatformMoreFooter(hasMore: !state.endReached, loading: state.loadingMore, error: state.moreError) { Task { await seguir() } }
            }
            .refreshable { await viewModel.refresh(eventSlug: event.slug, organizationId: organizationId) }
        }
    }

    private func seguir() async {
        if state.endReached {
            await viewModel.reload(eventSlug: event.slug, organizationId: organizationId)
        } else {
            await viewModel.loadMore(eventSlug: event.slug, organizationId: organizationId)
        }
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
                CabeceraOrden(
                    foto: event.image,
                    evento: JsonMaps.optionalStr(JsonMaps.object(order, "event"), "title") ?? event.title,
                    folio: JsonMaps.optionalStr(order, "publicId") ?? orderId,
                    status: JsonMaps.str(order, "status"),
                    createdAt: JsonMaps.optionalStr(order, "createdAt"),
                    total: EbtFormat.money(JsonMaps.num(order, "totalAmount"), currency: currency)
                )
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
                buyerCard
                itemsSection
                paymentCard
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
            EbtSectionHeader("Desglose")
            DataRow("Subtotal", EbtFormat.money(JsonMaps.num(order, "subtotal"), currency: currency))
            // Un importe en cero no dice nada en un recibo.
            importe("Cargos por servicio", "fees")
            importe("Descuento", "discountAmount", signo: "−")
            importe("Impuestos", "taxAmount")
            EbtDivider().padding(.vertical, 6)
            HStack(alignment: .firstTextBaseline) {
                Text("Total").font(.headline)
                Spacer(minLength: EbtDimens.gapSmall)
                Text(EbtFormat.money(JsonMaps.num(order, "totalAmount"), currency: currency)).font(EbtTipo.cifra)
            }
            .foregroundStyle(EbtColors.paper)
            .accessibilityElement(children: .combine)
            importe("Comisión de ExperienceBT", "commissionAmount")
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private func importe(_ nombre: String, _ clave: String, signo: String = "") -> some View {
        if let monto = JsonMaps.num(order, clave), monto != 0 {
            DataRow(nombre, signo + EbtFormat.money(monto, currency: currency))
        }
    }

    @ViewBuilder
    private func fecha(_ nombre: String, _ clave: String) -> some View {
        if let cuando = EbtFormat.eventDate(JsonMaps.optionalStr(order, clave)) { DataRow(nombre, cuando) }
    }

    private var paymentCard: some View {
        let payment = JsonMaps.object(order, "payment")
        return EbtCard {
            EbtSectionHeader("Pago", subtitle: JsonMaps.optionalStr(payment, "gateway"))
            if let status = JsonMaps.optionalStr(payment, "status") { DataRow("Estado", EbtFormat.statusLabel(status)) }
            DataRow("Canal", channelLabel(JsonMaps.str(order, "channel")))
            if let metodo = JsonMaps.optionalStr(payment, "method") ?? JsonMaps.optionalStr(order, "paymentMethod") {
                DataRow("Método", EbtFormat.paymentMethodLabel(metodo))
            }
            if let card = cardLine(payment) { DataRow("Tarjeta", card) }
            if let cashier = JsonMaps.optionalStr(order, "cashierName") { DataRow("Cajero", cashier) }
            fecha("Creada", "createdAt")
            fecha("Completada", "completedAt")
            fecha("Reembolsada", "refundedAt")
            if let failure = JsonMaps.optionalStr(payment, "errorMessage") {
                Text(failure).font(.footnote).foregroundStyle(EbtColors.danger)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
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
            EbtCard {
                EbtSectionHeader(total == 1 ? "1 boleto" : "\(EbtFormat.int(total)) boletos")
                ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                    renglonBoletos(line)
                    ForEach(Array(JsonMaps.list(line, "tickets").enumerated()), id: \.offset) { _, ticket in
                        DataRow(ticketTitle(ticket), ticketSubtitle(ticket))
                    }
                }
                EbtDivider().padding(.vertical, 6)
                // Se lee como un recibo: lo que suma arriba y el total al final. Un cargo en cero no se menciona.
                importe("Cargos por servicio", "fees")
                importe("Descuento", "discountAmount", signo: "−")
                importe("Impuestos", "taxAmount")
                HStack(alignment: .firstTextBaseline) {
                    Text("Total").font(.headline)
                    Spacer(minLength: EbtDimens.gapSmall)
                    Text(EbtFormat.money(JsonMaps.num(order, "totalAmount"), currency: currency)).font(EbtTipo.cifra)
                }
                .foregroundStyle(EbtColors.paper)
                .padding(.top, 2)
                .accessibilityElement(children: .combine)
                importe("Comisión de ExperienceBT", "commissionAmount")
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        } else {
            amountsCard
        }
    }

    /// «2 × $120.00» y lo que suman.
    private func renglonBoletos(_ line: JsonObject) -> some View {
        let precio = EbtFormat.money(JsonMaps.num(line, "unitPrice"), currency: currency)
        let nombre = JsonMaps.optionalStr(line, "offerName") ?? JsonMaps.optionalStr(JsonMaps.object(line, "offer"), "name")
            ?? JsonMaps.list(line, "tickets").first.flatMap { JsonMaps.optionalStr($0, "section") }
        return HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(nombre ?? "Entrada").font(.body.weight(.semibold))
                Text("\(EbtFormat.int(JsonMaps.int(line, "quantity"))) × \(precio)").font(.footnote).foregroundStyle(EbtColors.muted)
            }
            Spacer(minLength: EbtDimens.gapSmall)
            Text(EbtFormat.money(JsonMaps.num(line, "subtotal"), currency: currency)).font(.body.weight(.semibold))
        }
        .foregroundStyle(EbtColors.paper)
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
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
            EbtHoja(
                titulo: "Confirmar reembolso",
                accion: "Sí, reembolsar",
                cargando: working,
                onAccion: {
                    let clean = notes.trimmingCharacters(in: .whitespacesAndNewlines)
                    onConfirm(reason.trimmingCharacters(in: .whitespacesAndNewlines), clean.isEmpty ? nil : clean)
                },
                onCerrar: { if !working { confirming = false } }
            ) {
                Text("Se solicita el reembolso completo de la orden a la pasarela. La operación queda en la auditoría y no se puede deshacer desde la app.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                if let error {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        } else {
            EbtHoja(
                titulo: "Solicitar reembolso",
                accion: "Continuar",
                activa: reasonOk,
                cargando: working,
                onAccion: { confirming = true },
                onCerrar: onDismiss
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
                        .font(.footnote)
                        .foregroundStyle(EbtColors.danger)
                }
            }
        }
    }
}
