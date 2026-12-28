import SwiftUI

struct PosSellUiState: Equatable, Sendable {
    var loading = true
    var error: String?
    var forbidden = false
    var offline = false
    var offers: [PosOffer] = []
    var selectedId: String?
    var quantity = 1
    var method = PosPayment.cash
    /// Efectivo que entregó el cliente; `nil` es el importe exacto.
    var recibido: Double?
    var buyerName = ""
    var buyerEmail = ""
    var buyerPhone = ""
    var cardLast4 = ""
    var cardAuthCode = ""
    var compReason = ""
    var managerPin = ""
    var submitting = false
    var payError: String?
    /// Venta terminada: mientras esté, se enseña su folio en vez del cobro.
    var sale: PosSale?

    var offer: PosOffer? { offers.first { $0.id == selectedId } }
    var total: Double { (offer?.forMethod(method).unitTotal ?? 0) * Double(quantity) }
    var entregado: Double { recibido ?? total }
    /// Lo que falta para cubrir el total. Medio centavo es ruido de decimales.
    var falta: Double { total - entregado > 0.005 ? total - entregado : 0 }
    var cambio: Double { max(entregado - total, 0) }

    var maxQuantity: Int {
        guard let offer else { return 1 }
        let byStock = offer.remaining ?? offer.maxPerOrder
        return min(max(min(offer.maxPerOrder, byStock), 1), 50)
    }

    var canPay: Bool {
        guard let offer, (offer.remaining ?? 1) > 0, quantity <= maxQuantity, !submitting, sale == nil else { return false }
        switch method {
        case PosPayment.cash: return falta == 0
        case PosPayment.card: return cardLast4.count == 4 && !cardAuthCode.isEmpty
        case PosPayment.comp: return !managerPin.isEmpty
        default: return true
        }
    }
}

/// Elegir boleto, cantidad, forma de pago y cobrar: todo en una pantalla.
///
/// El servidor aparta los lugares y cierra la orden en la misma petición. Lo que
/// no se negocia es que el cobro quede registrado una sola vez, con red o sin
/// ella.
final class PosSellViewModel: ObservableObject {

    @Published private(set) var state = PosSellUiState()

    private let repository = PosRepository()
    private var loadedEventId: String?

