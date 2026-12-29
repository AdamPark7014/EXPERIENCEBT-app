import SwiftUI

struct PosTicketsUiState: Equatable, Sendable {
    var query = ""
    var loading = false
    var searched = false
    var error: String?
    var forbidden = false
    var offline = false
    var results: [PosWillCallOrder] = []
    var scanning = false
    var scanResult: PosScanResult?
    var busyOrderId: String?
    var aviso: PosResultado?
    /// La compra de la que habla el aviso: se pinta en su tarjeta, junto al botón que se tocó.
    var avisoOrderId: String?
    /// Venta que se va a anular; nil = hoja cerrada.
    var anular: PosAnulable?
    var anulando = false
    var anularError: String?
}

/// Will call, reimpresión y anulación.
///
/// Dos caminos al mismo sitio: teclear lo que el cliente diga (nombre, correo,
/// folio o código) o leer el código del recibo con la cámara. De ahí se entrega
/// el boleto, se vuelve a imprimir o se anula la venta.
final class PosTicketsViewModel: ObservableObject {

    @Published private(set) var state = PosTicketsUiState()

    private let repository = PosRepository()

    /// Borrar lo escrito regresa a las últimas ventas. El campo también avisa sin cambios al tomar el foco.
    func setQuery(_ value: String) {
        guard value != state.query else { return }
        if value.trimmingCharacters(in: .whitespaces).isEmpty { state = PosTicketsUiState() } else { state.query = value }
    }

    @MainActor
    func search(organizationId: String?) async {
        await buscar(state.query.trimmingCharacters(in: .whitespacesAndNewlines), organizationId: organizationId)
    }

    /// Una de las últimas ventas: en el campo se ve el folio corto y se busca por el completo.
    @MainActor
    func abrirVenta(_ venta: PosRecentSale, organizationId: String?) async {
        guard let publico = venta.publicId else { return }
        state.query = EbtFormat.folio(publico)
        await buscar(publico, organizationId: organizationId)
    }

    @MainActor
    private func buscar(_ query: String, organizationId: String?) async {
        guard query.count >= 3 else {
            report("Escribe al menos 3 caracteres para buscar.", isError: true)
            return
        }
        empezar()
        do {
            let results = try await repository.willCall(query: query, organizationId: organizationId)
            state.loading = false
            state.results = results
            state.searched = true
            state.scanResult = nil
        } catch {
            fallo(error)
        }
    }

    private func empezar() {
        state.scanning = false
        state.loading = true
        state.error = nil
        state.forbidden = false
        state.offline = false
        state.aviso = nil
    }

    private func fallo(_ error: Error) {
        state.loading = false
        state.searched = true
        state.results = []
        state.scanResult = nil
        state.forbidden = error.isForbidden
        state.offline = error.isOffline
        state.error = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
    }

    func openScanner() {
        state.scanning = true
        state.aviso = nil
        state.scanResult = nil
    }

    func closeScanner() {
        state.scanning = false
    }

    @MainActor
    func onScanned(terminalId: String, code: String) async {
        empezar()
        do {
            let result = try await repository.scan(terminalId: terminalId, barcode: code)
            state.loading = false
            state.scanResult = result
            state.results = []
            state.searched = true
        } catch {
            fallo(error)
        }
    }

    /// Registra la entrega y luego imprime: antes de eso la puerta no acepta el papel. `imprimir` nil: sin impresora.
    @MainActor
    func entregar(orderId: String, cashierId: String, terminalId: String, imprimir: (@MainActor () async -> String?)?) async {
        guard state.busyOrderId == nil else { return }
        state.busyOrderId = orderId
        state.aviso = nil
        do {
            let entrega = try await repository.fulfillWillCall(orderId: orderId, cashierId: cashierId, terminalId: terminalId)
            let cuando = entrega.pickedUpAt ?? ISO8601DateFormatter().string(from: Date())
            cambiar(orderId) { $0.pickedUpAt = cuando }
            if state.scanResult?.orderId == orderId { state.scanResult?.pickedUpAt = cuando }
            if entrega.yaEntregada {
                let fecha = fechaDeEntrega(cuando).map { " el \($0)" } ?? ""
                report("Esta compra ya se había entregado\(fecha). No se imprimió.", isError: true, orderId: orderId)
            } else if let imprimir {
                if let error = await imprimir() {
                    report("Entrega registrada, pero no se imprimió. \(error) Usa Reimprimir.", isError: true, orderId: orderId)
                } else {
                    report("Entrega registrada e impresa.", isError: false, orderId: orderId)
                }
            } else {
                report("Entrega registrada.", isError: false, orderId: orderId)
            }
        } catch {
            report(error.toUserMessage(), isError: true, orderId: orderId)
        }
        state.busyOrderId = nil
    }

