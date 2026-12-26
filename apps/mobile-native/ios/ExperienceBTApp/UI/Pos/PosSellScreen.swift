import SwiftUI

enum PosSellStep: Equatable, Sendable {
    case pick, pay, done
}

struct PosSellUiState: Equatable, Sendable {
    var loading = true
    var error: String?
    var forbidden = false
    var offline = false
    var offers: [PosOffer] = []
    var selectedId: String?
    var quantity = 1
    var step: PosSellStep = .pick
    var method = PosPayment.cash
    var tendered = ""
    var buyerName = ""
    var buyerEmail = ""
    var buyerPhone = ""
    var cardLast4 = ""
    var cardAuthCode = ""
    var compReason = ""
    var managerPin = ""
    var holdIds: [String] = []
    var reserved = false
    var submitting = false
    var payError: String?
    var sale: PosSale?

    var offer: PosOffer? { offers.first { $0.id == selectedId } }
    var total: Double { (offer?.forMethod(method).unitTotal ?? 0) * Double(quantity) }
    var tenderedValue: Double? { Double(tendered) }
    var change: Double? { tenderedValue.map { $0 - total } }

    var maxQuantity: Int {
        guard let offer else { return 1 }
        let byStock = offer.remaining ?? offer.maxPerOrder
        return min(max(min(offer.maxPerOrder, byStock), 1), 50)
    }

    var canPay: Bool {
        guard offer != nil, !submitting else { return false }
        switch method {
        case PosPayment.cash: return (tenderedValue ?? -1) >= total
        case PosPayment.card: return cardLast4.count == 4 && !cardAuthCode.isEmpty
        case PosPayment.comp: return !managerPin.isEmpty
        default: return true
        }
    }
}

/// La pantalla que da de comer: elegir boleto, cantidad, cobrar e imprimir.
///
/// El flujo es apartar → cobrar → recibo. El apartado es un intento: si no se
/// consigue, la venta continúa porque el servidor vuelve a apartar al cerrar la
/// orden; lo que no se negocia es que el cobro quede registrado, con red o sin
/// ella.
final class PosSellViewModel: ObservableObject {

    @Published private(set) var state = PosSellUiState()

    private let repository = PosRepository()
    private var loadedEventId: String?

    @MainActor
    func load(eventId: String, force: Bool = false) async {
        guard !eventId.isEmpty else { return }
        if !force, loadedEventId == eventId, !state.loading { return }
        loadedEventId = eventId
        state.loading = true
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let offers = try await repository.offers(eventId: eventId)
            let sellable = offers.filter { $0.available }
            state.loading = false
            state.offers = sellable
            let kept = state.selectedId.flatMap { id in sellable.contains { $0.id == id } ? id : nil }
            state.selectedId = kept ?? sellable.first { ($0.remaining ?? 1) > 0 }?.id
            state.error = nil
        } catch {
            state.loading = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
        }
    }

    func selectOffer(_ id: String) {
        guard state.offers.contains(where: { $0.id == id }) else { return }
        state.selectedId = id
        state.quantity = min(max(state.quantity, 1), state.maxQuantity)
    }

    func setQuantity(_ value: Int) {
        state.quantity = min(max(value, 1), state.maxQuantity)
    }

    func setMethod(_ method: String) {
        state.method = method
        state.payError = nil
    }

    func setTendered(_ value: String) { state.tendered = value }
    func setBuyerName(_ value: String) { state.buyerName = value }
    func setBuyerEmail(_ value: String) { state.buyerEmail = value }
    func setBuyerPhone(_ value: String) { state.buyerPhone = value }
    func setCardLast4(_ value: String) { state.cardLast4 = String(value.filter(\.isNumber).prefix(4)) }
    func setCardAuthCode(_ value: String) { state.cardAuthCode = String(value.prefix(20)) }
    func setCompReason(_ value: String) { state.compReason = String(value.prefix(120)) }
    func setManagerPin(_ value: String) { state.managerPin = String(value.filter(\.isNumber).prefix(16)) }

    /// Aparta inventario y pasa al cobro. El apartado no bloquea la venta.
    @MainActor
    func startPayment(eventId: String) async {
        guard let offer = state.offer else { return }
        state.step = .pay
        state.payError = nil
        state.submitting = true
        let holds = (try? await repository.hold(eventId: eventId, offerId: offer.id, quantity: state.quantity)) ?? []
        state.submitting = false
        state.holdIds = holds
        state.reserved = !holds.isEmpty
    }

    func backToPick() {
        state.step = .pick
        state.payError = nil
        state.holdIds = []
        state.reserved = false
    }

    @MainActor
    func confirm(eventId: String, terminalId: String, sessionId: String) async {
        guard let offer = state.offer, state.canPay else { return }
        state.submitting = true
        state.payError = nil
        do {
            let sale = try await repository.sell(
                PosSaleRequest(
                    eventId: eventId,
                    terminalId: terminalId,
                    sessionId: sessionId,
                    offer: offer.forMethod(state.method),
                    quantity: state.quantity,
                    paymentMethod: state.method,
                    holdIds: state.holdIds,
                    tendered: state.method == PosPayment.cash ? state.tenderedValue : nil,
                    buyerName: state.buyerName,
                    buyerEmail: state.buyerEmail,
                    buyerPhone: state.buyerPhone,
                    cardLast4: state.cardLast4,
                    cardAuthCode: state.cardAuthCode,
                    compReason: state.compReason,
                    managerPin: state.managerPin
                )
            )
            state.submitting = false
            state.sale = sale
            state.step = .done
        } catch {
            state.submitting = false
            state.payError = error.toUserMessage()
            // Si el rechazo fue porque cambió el precio, el total nuevo ya queda en pantalla.
            await refreshOffers(eventId: eventId)
        }
    }

    /// Vuelve a leer precios y existencias sin mover lo que el cajero ya eligió.
    @MainActor
    private func refreshOffers(eventId: String) async {
        guard let fresh = try? await repository.offers(eventId: eventId).filter(\.available), !fresh.isEmpty else { return }
        state.offers = fresh
    }

    /// Deja la pantalla lista para el siguiente cliente; los precios se releen sin tapar la pantalla.
    func newSale() {
        var next = PosSellUiState()
        next.loading = false
        next.offers = state.offers
        next.selectedId = state.selectedId
        next.quantity = 1
        next.method = state.method
        state = next
        if let eventId = loadedEventId { Task { await refreshOffers(eventId: eventId) } }
    }
}