    /// La venta que se está intentando cobrar. Si el servidor contesta algo que no
    /// deja claro si la registró, el reintento de la misma venta lleva la misma
    /// llave: responde la orden que ya existe en vez de vender otra vez.
    private var intento: (venta: String, id: String)?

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
        } catch {
            state.loading = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
        }
    }

    // Con un cobro en camino nada de esto se mueve: lo que se ve es lo que se cobra.

    func selectOffer(_ id: String) {
        guard !state.submitting, state.offers.contains(where: { $0.id == id }) else { return }
        state.selectedId = id
        state.quantity = min(max(state.quantity, 1), state.maxQuantity)
        state.payError = nil
    }

    func setQuantity(_ value: Int) {
        guard !state.submitting else { return }
        state.quantity = min(max(value, 1), state.maxQuantity)
        state.payError = nil
    }

    func setMethod(_ method: String) {
        guard !state.submitting else { return }
        state.method = method
        state.payError = nil
    }

    /// `nil` es el importe exacto.
    func setRecibido(_ value: Double?) {
        guard !state.submitting else { return }
        state.recibido = value
    }

    func setBuyerName(_ value: String) { state.buyerName = value }
    func setBuyerEmail(_ value: String) { state.buyerEmail = value }
    func setBuyerPhone(_ value: String) { state.buyerPhone = value }
    func setCardLast4(_ value: String) { state.cardLast4 = String(value.filter(\.isNumber).prefix(4)) }
    func setCardAuthCode(_ value: String) { state.cardAuthCode = String(value.prefix(20)) }
    func setCompReason(_ value: String) { state.compReason = String(value.prefix(120)) }
    func setManagerPin(_ value: String) { state.managerPin = String(value.filter(\.isNumber).prefix(16)) }

    /// El PIN de gerencia no se queda escrito al irse a otra pestaña.
    func olvidarPin() {
        if !state.submitting { state.managerPin = "" }
    }

    @MainActor
    func confirm(eventId: String, terminalId: String, sessionId: String) async {
        guard let offer = state.offer, state.canPay else { return }
        state.submitting = true
        state.payError = nil

        let venta = [eventId, sessionId, offer.id, String(state.quantity), state.method].joined(separator: "|")
        let id = intento.flatMap { $0.venta == venta ? $0.id : nil } ?? UUID().uuidString
        intento = (venta, id)

        do {
            let sale = try await repository.sell(
                PosSaleRequest(
                    eventId: eventId,
                    terminalId: terminalId,
                    sessionId: sessionId,
                    offer: offer.forMethod(state.method),
                    quantity: state.quantity,
                    paymentMethod: state.method,
                    clientSaleId: id,
                    tendered: state.method == PosPayment.cash ? state.entregado : nil,
                    buyerName: state.buyerName,
                    buyerEmail: state.buyerEmail,
                    buyerPhone: state.buyerPhone,
                    cardLast4: state.method == PosPayment.card ? state.cardLast4 : nil,
                    cardAuthCode: state.method == PosPayment.card ? state.cardAuthCode : nil,
                    compReason: state.method == PosPayment.comp ? state.compReason : nil,
                    managerPin: state.method == PosPayment.comp ? state.managerPin : nil
                )
            )
            // Registrada o guardada en la cola con esta llave: la siguiente es otra.
            intento = nil
            state.submitting = false
            state.managerPin = ""
            state.sale = sale
        } catch {
            state.submitting = false
            if Self.rechazoSeguro(error) {
                intento = nil
                state.payError = error.toUserMessage()
            } else {
                state.payError = error.toUserMessage()
                    + " Vuelve a tocar Cobrar: si la venta ya quedó, no se cobra dos veces."
            }
            // Si el rechazo fue porque cambió el precio, el total nuevo ya queda en pantalla.
            await refreshOffers(eventId: eventId)
        }
    }

    /// El servidor dijo que no y no registró nada. Un 409, un 5xx o una respuesta
    /// que no se pudo leer no lo garantizan.
    private static func rechazoSeguro(_ error: Error) -> Bool {
        guard let api = error as? ApiError, case .http(let codigo, _) = api else { return false }
        return [400, 401, 403, 404, 422].contains(codigo)
    }

    /// Vuelve a leer precios y existencias sin mover lo que el cajero ya eligió.
    @MainActor
    private func refreshOffers(eventId: String) async {
        guard let fresh = try? await repository.offers(eventId: eventId).filter(\.available), !fresh.isEmpty else { return }
        // Si en lo que llegó ya se está cobrando otra vez, el total no cambia a medio cobro.
        guard !state.submitting else { return }
        state.offers = fresh
        state.quantity = min(state.quantity, state.maxQuantity)
    }

    /// Deja la pantalla lista para el siguiente cliente; los precios se releen sin tapar la pantalla.
    func newSale() {
        guard !state.submitting, !state.loading else { return }
        var next = PosSellUiState()
        next.loading = false
        next.forbidden = state.forbidden
        next.offline = state.offline
        next.error = state.error
        next.offers = state.offers
        next.selectedId = state.selectedId
        next.method = state.method == PosPayment.comp ? PosPayment.cash : state.method
        state = next
        if let eventId = loadedEventId { Task { await refreshOffers(eventId: eventId) } }
    }
}

struct PosSellScreen: View {

    @ObservedObject var shift: PosShiftViewModel
    @ObservedObject var viewModel: PosSellViewModel

