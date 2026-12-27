import SwiftUI

/// Carga una sola cosa y guarda su fallo sin borrar lo que ya se veía.
final class PlatformLoader<Value>: ObservableObject {

    @Published private(set) var value: Value?
    @Published private(set) var error: Error?
    @Published private(set) var loading = true

    @MainActor
    func load(clearing: Bool = false, _ operation: () async throws -> Value) async {
        if clearing { value = nil }
        error = nil
        loading = true
        do {
            let result = try await operation()
            if Task.isCancelled { return }
            value = result
        } catch {
            if Task.isCancelled { return }
            self.error = error
        }
        loading = false
    }
}

/// Marco de las pantallas que dependen del cliente elegido: selector arriba,
/// carga, fallo con reintento y el aviso de «elige un cliente».
struct PlatformScoped<Value, Content: View>: View {

    @ObservedObject private var loader: PlatformLoader<Value>
    @ObservedObject private var scope = PlatformScope.shared

    private let what: String
    private let retry: () -> Void
    private let content: (Value) -> Content

    init(
        _ loader: PlatformLoader<Value>,
        what: String,
        retry: @escaping () -> Void,
        @ViewBuilder content: @escaping (Value) -> Content
    ) {
        self.loader = loader
        self.what = what
        self.retry = retry
        self.content = content
    }