struct PosSellScreen: View {

    @Environment(\.ancho) private var ancho

    @ObservedObject var shift: PosShiftViewModel
    @Binding var cobrando: Bool
    @StateObject private var viewModel = PosSellViewModel()

    private var state: PosSellUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        content
            .task(id: shift.state.eventId) {
                await viewModel.load(eventId: shift.state.eventId)
            }
            .onChange(of: state.step == .pay) { _, paga in cobrando = paga }
            .onDisappear { cobrando = false }
    }

    @ViewBuilder
    private var content: some View {
        if state.loading {
            EbtLoading("Cargando tipos de boleto…")
        } else if state.forbidden {
            EbtForbidden("la venta de este evento")
        } else if state.offline && state.offers.isEmpty {
            EbtOffline(pending: shiftState.pending) { Task { await viewModel.load(eventId: shiftState.eventId, force: true) } }
        } else if let error = state.error {
            EbtError(error) { Task { await viewModel.load(eventId: shiftState.eventId, force: true) } }
        } else if state.offers.isEmpty {
            EbtEmpty(
                "Sin boletos a la venta",
                body: "Este evento no tiene tipos de boleto disponibles en taquilla.",
                actionLabel: "Reintentar",
                onAction: { Task { await viewModel.load(eventId: shiftState.eventId, force: true) } }
            )
        } else {
            switch state.step {
            case .pick: pickStep
            case .pay: PosPayStep(viewModel: viewModel, shift: shift)
            case .done: PosDoneStep(viewModel: viewModel, shift: shift)
            }
        }
    }

    // MARK: Paso 1

    private var pickStep: some View {
        EbtPaneles {
            EbtSectionHeader("Tipo de boleto", subtitle: "Toca el que va a comprar")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: EbtDimens.gap, alignment: .top), count: ancho.doble ? 2 : 1), spacing: EbtDimens.gap) {
            ForEach(state.offers) { offer in
                let soldOut = (offer.remaining ?? 1) <= 0
                PosOfferCard(
                    offer: offer,
                    isSelected: offer.id == state.selectedId,
                    soldOut: soldOut,
                    onTap: { if !soldOut { viewModel.selectOffer(offer.id) } }
                )
            }
            }
        } derecha: {
            EbtSectionHeader("Cantidad")
            PosQuantityPad(
                quantity: state.quantity,
                onQuantityChange: { viewModel.setQuantity($0) },
                maximum: state.maxQuantity
            )

            if !shiftState.online {
                EbtChip("Sin conexión · la venta se guarda y se envía al volver la red", tone: .warning)
            }
        } pie: {
            HStack {
                VStack(alignment: .leading, spacing: 1) {
                    Text("Total")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                    Text(EbtFormat.money(state.total))
                        .font(EbtTipo.pantalla)
                        .foregroundStyle(EbtColors.paper)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                Spacer(minLength: EbtDimens.gapSmall)
                Text("\(state.quantity) × \(state.offer?.name ?? "")")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
                    .multilineTextAlignment(.trailing)
            }
            EbtPrimaryButton("Cobrar \(EbtFormat.money(state.total))", isEnabled: state.offer != nil) {
                Task { await viewModel.startPayment(eventId: shiftState.eventId) }
            }
        }
    }
}

