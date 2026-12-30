import SwiftUI

private let ordersPageSize = 60

struct OrdersUiState: Equatable, Sendable {
    var load = LoadState()
    var rows: [OrderRowView] = []
    var cursor: String?
    var hasMore = false
    var loadingMore = false
    var moreError: String?
}

/// Las órdenes de un evento: las filtra el servidor, así una página trae las suyas aunque el cliente tenga otros eventos.
final class EventOrdersViewModel: ObservableObject {

    @Published private(set) var state = OrdersUiState()

    private let repository = PlatformRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String, organizationId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        state = Memoria.shared.leer("ordenes:\(eventId)") ?? OrdersUiState(load: LoadState(loading: true))
        await fetch(eventId: eventId, organizationId: organizationId, cursor: nil)
    }

    @MainActor
    func reload(eventId: String, organizationId: String) async {
        state = OrdersUiState(load: LoadState(loading: true))
        await fetch(eventId: eventId, organizationId: organizationId, cursor: nil)
    }

    @MainActor
    func refresh(eventId: String, organizationId: String) async {
        state.load.refreshing = true
        state.moreError = nil
        await fetch(eventId: eventId, organizationId: organizationId, cursor: nil)
    }

    @MainActor
    func loadMore(eventId: String, organizationId: String) async {
        guard !state.loadingMore, state.hasMore, let cursor = state.cursor else { return }
        state.loadingMore = true
        state.moreError = nil
        await fetch(eventId: eventId, organizationId: organizationId, cursor: cursor)
    }

    func buscar(eventId: String, organizationId: String, texto: String) async throws -> [OrderRowView] {
        try await repository.orders(organizationId: organizationId, cursor: nil, limit: ordersPageSize, eventId: eventId, q: texto).rows
    }

    @MainActor
    private func fetch(eventId: String, organizationId: String, cursor: String?) async {
        do {
            let pagina = try await repository.orders(organizationId: organizationId, cursor: cursor, limit: ordersPageSize, eventId: eventId)
            var filas = pagina.rows
            if cursor != nil {
                let vistas = Set(state.rows.map(\.id))
                filas = state.rows + pagina.rows.filter { !vistas.contains($0.id) }
            }
            state = OrdersUiState(load: .idle, rows: filas, cursor: pagina.cursor, hasMore: pagina.hasMore)
            if cursor == nil { Memoria.shared.guardar(state, en: "ordenes:\(eventId)") }
        } catch {
            state.loadingMore = false
            if cursor == nil { state.load = LoadState(error) } else { state.moreError = error.toUserMessage() }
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
            onRetry: { Task { await viewModel.reload(eventId: event.id, organizationId: organizationId) } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(eventId: event.id, organizationId: organizationId)
        }
    }

    @ViewBuilder
    private var content: some View {
        if state.rows.isEmpty {
            ScrollView {
                EbtEmpty(
                    "Todavía no hay ventas",
                    body: "Aquí verás cada compra en cuanto llegue.",
                    actionLabel: "Actualizar",
                    onAction: { Task { await viewModel.reload(eventId: event.id, organizationId: organizationId) } }
                )
            }
            .refreshable { await viewModel.refresh(eventId: event.id, organizationId: organizationId) }
        } else {
            ListaOrdenes(
                filas: state.rows,
                hayMas: state.hasMore,
                fotos: [event.id: event.image],
                conEvento: false,
                buscarEnTodas: { try await viewModel.buscar(eventId: event.id, organizationId: organizationId, texto: $0) },
                abrir: onOpenOrder
            ) {
                PlatformMoreFooter(hasMore: state.hasMore, loading: state.loadingMore, error: state.moreError) {
                    Task { await viewModel.loadMore(eventId: event.id, organizationId: organizationId) }
                }
            }
            .refreshable { await viewModel.refresh(eventId: event.id, organizationId: organizationId) }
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
    func refund(orderId: String, pedido: JsonObject, organizationId: String) async -> Bool {
        state.working = true
        state.actionError = nil
        do {
            try await repository.refund(orderId: orderId, pedido: pedido, organizationId: organizationId)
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
    private var reembolso: OpcionesReembolso { OpcionesReembolso(order) }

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
            HojaReembolso(
                opciones: reembolso,
                publicId: JsonMaps.optionalStr(order, "publicId", "id") ?? orderId,
                moneda: currency,
                cargando: state.working,
                error: state.actionError,
                onCerrar: {
                    showRefund = false
                    viewModel.clearActionError()
                },
                onConfirmar: { pedido in
                    Task {
                        if await viewModel.refund(orderId: orderId, pedido: pedido, organizationId: event.organization.id) {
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
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(orderId: orderId, organizationId: event.organization.id, initial: false) }
    }

    private var buyerCard: some View {
        TarjetaComprador(orden: OrdenSoporte(order), organizationId: event.organization.id, puede: event.can("order:write")) {
            await viewModel.load(orderId: orderId, organizationId: event.organization.id, initial: false)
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
                        subtitle: motivoReembolso(JsonMaps.optionalStr(refund, "reason"))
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
        if canRefund, let aviso = reembolso.aviso {
            ConsoleNote(aviso)
                .padding(.horizontal, EbtDimens.gutter)
        } else if canRefund, reembolso.disponible {
            EbtDangerButton("Solicitar reembolso", isEnabled: !state.working) { showRefund = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else if !canRefund {
            ConsoleNote("Tu cuenta no puede hacer reembolsos en este evento. Pídeselo a quien lo administra.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }
}