    private func cambiar(_ orderId: String, _ cambio: (inout PosWillCallOrder) -> Void) {
        guard let indice = state.results.firstIndex(where: { $0.orderId == orderId }) else { return }
        cambio(&state.results[indice])
    }

    func pedirAnular(_ venta: PosAnulable?) {
        guard !state.anulando else { return }
        state.anular = venta
        state.anularError = nil
    }

    /// - Returns: si la venta quedó anulada.
    @MainActor
    func anular(sessionId: String, cashierId: String, pin: String) async -> Bool {
        guard let venta = state.anular, !state.anulando else { return false }
        state.anulando = true
        state.anularError = nil
        defer { state.anulando = false }
        do {
            try await repository.anular(orderId: venta.orderId, sessionId: sessionId, cashierId: cashierId, managerPin: pin)
        } catch {
            state.anularError = error.toUserMessage()
            return false
        }
        state.anular = nil
        cambiar(venta.orderId) { $0.orderStatus = "REFUNDED" }
        if state.scanResult?.orderId == venta.orderId {
            state.scanResult?.orderStatus = "REFUNDED"
            state.scanResult?.status = "REFUNDED"
            state.scanResult?.valid = false
        }
        report("Venta anulada. \(venta.devolucion(EbtFormat.money(venta.total)))", isError: false, orderId: venta.orderId)
        return true
    }

    func report(_ message: String, isError: Bool, orderId: String? = nil) {
        state.aviso = PosResultado(texto: message, esError: isError)
        state.avisoOrderId = orderId
    }

    func setBusy(_ orderId: String?) {
        state.busyOrderId = orderId
    }
}

struct PosTicketsScreen: View {

    @ObservedObject var shift: PosShiftViewModel
    @ObservedObject var viewModel: PosTicketsViewModel
    let onImpresora: () -> Void