// MARK: - Tarjeta de tipo de boleto

private struct PosOfferCard: View {

    let offer: PosOffer
    let isSelected: Bool
    let soldOut: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(offer.name)
                            .font(.title3.weight(.bold))
                            .foregroundStyle(soldOut ? EbtColors.faint : EbtColors.paper)
                        ForEach(lineas, id: \.self) { linea in
                            Text(linea)
                                .font(.footnote)
                                .foregroundStyle(EbtColors.muted)
                        }
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: EbtDimens.gapSmall)
                    Text(EbtFormat.moneyCorto(offer.unitTotal, currency: offer.currency))
                        .font(EbtTipo.cifra)
                        .foregroundStyle(soldOut ? EbtColors.faint : EbtColors.paper)
                }
                HStack {
                    availability
                    Spacer(minLength: 0)
                    if let cash = offer.cashPrice {
                        Text("En efectivo \(EbtFormat.moneyCorto(cash, currency: offer.currency))")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.paper)
                    }
                    if offer.fees > 0 {
                        Text("Incluye \(EbtFormat.moneyCorto(offer.fees, currency: offer.currency)) de cargos")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(18)
            .superficie()
            .overlay {
                if isSelected {
                    RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous)
                        .strokeBorder(EbtColors.grafica, lineWidth: 2.5)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(soldOut)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }

    private var lineas: [String] {
        [offer.zone, offer.description].compactMap { $0 }.filter { !$0.isEmpty && $0 != offer.name }
    }

    @ViewBuilder
    private var availability: some View {
        if soldOut {
            EbtChip("Agotado", tone: .danger)
        } else if let remaining = offer.remaining {
            EbtChip(remaining < 50 ? "Últimos \(remaining)" : "Quedan \(EbtFormat.int(remaining))", tone: remaining < 50 ? .warning : .neutral)
        } else {
            EbtChip("Disponible", tone: .success)
        }
    }
}

// MARK: - Paso 2

private struct PosPayStep: View {

    @ObservedObject var viewModel: PosSellViewModel
    @ObservedObject var shift: PosShiftViewModel

    @Environment(\.ancho) private var ancho
    @State private var showBuyer = false