    private var state: PosSellUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        content
            .task(id: shift.state.eventId) {
                await viewModel.load(eventId: shift.state.eventId)
            }
            .onDisappear { viewModel.olvidarPin() }
            .sensoryFeedback(.selection, trigger: state.selectedId)
            .sensoryFeedback(.selection, trigger: state.method)
            .sensoryFeedback(.impact(weight: .light), trigger: state.quantity)
            .sensoryFeedback(trigger: state.sale?.issuedAt) { _, nueva in nueva == nil ? nil : .success }
            .sensoryFeedback(trigger: state.payError) { _, nuevo in nuevo == nil ? nil : .error }
    }

    @ViewBuilder
    private var content: some View {
        if let sale = state.sale {
            PosDoneStep(sale: sale, shift: shift) { viewModel.newSale() }
        } else if state.loading {
            EbtLoading("Cargando tipos de boleto…")
        } else if state.forbidden {
            EbtForbidden("la venta de este evento")
        } else if state.offline && state.offers.isEmpty {
            EbtOffline(pending: shiftState.pending, onRetry: recargar)
        } else if let error = state.error {
            EbtError(error, onRetry: recargar)
        } else if state.offers.isEmpty {
            EbtEmpty(
                "Sin boletos a la venta",
                body: "Este evento no tiene tipos de boleto disponibles en taquilla.",
                actionLabel: "Reintentar",
                onAction: recargar
            )
        } else {
            PosCobro(viewModel: viewModel, shift: shift)
        }
    }

    private func recargar() {
        Task { await viewModel.load(eventId: shiftState.eventId, force: true) }
    }
}

// MARK: - Venta y cobro

private struct PosCobro: View {

    @ObservedObject var viewModel: PosSellViewModel
    @ObservedObject var shift: PosShiftViewModel

    @State private var tecleando = false
    @State private var conComprador = false

