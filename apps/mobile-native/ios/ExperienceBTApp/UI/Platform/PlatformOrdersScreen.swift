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
            if let value = loader.value {
                content(value)
            } else if let error = loader.error {
                PlatformFailure(error: error, what: what, onRetry: retry)
                if needsClient(error) {
                    Text("Se calcula por cliente. Elige uno arriba a la derecha.")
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
    @ObservedObject private var auth = AuthRepository.shared

    @State private var extra: [OrderRowView] = []
    @State private var lastPage: OrdersPage?
    @State private var loadingMore = false
    @State private var moreError: String?
    @State private var query = ""
    @State private var filtro: CierreCompra?
    @State private var abiertos: Set<String> = []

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

    // MARK: Agrupar

    /// Los intentos seguidos de la misma persona, en el mismo evento y con el mismo final, son un renglón.
    private struct Grupo: Identifiable {
        var filas: [OrderRowView]
        var id: String { filas[0].id }
        var primera: OrderRowView { filas[0] }
    }

    private struct Dia: Identifiable {
        let id: String
        let titulo: String
        var cobrado = 0.0
        var grupos: [Grupo] = []
    }

    private func dias(_ filas: [OrderRowView]) -> [Dia] {
        var dias: [Dia] = []
        for fila in filas {
            let titulo = EbtFormat.parseDate(fila.createdAt).map { EbtFormat.diaRelativo($0) } ?? "Sin fecha"
            if dias.last?.titulo != titulo { dias.append(Dia(id: "\(titulo)-\(fila.id)", titulo: titulo)) }
            let ultimo = dias.count - 1
            if fila.status?.uppercased() == "COMPLETED" { dias[ultimo].cobrado += fila.total ?? 0 }
            if let previo = dias[ultimo].grupos.last?.primera, CierreCompra(fila.status) != .pagada, previo.status == fila.status,
               previo.eventId == fila.eventId, comprador(previo) == comprador(fila) {
                dias[ultimo].grupos[dias[ultimo].grupos.count - 1].filas.append(fila)
            } else {
                dias[ultimo].grupos.append(Grupo(filas: [fila]))
            }
        }
        return dias
    }

    private func comprador(_ fila: OrderRowView) -> String {
        fila.buyerName ?? fila.buyerEmail ?? "Sin datos del comprador"
    }

    private func matches(_ row: OrderRowView) -> Bool {
        if let filtro, CierreCompra(row.status) != filtro { return false }
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return true }
        let fields: [String?] = [row.publicId, row.buyerName, row.buyerEmail, row.eventTitle]
        return fields.contains { $0?.lowercased().contains(needle) == true }
    }

    // MARK: Lista

    private func list(_ all: [OrderRowView], page: OrdersPage) -> some View {
        let rows = all.filter(matches)
        var resumen = ResumenCompras()
        all.forEach { resumen.sumar($0.status) }
        let fotos = Dictionary((auth.bootstrap?.events ?? []).map { ($0.id, $0.image) }, uniquingKeysWith: { a, _ in a })
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if all.isEmpty {
                    EbtEmpty("Sin órdenes", body: "Este cliente todavía no tiene ventas registradas.")
                } else {
                    cabecera(all, resumen, hayMas: page.hasMore)
                        .padding(.horizontal, EbtDimens.gutter)
                    filtros(resumen).padding(.top, 14)
                    EbtBuscador("Buscar por comprador, evento o folio", text: $query)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.top, EbtDimens.gap)
                    if rows.isEmpty {
                        EbtEmpty(
                            "Sin resultados",
                            body: query.isEmpty ? "No hay compras así entre las que se ven." : "Ninguna orden coincide con «\(query)».",
                            actionLabel: "Ver todas",
                            onAction: { query = ""; filtro = nil }
                        )
                    }
                    ForEach(dias(rows)) { dia in
                        encabezado(dia)
                        ForEach(dia.grupos) { grupo in
                            renglon(grupo, foto: grupo.primera.eventId.flatMap { fotos[$0] ?? nil })
                            if grupo.filas.count > 1, abiertos.contains(grupo.id) {
                                ForEach(grupo.filas) { intento($0) }
                            }
                        }
                    }
                    PlatformMoreFooter(hasMore: page.hasMore, loading: loadingMore, error: moreError) {
                        Task { await more(after: page) }
                    }
                }
            }
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
            .columna()
        }
        .refreshable { await reload() }
    }

    /// Suma lo que está en la lista; si hay más páginas, lo dice.
    private func cabecera(_ all: [OrderRowView], _ resumen: ResumenCompras, hayMas: Bool) -> some View {
        let cobrado = all.reduce(0.0) { $0 + ($1.status?.uppercased() == "COMPLETED" ? $1.total ?? 0 : 0) }
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(hayMas ? "Cobrado en las últimas \(all.count)" : "Cobrado").font(.footnote).opacity(0.75)
                    Text(EbtFormat.moneyCorto(cobrado)).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.5)
                }
                Spacer(minLength: EbtDimens.gap)
                VStack(alignment: .trailing, spacing: 2) {
                    Text("Se pagaron").font(.footnote).opacity(0.75)
                    Text("\(EbtFormat.int(resumen.pagadas)) de \(EbtFormat.int(resumen.total))").font(.headline)
                }
            }
            BarraCompras(resumen: resumen, alto: 10)
        }
        .foregroundStyle(.white)
        .padding(18)
        .background(Color(claro: 0x0A0B0D, oscuro: 0x1C1F24), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func filtros(_ resumen: ResumenCompras) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                EbtFilterChip("Todas \(EbtFormat.int(resumen.total))", isSelected: filtro == nil) { filtro = nil }
                ForEach(CierreCompra.allCases.filter { resumen.cuenta($0) > 0 }, id: \.self) { cierre in
                    EbtFilterChip("\(cierre.filtro) \(EbtFormat.int(resumen.cuenta(cierre)))", isSelected: filtro == cierre) { filtro = cierre }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func encabezado(_ dia: Dia) -> some View {
        VStack(spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(dia.titulo).font(EbtTipo.modulo).foregroundStyle(EbtColors.paper)
                Spacer(minLength: EbtDimens.gap)
                Text(dia.cobrado > 0 ? "\(EbtFormat.moneyCorto(dia.cobrado)) cobrado" : "Nada cobrado")
                    .font(.footnote.weight(dia.cobrado > 0 ? .semibold : .regular))
                    .foregroundStyle(dia.cobrado > 0 ? EbtColors.success : EbtColors.muted)
            }
            EbtDivider()
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, 20)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func renglon(_ grupo: Grupo, foto: String?) -> some View {
        let fila = grupo.primera
        let cierre = CierreCompra(fila.status)
        let varias = grupo.filas.count > 1
        let hora = varias ? nil : EbtFormat.time(fila.createdAt)
        return Button {
            if !varias { onOpenOrder(fila.id); return }
            withAnimation(.easeOut(duration: 0.18)) {
                if abiertos.remove(grupo.id) == nil { abiertos.insert(grupo.id) }
            }
        } label: {
            HStack(spacing: EbtDimens.gap) {
                EbtFotoEvento(url: foto, nombre: fila.eventTitle ?? "")
                    .frame(width: 52, height: 52)
                    .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                    .saturation(cierre == .pagada ? 1 : 0)
                    .opacity(cierre == .pagada ? 1 : 0.7)
                    .overlay(alignment: .bottomTrailing) {
                        Image(systemName: cierre.icono)
                            .accessibilityLabel(varias ? "" : "Folio \(EbtFormat.folio(fila.publicId))")
                            .font(.system(size: 10, weight: .heavy))
                            .foregroundStyle(cierre == .sinTerminar ? Color.black : Color.white)
                            .frame(width: 20, height: 20)
                            .background(cierre.color, in: Circle())
                            .overlay { Circle().strokeBorder(EbtColors.ink, lineWidth: 2).padding(-2) }
                            .offset(x: 6, y: 5)
                    }
                VStack(alignment: .leading, spacing: 3) {
                    Text(comprador(fila)).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper).lineLimit(1)
                    Text([CierreCompra.frase(status: fila.status, createdAt: fila.createdAt, veces: grupo.filas.count), hora].joinedNonEmpty() ?? "")
                        .font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2)
                    if let evento = fila.eventTitle { Text(evento).font(.footnote).foregroundStyle(EbtColors.faint).lineLimit(1) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(EbtFormat.moneyCorto(fila.total, currency: fila.currency))
                        .font(cierre == .pagada ? .headline : .subheadline)
                        .foregroundStyle(cierre == .pagada ? EbtColors.paper : EbtColors.muted)
                    if varias {
                        Image(systemName: abiertos.contains(grupo.id) ? "chevron.up" : "chevron.down")
                            .font(.caption.weight(.semibold)).foregroundStyle(EbtColors.faint)
                    } else {
                        Text(platformChannelLabel(fila.channel)).font(.caption).foregroundStyle(EbtColors.muted)
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint(varias ? "Toca para ver cada intento" : "")
    }

    private func intento(_ fila: OrderRowView) -> some View {
        Button { onOpenOrder(fila.id) } label: {
            HStack {
                Text([EbtFormat.time(fila.createdAt), EbtFormat.folio(fila.publicId)].joinedNonEmpty() ?? "").foregroundStyle(EbtColors.paper)
                Spacer(minLength: EbtDimens.gap)
                Text(EbtFormat.moneyCorto(fila.total, currency: fila.currency)).foregroundStyle(EbtColors.muted)
                Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(EbtColors.faint)
            }
            .font(.subheadline)
            .padding(.leading, EbtDimens.gutter + 64)
            .padding(.trailing, EbtDimens.gutter)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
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