    private var state: PosSellUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        EbtPaneles {
            if !ancho.doble { header }
            if ancho.doble { EbtSectionHeader("Forma de pago") }
            methods
            methodPanel.environment(\.altoTecla, ancho.doble ? 64 : 52)
        } derecha: {
            if ancho.doble { header }
            buyerCard
            if !shiftState.online {
                EbtChip("Sin conexión · se cobra y se envía al volver la red", tone: .warning)
            }
            if let error = state.payError {
                EbtCard {
                    Text("No se pudo cobrar")
                        .font(.headline)
                        .foregroundStyle(EbtColors.danger)
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                }
            }
        } pie: {
            // En un renglón: en teléfonos chicos el teclado necesita ese alto.
            HStack(spacing: EbtDimens.gapSmall) {
                EbtSecondaryButton("Cancelar") { viewModel.backToPick() }
                    .frame(width: 124)
                EbtPrimaryButton(
                    payLabel,
                    isEnabled: state.canPay && shiftState.ready,
                    isLoading: state.submitting
                ) {
                    Task {
                        await viewModel.confirm(
                            eventId: shiftState.eventId,
                            terminalId: shiftState.terminal?.id ?? "",
                            sessionId: shiftState.shift?.id ?? ""
                        )
                    }
                }
            }
        }
    }

    private var payLabel: String {
        if state.method == PosPayment.cash, let change = state.change, change > 0 {
            return "Cobrar · cambio \(EbtFormat.money(change))"
        }
        return "Cobrar \(EbtFormat.money(state.total))"
    }

    private var header: some View {
        EbtCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    if ancho.doble { EbtEyebrow("Cobrar") }
                    Text(EbtFormat.money(state.total))
                        .font(.system(size: ancho.doble ? 30 : 26, weight: .semibold))
                        .foregroundStyle(EbtColors.paper)
                    Text("\(state.quantity) × \(state.offer?.label ?? "")")
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                }
                Spacer(minLength: EbtDimens.gapSmall)
                EbtChip(
                    state.reserved ? "Lugares apartados" : "Sin apartar",
                    tone: state.reserved ? .success : .warning
                )
            }
        }
    }

    private var methods: some View {
        HStack(spacing: EbtDimens.gapSmall) {
            ForEach(PosPayment.all, id: \.self) { method in
                PosMethodButton(
                    label: PosPayment.label(method),
                    isSelected: state.method == method,
                    onTap: { viewModel.setMethod(method) }
                )
            }
        }
    }

    @ViewBuilder
    private var methodPanel: some View {
        switch state.method {
        case PosPayment.cash:
            PosCashPanel(viewModel: viewModel)
        case PosPayment.card:
            EbtCard {
                Text("Cobra en la terminal bancaria y captura el voucher: sin estos datos el corte no cuadra contra el estado de cuenta.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                EbtTextField(
                    "Últimos 4 dígitos",
                    text: Binding(get: { viewModel.state.cardLast4 }, set: { viewModel.setCardLast4($0) }),
                    error: (!state.cardLast4.isEmpty && state.cardLast4.count < 4) ? "Faltan dígitos." : nil,
                    keyboard: .numberPad
                )
                .padding(.top, EbtDimens.gapSmall)
                EbtTextField(
                    "Número de autorización",
                    text: Binding(get: { viewModel.state.cardAuthCode }, set: { viewModel.setCardAuthCode($0) }),
                    submitLabel: .done
                )
                .padding(.top, EbtDimens.gapSmall)
            }
        case PosPayment.check:
            EbtCard {
                Text("Recibe el cheque y guárdalo con el corte del turno.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
            }
        default:
            EbtCard {
                Text("Una cortesía no cobra dinero y necesita autorización de gerencia.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                EbtTextField(
                    "Motivo de la cortesía",
                    text: Binding(get: { viewModel.state.compReason }, set: { viewModel.setCompReason($0) })
                )
                .padding(.top, EbtDimens.gapSmall)
                EbtTextField(
                    "PIN de gerente",
                    text: Binding(get: { viewModel.state.managerPin }, set: { viewModel.setManagerPin($0) }),
                    isSecure: true,
                    keyboard: .numberPad,
                    submitLabel: .done
                )
                .padding(.top, EbtDimens.gapSmall)
            }
        }
    }

    private var buyerCard: some View {
        EbtCard {
            Button {
                showBuyer.toggle()
            } label: {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Datos del comprador")
                            .font(.headline)
                            .foregroundStyle(EbtColors.paper)
                        Text(showBuyer
                             ? "Opcionales. Sirven para reenviar los boletos por correo."
                             : "Toca para capturarlos (opcional).")
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                    Spacer(minLength: EbtDimens.gapSmall)
                    EbtChip(showBuyer ? "Ocultar" : "Agregar", tone: .neutral)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if showBuyer {
                EbtTextField(
                    "Nombre",
                    text: Binding(get: { viewModel.state.buyerName }, set: { viewModel.setBuyerName($0) })
                )
                .padding(.top, EbtDimens.gap)
                EbtTextField(
                    "Correo",
                    text: Binding(get: { viewModel.state.buyerEmail }, set: { viewModel.setBuyerEmail($0) }),
                    keyboard: .emailAddress
                )
                .padding(.top, EbtDimens.gapSmall)
                EbtTextField(
                    "Teléfono",
                    text: Binding(get: { viewModel.state.buyerPhone }, set: { viewModel.setBuyerPhone($0) }),
                    keyboard: .phonePad,
                    submitLabel: .done
                )
                .padding(.top, EbtDimens.gapSmall)
            }
        }
    }
}

private struct PosMethodButton: View {

    let label: String
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(isSelected ? EbtColors.ink : EbtColors.paper)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .frame(minHeight: EbtDimens.touch)
                .background(isSelected ? EbtColors.silver : EbtColors.surfaceHigh)
                .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous)
                        .stroke(isSelected ? EbtColors.silver : EbtColors.border, lineWidth: 1)
                )
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

private struct PosCashPanel: View {

    @ObservedObject var viewModel: PosSellViewModel

    private var state: PosSellUiState { viewModel.state }