    private var state: PosSellUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        EbtPaneles {
            VStack(spacing: 10) {
                ForEach(state.offers) { offer in
                    PosOfferCard(offer: offer, method: state.method, isSelected: offer.id == state.selectedId) {
                        viewModel.selectOffer(offer.id)
                    }
                }
            }
            cantidad
        } derecha: {
            PosFormaDePago(elegida: state.method) { viewModel.setMethod($0) }
            detalleDelPago
            comprador
        } pie: {
            if let error = state.payError {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(EbtColors.danger)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            EbtPrimaryButton(cobrar, isEnabled: state.canPay && shiftState.ready, isLoading: state.submitting) {
                Task {
                    await viewModel.confirm(
                        eventId: shiftState.eventId,
                        terminalId: shiftState.terminal?.id ?? "",
                        sessionId: shiftState.shift?.id ?? ""
                    )
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .disabled(state.submitting)
        .sheet(isPresented: $tecleando) {
            PosTecleaRecibido(total: state.total) { monto in
                viewModel.setRecibido(monto)
                tecleando = false
            }
        }
    }

    private var cobrar: String {
        state.method == PosPayment.comp ? "Emitir cortesía" : "Cobrar \(EbtFormat.moneyCorto(state.total))"
    }

    private var cantidad: some View {
        HStack(spacing: 14) {
            Text("Cantidad")
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            Spacer(minLength: 0)
            PosRedondo("minus", etiqueta: "Quitar un boleto", lleno: false, activo: state.quantity > 1) {
                viewModel.setQuantity(state.quantity - 1)
            }
            Text(String(state.quantity))
                .font(EbtTipo.pantalla)
                .foregroundStyle(EbtColors.paper)
                .monospacedDigit()
                .frame(minWidth: 40)
                .accessibilityLabel("\(state.quantity) boletos")
            PosRedondo("plus", etiqueta: "Agregar un boleto", lleno: true, activo: state.quantity < state.maxQuantity) {
                viewModel.setQuantity(state.quantity + 1)
            }
        }
        .padding(.vertical, 4)
    }

    @ViewBuilder
    private var detalleDelPago: some View {
        switch state.method {
        case PosPayment.cash:
            efectivo
        case PosPayment.card:
            VStack(alignment: .leading, spacing: 10) {
                Text("Cobra en la terminal del banco y copia los datos del voucher.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                EbtTextField(
                    "Últimos 4 dígitos",
                    text: Binding(get: { viewModel.state.cardLast4 }, set: { viewModel.setCardLast4($0) }),
                    keyboard: .numberPad
                )
                EbtTextField(
                    "Número de autorización",
                    text: Binding(get: { viewModel.state.cardAuthCode }, set: { viewModel.setCardAuthCode($0) }),
                    submitLabel: .done
                )
            }
        case PosPayment.check:
            Text("Guarda el cheque con el corte del turno.")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
        default:
            VStack(alignment: .leading, spacing: 10) {
                Text("No cobra dinero. La autoriza gerencia.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                EbtTextField(
                    "Motivo de la cortesía",
                    text: Binding(get: { viewModel.state.compReason }, set: { viewModel.setCompReason($0) })
                )
                EbtTextField(
                    "PIN de gerente",
                    text: Binding(get: { viewModel.state.managerPin }, set: { viewModel.setManagerPin($0) }),
                    isSecure: true,
                    keyboard: .numberPad,
                    submitLabel: .done
                )
            }
        }
    }

    private var efectivo: some View {
        let billetes = posBilletes(para: state.total)
        let aparte = state.recibido.flatMap { billetes.contains($0) ? nil : $0 }
        return VStack(alignment: .leading, spacing: EbtDimens.gap) {
            HStack(alignment: .top) {
                cifra("Recibido", EbtFormat.moneyCorto(state.entregado), EbtColors.paper)
                if state.falta > 0 {
                    cifra("Falta", EbtFormat.moneyCorto(state.falta), EbtColors.danger)
                } else {
                    cifra("Cambio", EbtFormat.moneyCorto(state.cambio), state.cambio > 0 ? EbtColors.success : EbtColors.paper)
                }
            }
            HStack(spacing: EbtDimens.gapSmall) {
                PosMonto("Exacto", elegido: state.recibido == nil) { viewModel.setRecibido(nil) }
                ForEach(billetes, id: \.self) { billete in
                    PosMonto(EbtFormat.moneyCorto(billete), elegido: state.recibido == billete) { viewModel.setRecibido(billete) }
                }
                PosMonto("Otro", elegido: aparte != nil) { tecleando = true }
            }
            .sensoryFeedback(.selection, trigger: state.recibido)
        }
    }

    private func cifra(_ nombre: String, _ valor: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(nombre)
                .font(.footnote.weight(.medium))
                .foregroundStyle(EbtColors.muted)
            Text(valor)
                .font(EbtTipo.pantalla)
                .foregroundStyle(color)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var comprador: some View {
        if conComprador {
            VStack(spacing: 10) {
                EbtTextField(
                    "Nombre",
                    text: Binding(get: { viewModel.state.buyerName }, set: { viewModel.setBuyerName($0) })
                )
                EbtTextField(
                    "Correo",
                    text: Binding(get: { viewModel.state.buyerEmail }, set: { viewModel.setBuyerEmail($0) }),
                    hint: "Ahí le llegan sus boletos.",
                    keyboard: .emailAddress
                )
                EbtTextField(
                    "Teléfono",
                    text: Binding(get: { viewModel.state.buyerPhone }, set: { viewModel.setBuyerPhone($0) }),
                    keyboard: .phonePad,
                    submitLabel: .done
                )
            }
        } else {
            EbtTextButton("Agregar datos del comprador") { conComprador = true }
        }
    }
}

private struct PosOfferCard: View {

    let offer: PosOffer
    let method: String
    let isSelected: Bool
    let onTap: () -> Void

    private var agotado: Bool { (offer.remaining ?? 1) <= 0 }

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: EbtDimens.gap) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(offer.label)
                        .font(.body.weight(.bold))
                        .foregroundStyle(agotado ? EbtColors.muted : EbtColors.paper)
                    if let quedan {
                        Text(quedan.texto)
                            .font(.footnote.weight(quedan.color == EbtColors.muted ? .regular : .semibold))
                            .foregroundStyle(quedan.color)
                    }
                    if let otroPrecio {
                        Text(otroPrecio)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: EbtDimens.gapSmall)
                Text(EbtFormat.moneyCorto(offer.forMethod(method).unitTotal, currency: offer.currency))
                    .font(EbtTipo.cifra)
                    .foregroundStyle(agotado ? EbtColors.muted : EbtColors.paper)
                    .lineLimit(1)
                    .fixedSize()
            }
            .padding(EbtDimens.gutter)
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .superficie()
            .overlay {
                if isSelected {
                    RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous)
                        .strokeBorder(EbtColors.paper, lineWidth: 2.5)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(agotado)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }

    private var quedan: (texto: String, color: Color)? {
        if agotado { return ("Agotado", EbtColors.danger) }
        guard let remaining = offer.remaining else { return nil }
        return remaining < 50
            ? ("Últimos \(remaining)", EbtColors.warning)
            : ("Quedan \(EbtFormat.int(remaining))", EbtColors.muted)
    }

    /// El precio de la otra forma de pago, si es distinto: es lo que preguntan.
    private var otroPrecio: String? {
        guard let cash = offer.cashPrice else { return nil }
        return method == PosPayment.cash
            ? "Con tarjeta \(EbtFormat.moneyCorto(offer.unitTotal, currency: offer.currency))"
            : "En efectivo \(EbtFormat.moneyCorto(cash, currency: offer.currency))"
    }
}

struct PosRedondo: View {
    private let icono: String
    private let etiqueta: String
    private let lleno: Bool
    private let activo: Bool
    private let accion: () -> Void

    init(_ icono: String, etiqueta: String, lleno: Bool, activo: Bool, accion: @escaping () -> Void) {
        self.icono = icono
        self.etiqueta = etiqueta
        self.lleno = lleno
        self.activo = activo
        self.accion = accion
    }

    var body: some View {
        Button(action: accion) {
            Image(systemName: icono)
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(!activo ? EbtColors.faint : lleno ? EbtColors.ink : EbtColors.paper)
                .frame(width: 50, height: 50)
                .background(activo && lleno ? EbtColors.paper : EbtColors.surfaceHigh, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

/// Efectivo, tarjeta, cheque o cortesía, en un solo control.
private struct PosFormaDePago: View {
    let elegida: String
    let onElegir: (String) -> Void

    var body: some View {
        HStack(spacing: 2) {
            ForEach(PosPayment.all, id: \.self) { forma in
                let esta = forma == elegida
                Button { onElegir(forma) } label: {
                    Text(PosPayment.label(forma))
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(esta ? EbtColors.ink : EbtColors.paper)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                        .background(esta ? EbtColors.paper : Color.clear, in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(esta ? [.isSelected] : [])
            }
        }
        .padding(3)
        .background(EbtColors.surfaceHigh, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

private struct PosMonto: View {
    private let texto: String
    private let elegido: Bool
    private let accion: () -> Void

    init(_ texto: String, elegido: Bool, accion: @escaping () -> Void) {
        self.texto = texto
        self.elegido = elegido
        self.accion = accion
    }

    var body: some View {
        Button(action: accion) {
            Text(texto)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                .overlay {
                    RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous)
                        .strokeBorder(elegido ? EbtColors.paper : EbtColors.borderStrong, lineWidth: elegido ? 2.5 : 1)
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(elegido ? [.isSelected] : [])
    }
}

/// «Otro»: cuánto entregó el cliente, con teclas grandes.
private struct PosTecleaRecibido: View {
    let total: Double
    let onListo: (Double) -> Void

    @State private var texto = ""

    private var monto: Double { Double(texto) ?? 0 }

    var body: some View {
        EbtScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: EbtDimens.gap) {
                    HStack(alignment: .top) {
                        cifra("Recibido", texto.isEmpty ? "$0" : "$\(texto)", EbtColors.paper)
                        cifra(
                            monto < total ? "Falta" : "Cambio",
                            EbtFormat.moneyCorto(abs(monto - total)),
                            monto < total ? EbtColors.muted : EbtColors.success
                        )
                    }
                    PosAmountKeypad(value: $texto)
                    EbtPrimaryButton("Listo", isEnabled: monto + 0.005 >= total) { onListo(monto) }
                }
                .padding(20)
                .padding(.top, 10)
            }
        }
        .presentationDetents([.height(500), .large])
        .presentationDragIndicator(.visible)
    }

    private func cifra(_ nombre: String, _ valor: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(nombre).font(.footnote.weight(.medium)).foregroundStyle(EbtColors.muted)
            Text(valor).font(EbtTipo.pantalla).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Venta terminada

private struct PosDoneStep: View {

    let sale: PosSale
    @ObservedObject var shift: PosShiftViewModel
    let onNueva: () -> Void

    @State private var printing = false
    @State private var printed = false
    @State private var printMessage: String?

    var body: some View {
        EbtPaneles {
            VStack(alignment: .leading, spacing: 6) {
                Image(systemName: sale.pending ? "clock.arrow.circlepath" : "checkmark")
                    .font(.system(size: 26, weight: .heavy))
                    .foregroundStyle(.white)
                    .frame(width: 56, height: 56)
                    .background(Color(ebtHex: sale.pending ? 0x8A5A00 : 0x0F7A43), in: Circle())
                    .accessibilityHidden(true)
                    .padding(.bottom, 8)
                Text(sale.pending ? "Venta guardada sin red" : "Venta hecha")
                    .font(EbtTipo.pantalla)
                    .foregroundStyle(EbtColors.paper)
                Text("\(sale.quantity) × \(sale.offerName) · \(PosPayment.label(sale.paymentMethod)) · \(EbtFormat.moneyCorto(sale.total))")
                    .font(.body)
                    .foregroundStyle(EbtColors.muted)
                if let folio = sale.localizador ?? sale.pendingReference {
                    Text("Folio \(EbtFormat.folio(folio))")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(EbtColors.paper)
                        .textSelection(.enabled)
                }
                if sale.pending {
                    Text("Se envía sola al volver la red y ahí se emiten los boletos.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
            }
            .padding(.vertical, EbtDimens.gapSmall)
            if let change = sale.change, change > 0 {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Cambio")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(EbtColors.muted)
                    Text(EbtFormat.moneyCorto(change))
                        .font(EbtTipo.heroe)
                        .foregroundStyle(EbtColors.success)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                .accessibilityElement(children: .combine)
            }
            if !sale.tickets.isEmpty { boletos }
        } derecha: {
            if let printMessage {
                Text(printMessage)
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(printed ? EbtColors.success : EbtColors.danger)
            }
        } pie: {
            EbtPrimaryButton("Nueva venta", action: onNueva)
            EbtSecondaryButton(
                printing ? "Imprimiendo…" : printed ? "Imprimir otra copia" : queSale,
                isEnabled: !printing
            ) {
                Task { await sendToPrinter() }
            }
        }
        .task(id: sale.issuedAt) { await shift.refreshSummary() }
    }

    /// Con la venta ya emitida salen los boletos; sin red, solo el recibo pendiente.
    private var queSale: String {
        sale.tickets.isEmpty ? "Imprimir recibo" : sale.tickets.count == 1 ? "Imprimir boleto" : "Imprimir boletos"
    }

    private var boletos: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Boletos")
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
                .padding(.bottom, 4)
            ForEach(sale.tickets) { ticket in
                VStack(alignment: .leading, spacing: 2) {
                    Text(ticket.code)
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                    if let seat = ticket.seatInfo, !seat.isEmpty {
                        Text(seat).font(.footnote).foregroundStyle(EbtColors.muted)
                    }
                }
                .padding(.vertical, 10)
                EbtDivider()
            }
        }
    }

    @MainActor
    private func sendToPrinter() async {
        printing = true
        let error = await shift.printSale(sale)
        printing = false
        printed = error == nil
        printMessage = error ?? (sale.tickets.isEmpty ? "El recibo salió por la impresora." : "Listo: salió por la impresora.")
    }
}