    private var state: PosTicketsUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }
    private var terminalId: String { shiftState.terminal?.id ?? "" }
    private var recientes: [PosRecentSale] { (shiftState.summary?.recent ?? []).filter { $0.publicId != nil } }

    private var acciones: PosAcciones {
        PosAcciones(
            conImpresora: shift.hayImpresora,
            aviso: state.aviso,
            avisoOrderId: state.avisoOrderId,
            onPrint: { orderId in Task { await reprint(orderId) } },
            onDeliver: { orderId in Task { await entregar(orderId) } },
            onAnular: { viewModel.pedirAnular($0) }
        )
    }

    var body: some View {
        if state.scanning {
            PosBarcodeScanner(
                title: "Leer código",
                hint: "Sirve el código del recibo o el del boleto.",
                onResult: { code in
                    Task { await viewModel.onScanned(terminalId: terminalId, code: code) }
                },
                onClose: { viewModel.closeScanner() }
            )
        } else {
            list
                .sheet(item: Binding(get: { viewModel.state.anular }, set: { if $0 == nil { viewModel.pedirAnular(nil) } })) { venta in
                    PosAnularHoja(venta: venta, enviando: state.anulando, error: state.anularError) {
                        viewModel.pedirAnular(nil)
                    } onAnular: { pin in
                        Task { await anular(pin) }
                    }
                }
        }
    }

    private var list: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtBuscador(
                    "Nombre, correo, folio o código",
                    text: Binding(get: { viewModel.state.query }, set: { viewModel.setQuery($0) }),
                    onSubmit: buscar
                )

                HStack(spacing: EbtDimens.gapSmall) {
                    EbtPrimaryButton("Buscar", isLoading: state.loading, action: buscar)
                    EbtSecondaryButton("Escanear") { viewModel.openScanner() }
                }

                if let aviso = state.aviso, state.avisoOrderId == nil { PosResultadoView(aviso: aviso) }
                if !shift.hayImpresora, !state.results.isEmpty || state.scanResult != nil { sinImpresora }

                results
            }
            .padding(EbtDimens.gutter)
            .columna(860)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var sinImpresora: some View {
        EbtCard {
            HStack(spacing: EbtDimens.gap) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Sin impresora conectada").font(.headline).foregroundStyle(EbtColors.paper)
                    Text("Puedes registrar la entrega sin imprimir.").font(.footnote).foregroundStyle(EbtColors.muted)
                }
                Spacer(minLength: 0)
                EbtTextButton("Conectar", action: onImpresora)
            }
        }
    }

    @ViewBuilder
    private var results: some View {
        if state.loading && state.results.isEmpty {
            EbtLoading("Buscando…")
        } else if state.forbidden {
            EbtForbidden("las órdenes de este evento")
        } else if state.offline {
            EbtOffline(pending: shiftState.pending) { buscar() }
        } else if let error = state.error {
            EbtError(error) { buscar() }
        } else if let scan = state.scanResult {
            PosScanResultCard(result: scan, busy: state.busyOrderId != nil, acciones: acciones)
        } else if !state.results.isEmpty {
            ForEach(state.results) { order in
                PosWillCallCard(order: order, busy: state.busyOrderId == order.orderId, acciones: acciones)
            }
        } else if state.searched {
            EbtEmpty(
                "Sin resultados",
                body: "No hay órdenes que coincidan con lo que escribiste. Prueba con el folio completo o el correo."
            )
        } else if !recientes.isEmpty {
            ultimasVentas
        } else {
            EbtEmpty(
                "Busca al comprador",
                body: "Para entregar o reimprimir boletos ya vendidos."
            )
        }
    }

    private var ultimasVentas: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Últimas ventas del turno", subtitle: "Toca una para reimprimirla o anularla.")
            EbtCard(padding: 0) {
                ForEach(Array(recientes.enumerated()), id: \.element.id) { indice, venta in
                    if indice > 0 { EbtDivider() }
                    EbtRow(
                        title: EbtFormat.money(venta.total),
                        subtitle: "\(venta.quantity == 1 ? "1 boleto" : "\(venta.quantity) boletos") · \(PosPayment.label(venta.paymentMethod))",
                        meta: [EbtFormat.time(venta.createdAt), venta.publicId.map { "Folio \(EbtFormat.folio($0))" }]
                            .compactMap { $0 }.joined(separator: " · "),
                        action: { Task { await viewModel.abrirVenta(venta, organizationId: shiftState.organizationId) } }
                    )
                }
            }
        }
    }

    private func buscar() {
        Task { await viewModel.search(organizationId: shiftState.organizationId) }
    }

    @MainActor
    private func entregar(_ orderId: String) async {
        var imprimir: (@MainActor () async -> String?)?
        if shift.hayImpresora { imprimir = { await shift.printOrder(orderId: orderId) } }
        await viewModel.entregar(orderId: orderId, cashierId: shiftState.cashierId, terminalId: terminalId, imprimir: imprimir)
    }

    @MainActor
    private func anular(_ pin: String) async {
        let hecho = await viewModel.anular(sessionId: shiftState.shift?.id ?? "", cashierId: shiftState.cashierId, pin: pin)
        if hecho { await shift.refreshSummary() }
    }

    @MainActor
    private func reprint(_ orderId: String) async {
        viewModel.setBusy(orderId)
        let error = await shift.printOrder(orderId: orderId)
        viewModel.setBusy(nil)
        viewModel.report(error ?? "Reimpresión enviada a la impresora.", isError: error != nil, orderId: orderId)
    }
}

/// Lo que se puede hacer con una compra, igual desde la búsqueda que desde un código leído.
private struct PosAcciones {
    let conImpresora: Bool
    let aviso: PosResultado?
    let avisoOrderId: String?
    let onPrint: (String) -> Void
    let onDeliver: (String) -> Void
    let onAnular: (PosAnulable) -> Void
}

private struct PosAccionesDeLaVenta: View {

    let orderId: String
    let vigente: Bool
    let porEntregar: Bool
    let boletos: Int
    let anulable: PosAnulable?
    let busy: Bool
    let acciones: PosAcciones