    var body: some View {
        VStack(spacing: EbtDimens.gap) {
            if !scope.orgs.isEmpty {
                PlatformScopeBar(orgs: scope.orgs, selected: scope.selected) { scope.select($0) }
                    .padding(.top, 4)
            }
            if let value = loader.value {
                content(value)
            } else if let error = loader.error {
                PlatformFailure(error: error, what: what, onRetry: retry)
                if needsClient(error) {
                    Text("Se calcula por cliente. Elige uno arriba.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.faint)
                }
                Spacer(minLength: 0)
            } else {
                EbtLoading("Cargando \(what)…")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}

/// Pie de una lista paginada por cursor.
struct PlatformMoreFooter: View {

    let hasMore: Bool
    let loading: Bool
    let error: String?
    let onMore: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            if let error {
                Text(error).font(.footnote).foregroundStyle(EbtColors.danger)
            }
            if hasMore {
                EbtPrimaryButton("Cargar más", isEnabled: !loading, isLoading: loading, action: onMore)
            }
        }
        .padding(EbtDimens.gutter)
    }
}

// MARK: - Lista

struct PlatformOrdersScreen: View {

    let onOpenOrder: (String) -> Void

    @StateObject private var loader = PlatformLoader<OrdersPage>()
    @ObservedObject private var scope = PlatformScope.shared

    @State private var extra: [OrderRowView] = []
    @State private var lastPage: OrdersPage?
    @State private var loadingMore = false
    @State private var moreError: String?
    @State private var query = ""

    private let repository = PlatformRepository()

    init(onOpenOrder: @escaping (String) -> Void) {
        self.onOpenOrder = onOpenOrder
    }

    var body: some View {
        PlatformScoped(loader, what: "las órdenes", retry: { Task { await reload() } }) { page in
            list(page.rows + extra, page: lastPage ?? page)
        }
        .task(id: scope.selected) { await reload(clearing: true) }
    }

    private func matches(_ row: OrderRowView) -> Bool {
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return true }
        let fields: [String?] = [row.publicId, row.buyerName, row.buyerEmail, row.eventTitle]
        return fields.contains { $0?.lowercased().contains(needle) == true }
    }

    private func list(_ all: [OrderRowView], page: OrdersPage) -> some View {
        let rows = all.filter(matches)
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if all.isEmpty {
                    EbtEmpty("Sin órdenes", body: "Este cliente todavía no tiene ventas registradas.")
                } else {
                    EbtBuscador("Buscar por comprador, evento o folio", text: $query)
                        .padding(.horizontal, EbtDimens.gutter)
                    EbtEyebrow(rows.count == 1 ? "1 orden" : "\(rows.count) órdenes")
                        .padding(EbtDimens.gutter)
                    if rows.isEmpty {
                        EbtEmpty(
                            "Sin resultados",
                            body: "Ninguna orden coincide con «\(query)».",
                            actionLabel: "Limpiar",
                            onAction: { query = "" }
                        )
                    }
                    ForEach(rows) { row in
                        orderRow(row)
                        EbtRowDivider()
                    }
                    PlatformMoreFooter(hasMore: page.hasMore, loading: loadingMore, error: moreError) {
                        Task { await more(after: page) }
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private func orderRow(_ row: OrderRowView) -> some View {
        EbtRow(
            title: row.buyerName ?? row.buyerEmail ?? "Sin datos del comprador",
            subtitle: [row.eventTitle, EbtFormat.folio(row.publicId)].joinedNonEmpty(),
            meta: [EbtFormat.eventDate(row.createdAt), platformChannelLabel(row.channel)].joinedNonEmpty(),
            action: { onOpenOrder(row.id) }
        ) {
            VStack(alignment: .trailing, spacing: 4) {
                Text(EbtFormat.money(row.total, currency: row.currency))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(EbtColors.paper)
                EbtChip(EbtFormat.statusLabel(row.status), tone: EbtFormat.statusTone(row.status))
            }
        }
    }

    @MainActor
    private func reload(clearing: Bool = false) async {
        let organizationId = scope.selected
        await loader.load(clearing: clearing) {
            try await repository.orders(organizationId: organizationId, cursor: nil)
        }
        extra = []
        lastPage = nil
        moreError = nil
    }

    @MainActor
    private func more(after page: OrdersPage) async {
        guard !loadingMore, page.hasMore, let cursor = page.cursor else { return }
        let organizationId = scope.selected
        loadingMore = true
        moreError = nil
        defer { loadingMore = false }
        do {
            let next = try await repository.orders(organizationId: organizationId, cursor: cursor)
            guard scope.selected == organizationId else { return }
            let known = Set(((loader.value?.rows ?? []) + extra).map(\.id))
            extra += next.rows.filter { !known.contains($0.id) }
            lastPage = next
        } catch {
            moreError = error.toUserMessage()
        }
    }
}

// MARK: - Detalle

struct PlatformOrderDetailScreen: View {

    let orderId: String

    @StateObject private var loader = PlatformLoader<OrderDetailView?>()
    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    @State private var askRefund = false
    @State private var refundDone = false

    private let repository = PlatformRepository()

    private var order: OrderDetailView? { loader.value ?? nil }

    init(orderId: String) {
        self.orderId = orderId
    }

    var body: some View {
        content
            .task(id: orderId) { await reload() }
            .sheet(isPresented: $askRefund) {
                if let order {
                    PlatformRefundSheet(order: order, organizationId: scope.selected) {
                        askRefund = false
                        refundDone = true
                        Task { await reload() }
                    }
                }
            }
    }

    @ViewBuilder
    private var content: some View {
        if let order {
            detail(order)
        } else if loader.loading {
            EbtLoading("Cargando la orden…")
        } else if let error = loader.error {
            PlatformFailure(error: error, what: "esta orden", onRetry: { Task { await reload() } })
        } else {
            EbtEmpty(
                "Orden no encontrada",
                body: "No encontramos los datos de esta orden.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        }
    }

    private func detail(_ order: OrderDetailView) -> some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap, separacion: EbtDimens.gap) {
                summary(order).celda()
                buyer(order).celda()
                payment(order).celda()
                refunds(order).celda()
            }
            .padding(EbtDimens.gutter)
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private func summary(_ order: OrderDetailView) -> some View {
        EbtCard {
            EbtSectionHeader(order.eventTitle ?? "Orden", subtitle: "Folio \(EbtFormat.folio(order.publicId))") {
                EbtChip(EbtFormat.statusLabel(order.status), tone: EbtFormat.statusTone(order.status))
            }
            // Se lee como un recibo: lo que suma arriba y el total al final. Un cargo en cero no se menciona.
            PlatformField("Boletos", EbtFormat.int(order.ticketsCount))
            PlatformField("Subtotal", EbtFormat.money(order.subtotal, currency: order.currency))
            PlatformField("Cargos", sinCero(order.fees, order.currency))
            PlatformField("Impuestos", sinCero(order.tax, order.currency))
            PlatformField("Descuento", sinCero(order.discount, order.currency).map { "−\($0)" })
            EbtDivider().padding(.vertical, 6)
            HStack(alignment: .firstTextBaseline) {
                Text("Total").font(.headline)
                Spacer(minLength: EbtDimens.gapSmall)
                Text(EbtFormat.money(order.total, currency: order.currency)).font(EbtTipo.cifra)
            }
            .foregroundStyle(EbtColors.paper)
            .accessibilityElement(children: .combine)
            PlatformField("Canal", platformChannelLabel(order.channel))
            PlatformField("Comisión de ExperienceBT", sinCero(order.commission, order.currency))
        }
    }

    /// Un importe en cero no dice nada en un recibo.
    private func sinCero(_ importe: Double?, _ moneda: String?) -> String? {
        guard let importe, importe != 0 else { return nil }
        return EbtFormat.money(importe, currency: moneda)
    }

    private func buyer(_ order: OrderDetailView) -> some View {
        EbtCard {
            EbtSectionHeader("Comprador")
            PlatformField("Nombre", order.buyerName)
            PlatformField("Correo", order.buyerEmail)
            PlatformField("Teléfono", order.buyerPhone)
        }
    }

    private func payment(_ order: OrderDetailView) -> some View {
        let card = [order.paymentBrand, order.paymentLastFour.map { "•••• \($0)" }].joinedNonEmpty(separator: " ")
        return EbtCard {
            EbtSectionHeader("Pago", subtitle: order.paymentGateway)
            PlatformField("Estado", EbtFormat.statusLabel(order.paymentStatus))
            PlatformField("Método", EbtFormat.paymentMethodLabel(order.paymentMethod))
            PlatformField("Tarjeta", card)
            PlatformField("Creada", EbtFormat.eventDate(order.createdAt))
            PlatformField("Completada", EbtFormat.eventDate(order.completedAt))
            PlatformField("Reembolsada", EbtFormat.eventDate(order.refundedAt))
            if let error = order.paymentError {
                Text(error).font(.footnote).foregroundStyle(EbtColors.danger)
            }
            if order.fraudFlags > 0 {
                EbtChip("\(order.fraudFlags) señal(es) de fraude", tone: .danger)
            }
        }
    }

    private func refunds(_ order: OrderDetailView) -> some View {
        EbtCard {
            EbtSectionHeader("Reembolsos")
            if order.refunds.isEmpty {
                PlatformCardEmpty("Esta orden no tiene reembolsos.")
            }
            ForEach(order.refunds) { refundRow($0, currency: order.currency) }
            if refundDone {
                Text("Reembolso solicitado. El estado cambia cuando la pasarela responde.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.success)
            }
            if auth.bootstrap?.can("payment:refund") == true {
                EbtDangerButton("Solicitar reembolso") { askRefund = true }
                    .padding(.top, EbtDimens.gapSmall)
            } else {
                Text("Tu cuenta no puede pedir reembolsos.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
            }
        }
    }

    private func refundRow(_ refund: RefundRow, currency: String?) -> some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 2) {
                Text(EbtFormat.money(refund.amount, currency: currency))
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                Text([refund.reason, refund.requestedBy].joinedNonEmpty() ?? "Sin motivo registrado")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                if let when = EbtFormat.eventDate(refund.processedAt ?? refund.requestedAt) {
                    Text(when).font(.footnote).foregroundStyle(EbtColors.faint)
                }
            }
            Spacer(minLength: EbtDimens.gapSmall)
            EbtChip(EbtFormat.statusLabel(refund.status), tone: EbtFormat.statusTone(refund.status))
        }
        .padding(.vertical, 6)
    }

    @MainActor
    private func reload() async {
        let organizationId = scope.selected
        await loader.load {
            try await repository.order(orderId: orderId, organizationId: organizationId)
        }
    }
}

/// Confirmación del reembolso: el motivo queda en la auditoría.
private struct PlatformRefundSheet: View {

    let order: OrderDetailView
    let organizationId: String?
    let onDone: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var sending = false
    @State private var failure: String?

    init(order: OrderDetailView, organizationId: String?, onDone: @escaping () -> Void) {
        self.order = order
        self.organizationId = organizationId
        self.onDone = onDone
    }

    private var trimmed: String { reason.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var isValid: Bool { (3...120).contains(trimmed.count) }
    private var amount: String { EbtFormat.money(order.total, currency: order.currency) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtSectionHeader("Reembolsar la orden \(EbtFormat.folio(order.publicId))")
                Text("Se pedirá el reembolso completo de \(amount) a la pasarela. Queda en la auditoría a tu nombre.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
                EbtTextField(
                    "Motivo",
                    text: $reason,
                    error: failure,
                    hint: "Entre 3 y 120 caracteres.",
                    isEnabled: !sending,
                    submitLabel: .done
                )
                EbtDangerButton(sending ? "Enviando…" : "Confirmar reembolso", isEnabled: isValid && !sending) {
                    Task { await send() }
                }
                EbtSecondaryButton("Cancelar", isEnabled: !sending) { dismiss() }
            }
            .padding(EbtDimens.gutter)
        }
        .background(EbtColors.surface)
        .presentationDetents([.medium, .large])
        .interactiveDismissDisabled(sending)
    }

    @MainActor
    private func send() async {
        guard !sending else { return }
        sending = true
        failure = nil
        defer { sending = false }
        do {
            try await PlatformRepository().refund(orderId: order.id, reason: trimmed, organizationId: organizationId)
            onDone()
        } catch {
            failure = error.toUserMessage(fallback: "No se pudo pedir el reembolso.")
        }
    }
}