    var body: some View {
        EbtCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    EbtEyebrow("Recibido")
                    Text(EbtFormat.money(state.tenderedValue ?? 0))
                        .font(.system(size: 30, weight: .semibold))
                        .foregroundStyle(EbtColors.paper)
                }
                Spacer(minLength: EbtDimens.gapSmall)
                VStack(alignment: .trailing, spacing: 2) {
                    EbtEyebrow("Cambio")
                    Text(changeLabel)
                        .font(.system(size: 30, weight: .semibold))
                        .foregroundStyle(hasChange ? EbtColors.success : EbtColors.faint)
                }
            }
            if let tendered = state.tenderedValue, tendered < state.total {
                Text("Faltan \(EbtFormat.money(state.total - tendered))")
                    .font(.caption)
                    .foregroundStyle(EbtColors.warning)
            }
            PosQuickAmounts(total: state.total) { viewModel.setTendered(posTrimAmount($0)) }
                .padding(.top, EbtDimens.gap)
            PosAmountKeypad(
                value: Binding(get: { viewModel.state.tendered }, set: { viewModel.setTendered($0) })
            )
            .padding(.top, EbtDimens.gapSmall)
        }
    }

    private var hasChange: Bool {
        guard let change = state.change else { return false }
        return change >= 0
    }

    private var changeLabel: String {
        guard let change = state.change, change >= 0 else { return "—" }
        return EbtFormat.money(change)
    }
}

// MARK: - Paso 3

private struct PosDoneStep: View {

    @ObservedObject var viewModel: PosSellViewModel
    @ObservedObject var shift: PosShiftViewModel

    @State private var printing = false
    @State private var printed = false
    @State private var printMessage: String?

    var body: some View {
        if let sale = viewModel.state.sale {
            EbtPaneles {
                summaryCard(sale)
                if !sale.tickets.isEmpty { ticketsCard(sale) }
            } derecha: {
                if let printMessage { printCard(printMessage) }
                EbtPrimaryButton(
                    printed ? "Imprimir otra copia" : "Imprimir recibo",
                    isLoading: printing
                ) {
                    Task { await sendToPrinter(sale) }
                }
                EbtSecondaryButton("Nueva venta") { viewModel.newSale() }
            }
            .task(id: sale.issuedAt) {
                await shift.refreshSummary()
            }
        } else {
            EbtEmpty("Sin venta que mostrar", body: "Vuelve a la pestaña de venta para cobrar de nuevo.")
        }
    }

    private func summaryCard(_ sale: PosSale) -> some View {
        EbtCard {
            EbtEyebrow(sale.pending ? "Venta guardada" : "Venta cobrada")
            Text(EbtFormat.money(sale.total))
                .font(.system(size: 34, weight: .semibold))
                .foregroundStyle(EbtColors.paper)
            Text("\(sale.quantity) × \(sale.offerName) · \(PosPayment.label(sale.paymentMethod))")
                .font(.subheadline)
                .foregroundStyle(EbtColors.muted)
            if let change = sale.change, change > 0 {
                Text("Cambio a entregar: \(EbtFormat.money(change))")
                    .font(.headline)
                    .foregroundStyle(EbtColors.success)
                    .padding(.top, EbtDimens.gapSmall)
            }
            if sale.pending {
                EbtChip("Pendiente de sincronizar · ref. \(sale.pendingReference ?? "")", tone: .warning)
                    .padding(.top, EbtDimens.gap)
                Text("El recibo sale marcado como pendiente. Los boletos se emiten cuando vuelva la red.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.faint)
            } else if let localizador = sale.localizador {
                EbtChip("Localizador \(localizador)", tone: .success)
                    .padding(.top, EbtDimens.gap)
            }
        }
    }

    private func ticketsCard(_ sale: PosSale) -> some View {
        EbtCard(padding: 0) {
            EbtSectionHeader("Boletos emitidos", subtitle: "\(sale.tickets.count) códigos")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.top, EbtDimens.gap)
            ForEach(Array(sale.tickets.enumerated()), id: \.element.id) { index, ticket in
                if index > 0 { EbtDivider() }
                VStack(alignment: .leading, spacing: 2) {
                    Text(ticket.code)
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                    if let seat = ticket.seatInfo, !seat.isEmpty {
                        Text(seat)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 10)
            }
            Spacer(minLength: EbtDimens.gapSmall)
        }
    }

    private func printCard(_ message: String) -> some View {
        EbtCard {
            Text(printed ? "Impresión enviada" : "No se pudo imprimir")
                .font(.headline)
                .foregroundStyle(printed ? EbtColors.success : EbtColors.danger)
            Text(message)
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
        }
    }

    @MainActor
    private func sendToPrinter(_ sale: PosSale) async {
        printing = true
        let error = await shift.printSale(sale)
        printing = false
        printed = error == nil
        printMessage = error ?? "El recibo salió por la impresora conectada."
    }
}