    var body: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            // Arriba de los botones: abajo lo tapaba la barra de pestañas.
            if let aviso = acciones.aviso, acciones.avisoOrderId == orderId { PosResultadoView(aviso: aviso) }
            if vigente {
                EntregarOReimprimir(
                    porEntregar: porEntregar, boletos: boletos, busy: busy, conImpresora: acciones.conImpresora,
                    onPrint: { acciones.onPrint(orderId) }, onDeliver: { acciones.onDeliver(orderId) }
                )
            }
            if let anulable {
                EbtTextButton("Anular venta", color: EbtColors.danger) { acciones.onAnular(anulable) }
                    .frame(maxWidth: .infinity)
            }
        }
    }
}

/// Anular: qué se devuelve, cómo, y el PIN de gerente.
private struct PosAnularHoja: View {

    let venta: PosAnulable
    let enviando: Bool
    let error: String?
    let onCerrar: () -> Void
    let onAnular: (String) -> Void

    @State private var pin = ""

    var body: some View {
        EbtHoja(
            titulo: "Anular venta",
            subtitulo: detalle,
            accion: "Anular \(EbtFormat.money(venta.total))",
            activa: pin.count >= 4,
            cargando: enviando,
            peligro: true,
            error: error,
            onAccion: { onAnular(pin) },
            onCerrar: onCerrar
        ) {
            EbtCard {
                Text(venta.devolucion(EbtFormat.money(venta.total))).font(.headline).foregroundStyle(EbtColors.paper)
                Text("Los boletos dejan de servir y vuelven a la venta. No se puede deshacer. Para cambiar boletos, anula aquí y cobra una venta nueva.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                    .padding(.top, 4)
            }
            EbtTextField(
                "PIN de gerente",
                text: Binding(get: { pin }, set: { pin = String($0.filter(\.isNumber).prefix(8)) }),
                isSecure: true,
                isEnabled: !enviando,
                keyboard: .numberPad,
                submitLabel: .done
            )
        }
        .presentationDetents([.large])
    }

    private var detalle: String {
        var partes: [String] = []
        if let nombre = venta.buyerName, !nombre.isEmpty, nombre.caseInsensitiveCompare("Taquilla") != .orderedSame { partes.append(nombre) }
        partes.append(venta.boletos == 1 ? "1 boleto" : "\(venta.boletos) boletos")
        if let publico = venta.publicId { partes.append("folio \(EbtFormat.folio(publico))") }
        return partes.joined(separator: " · ")
    }
}

// MARK: - Tarjetas

private struct PosWillCallCard: View {

    let order: PosWillCallOrder
    let busy: Bool
    let acciones: PosAcciones

    var body: some View {
        EbtCard {
            HStack(alignment: .top, spacing: EbtDimens.gap) {
                if let nombre = order.buyerName, !nombre.isEmpty { EbtAvatar(nombre: nombre) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(order.buyerName?.isEmpty == false ? (order.buyerName ?? "") : "Sin nombre")
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    // La taquilla inventa un correo cuando el comprador no lo da: no le dice nada a nadie.
                    if let email = order.buyerEmail, !email.hasSuffix(".local") {
                        Text(email)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                    if let publicId = order.publicId {
                        Text("Folio \(EbtFormat.folio(publicId))")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
                Spacer(minLength: EbtDimens.gapSmall)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(EbtFormat.money(order.total))
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    Text(order.tickets.count == 1 ? "1 boleto" : "\(order.tickets.count) boletos")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.faint)
                }
            }

            if let evento = order.eventTitle {
                Text([evento, EbtFormat.parseDate(order.eventStartsAt).map(EbtFormat.diaCorto)].compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                    .padding(.top, EbtDimens.gapSmall)
            }

            HStack(spacing: EbtDimens.gapSmall) {
                if !order.vigente {
                    EbtChip(EbtFormat.statusLabel(order.orderStatus), tone: .danger)
                } else if order.porEntregar {
                    EbtChip("Por entregar", tone: .warning)
                } else if let fecha = fechaDeEntrega(order.pickedUpAt) {
                    EbtChip("Entregado el \(fecha)", tone: .success)
                }
                if let channel = order.channel {
                    EbtChip(channelLabel(channel), tone: .neutral)
                }
            }
            .padding(.top, EbtDimens.gapSmall)

            if !order.tickets.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(order.tickets.prefix(6)) { ticket in
                        Text(ticketLine(ticket))
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                    if order.tickets.count > 6 {
                        Text("y \(order.tickets.count - 6) más")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
                .padding(.top, EbtDimens.gapSmall)
            }

            PosAccionesDeLaVenta(
                orderId: order.orderId, vigente: order.vigente, porEntregar: order.porEntregar, boletos: order.tickets.count,
                anulable: order.anulable, busy: busy, acciones: acciones
            )
                .padding(.top, EbtDimens.gap)
        }
    }

    private func ticketLine(_ ticket: PosWillCallTicket) -> String {
        var parts: [String] = [ticket.code]
        if let seat = ticket.seatInfo, !seat.isEmpty { parts.append(seat) }
        if order.vigente, let status = ticket.status, !status.isEmpty { parts.append(EbtFormat.statusLabel(status)) }
        return parts.joined(separator: " · ")
    }
}

/// «28 dic, 09:41»
private func fechaDeEntrega(_ iso: String?) -> String? {
    guard let fecha = EbtFormat.parseDate(iso) else { return nil }
    return "\(EbtFormat.diaCorto(fecha)), \(EbtFormat.time(iso) ?? "")"
}

/// Un solo camino a la vez: lo que falta entregar se entrega y se imprime; lo demás solo se reimprime.
private struct EntregarOReimprimir: View {

    let porEntregar: Bool
    let boletos: Int
    let busy: Bool
    let conImpresora: Bool
    let onPrint: () -> Void
    let onDeliver: () -> Void

    @State private var revisado = false

    var body: some View {
        if porEntregar {
            VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                Button { revisado.toggle() } label: {
                    HStack(spacing: EbtDimens.gap) {
                        Image(systemName: revisado ? "checkmark.square.fill" : "square").font(.title3)
                        Text("Ya revisé su identificación y el nombre coincide")
                            .font(.subheadline)
                            .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(EbtColors.paper)
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(busy)
                .accessibilityAddTraits(revisado ? .isSelected : [])
                EbtPrimaryButton(titulo, isEnabled: revisado && !busy, isLoading: busy, action: onDeliver)
            }
        } else {
            EbtSecondaryButton(busy ? "Imprimiendo…" : "Reimprimir", isEnabled: !busy && conImpresora, action: onPrint)
        }
    }

    private var titulo: String {
        guard conImpresora else { return "Entregar sin imprimir" }
        switch boletos {
        case 0: return "Entregar e imprimir"
        case 1: return "Entregar e imprimir 1 boleto"
        default: return "Entregar e imprimir \(boletos) boletos"
        }
    }
}

private struct PosScanResultCard: View {

    let result: PosScanResult
    let busy: Bool
    let acciones: PosAcciones

    var body: some View {
        EbtCard {
            EbtEyebrow("Código leído")
            Text(result.eventTitle?.isEmpty == false ? (result.eventTitle ?? "Boleto") : "Boleto")
                .font(.headline)
                .foregroundStyle(EbtColors.paper)
            if let seat = result.seatInfo {
                Text(seat)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
            }
            HStack(spacing: EbtDimens.gapSmall) {
                EbtChip(
                    result.porEntregar ? "Por entregar" : result.valid ? "Válido" : EbtFormat.statusLabel(result.status),
                    tone: result.valid && !result.porEntregar ? .success : .warning
                )
                if let publicId = result.publicId {
                    EbtChip("Folio \(EbtFormat.folio(publicId))", tone: .neutral)
                }
            }
            .padding(.top, EbtDimens.gapSmall)
            if let total = result.total {
                Text("Total de la orden: \(EbtFormat.money(total))")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                    .padding(.top, EbtDimens.gapSmall)
            }
            actions
                .padding(.top, EbtDimens.gap)
        }
    }

    @ViewBuilder
    private var actions: some View {
        if let orderId = result.orderId, !orderId.isEmpty {
            PosAccionesDeLaVenta(
                orderId: orderId, vigente: ordenVigente(result.orderStatus), porEntregar: result.porEntregar, boletos: result.boletos,
                anulable: result.anulable, busy: busy, acciones: acciones
            )
        } else {
            Text("Este código no está ligado a una orden, así que no hay recibo que reimprimir.")
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
        }
    }
}
