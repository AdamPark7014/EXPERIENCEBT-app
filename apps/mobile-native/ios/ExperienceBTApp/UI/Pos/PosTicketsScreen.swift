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
    var message: String?
    var messageIsError = false
}

/// Will call y reimpresión.
///
/// Dos caminos al mismo sitio: teclear lo que el cliente diga (nombre, correo,
/// folio o código) o leer el código del recibo con la cámara. De ahí se entrega
/// el boleto o se vuelve a imprimir.
final class PosTicketsViewModel: ObservableObject {

    @Published private(set) var state = PosTicketsUiState()

    private let repository = PosRepository()

    func setQuery(_ value: String) {
        state.query = value
    }

    @MainActor
    func search(eventId: String) async {
        let query = state.query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard query.count >= 3 else {
            state.message = "Escribe al menos 3 caracteres para buscar."
            state.messageIsError = true
            return
        }
        state.loading = true
        state.error = nil
        state.forbidden = false
        state.offline = false
        state.message = nil
        do {
            let results = try await repository.willCall(query: query, eventId: eventId)
            state.loading = false
            state.results = results
            state.searched = true
            state.scanResult = nil
        } catch {
            state.loading = false
            state.searched = true
            state.results = []
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
        }
    }

    func openScanner() {
        state.scanning = true
        state.message = nil
        state.scanResult = nil
    }

    func closeScanner() {
        state.scanning = false
    }

    @MainActor
    func onScanned(terminalId: String, code: String) async {
        state.scanning = false
        state.loading = true
        state.message = nil
        state.error = nil
        do {
            let result = try await repository.scan(terminalId: terminalId, barcode: code)
            state.loading = false
            state.scanResult = result
            state.results = []
            state.searched = true
        } catch {
            state.loading = false
            state.searched = true
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
        }
    }

    /// Registra la entrega y luego imprime: antes de eso la puerta no acepta el papel.
    @MainActor
    func entregar(orderId: String, terminalId: String, imprimir: @MainActor () async -> String?) async {
        guard state.busyOrderId == nil else { return }
        state.busyOrderId = orderId
        state.message = nil
        do {
            let entrega = try await repository.fulfillWillCall(orderId: orderId, terminalId: terminalId)
            let cuando = entrega.pickedUpAt ?? ISO8601DateFormatter().string(from: Date())
            state.results = state.results.map { order in
                guard order.orderId == orderId else { return order }
                var updated = order
                updated.pickedUpAt = cuando
                return updated
            }
            if state.scanResult?.orderId == orderId { state.scanResult?.pickedUpAt = cuando }
            if entrega.yaEntregada {
                let fecha = fechaDeEntrega(cuando).map { " el \($0)" } ?? ""
                report("Esta compra ya se había entregado\(fecha). No se imprimió.", isError: true)
            } else if let error = await imprimir() {
                report("Entrega registrada, pero no se imprimió. \(error) Usa Reimprimir.", isError: true)
            } else {
                report("Entrega registrada e impresa.", isError: false)
            }
        } catch {
            report(error.toUserMessage(), isError: true)
        }
        state.busyOrderId = nil
    }

    func report(_ message: String, isError: Bool) {
        state.message = message
        state.messageIsError = isError
    }

    func setBusy(_ orderId: String?) {
        state.busyOrderId = orderId
    }
}

struct PosTicketsScreen: View {

    @ObservedObject var shift: PosShiftViewModel
    @ObservedObject var viewModel: PosTicketsViewModel

    private var state: PosTicketsUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }
    private var terminalId: String { shiftState.terminal?.id ?? "" }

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
        }
    }

    private var list: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtBuscador(
                    "Nombre, correo, folio o código",
                    text: Binding(get: { viewModel.state.query }, set: { viewModel.setQuery($0) }),
                    onSubmit: { Task { await viewModel.search(eventId: shiftState.eventId) } }
                )

                HStack(spacing: EbtDimens.gapSmall) {
                    EbtPrimaryButton("Buscar", isLoading: state.loading) {
                        Task { await viewModel.search(eventId: shiftState.eventId) }
                    }
                    EbtSecondaryButton("Escanear") { viewModel.openScanner() }
                }

                if let message = state.message {
                    EbtCard {
                        Text(message)
                            .font(.subheadline)
                            .foregroundStyle(state.messageIsError ? EbtColors.danger : EbtColors.success)
                    }
                }

                results
            }
            .padding(EbtDimens.gutter)
            .columna(860)
        }
    }

    @ViewBuilder
    private var results: some View {
        if state.loading && state.results.isEmpty {
            EbtLoading("Buscando…")
        } else if state.forbidden {
            EbtForbidden("las órdenes de este evento")
        } else if state.offline {
            EbtOffline(pending: shiftState.pending) {
                Task { await viewModel.search(eventId: shiftState.eventId) }
            }
        } else if let error = state.error {
            EbtError(error) { Task { await viewModel.search(eventId: shiftState.eventId) } }
        } else if let scan = state.scanResult {
            PosScanResultCard(
                result: scan,
                busy: state.busyOrderId != nil,
                onPrint: { orderId in Task { await reprint(orderId) } },
                onDeliver: { orderId in Task { await entregar(orderId) } }
            )
        } else if !state.results.isEmpty {
            ForEach(state.results) { order in
                PosWillCallCard(
                    order: order,
                    busy: state.busyOrderId == order.orderId,
                    onPrint: { Task { await reprint(order.orderId) } },
                    onDeliver: { Task { await entregar(order.orderId) } }
                )
            }
        } else if state.searched {
            EbtEmpty(
                "Sin resultados",
                body: "No hay órdenes que coincidan con lo que escribiste. Prueba con el folio completo o el correo."
            )
        } else {
            EbtEmpty(
                "Busca al comprador",
                body: "Para entregar o reimprimir boletos ya vendidos."
            )
        }
    }

    @MainActor
    private func entregar(_ orderId: String) async {
        await viewModel.entregar(orderId: orderId, terminalId: terminalId) { await shift.printOrder(orderId: orderId) }
    }

    @MainActor
    private func reprint(_ orderId: String) async {
        viewModel.setBusy(orderId)
        let error = await shift.printOrder(orderId: orderId)
        viewModel.setBusy(nil)
        viewModel.report(error ?? "Reimpresión enviada a la impresora.", isError: error != nil)
    }
}

// MARK: - Tarjetas

private struct PosWillCallCard: View {

    let order: PosWillCallOrder
    let busy: Bool
    let onPrint: () -> Void
    let onDeliver: () -> Void

    var body: some View {
        EbtCard {
            HStack(alignment: .top, spacing: EbtDimens.gap) {
                if let nombre = order.buyerName, !nombre.isEmpty { EbtAvatar(nombre: nombre) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(order.buyerName?.isEmpty == false ? (order.buyerName ?? "") : "Sin nombre")
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    if let email = order.buyerEmail {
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

            HStack(spacing: EbtDimens.gapSmall) {
                if order.porEntregar {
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

            EntregarOReimprimir(porEntregar: order.porEntregar, boletos: order.tickets.count, busy: busy, onPrint: onPrint, onDeliver: onDeliver)
                .padding(.top, EbtDimens.gap)
        }
    }

    private func ticketLine(_ ticket: PosWillCallTicket) -> String {
        var parts: [String] = [ticket.code]
        if let seat = ticket.seatInfo, !seat.isEmpty { parts.append(seat) }
        if let status = ticket.status, !status.isEmpty { parts.append(EbtFormat.statusLabel(status)) }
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
            EbtSecondaryButton(busy ? "Imprimiendo…" : "Reimprimir", isEnabled: !busy, action: onPrint)
        }
    }

    private var titulo: String {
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
    let onPrint: (String) -> Void
    let onDeliver: (String) -> Void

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
            EntregarOReimprimir(
                porEntregar: result.porEntregar, boletos: result.boletos, busy: busy,
                onPrint: { onPrint(orderId) }, onDeliver: { onDeliver(orderId) }
            )
        } else {
            Text("Este código no está ligado a una orden, así que no hay recibo que reimprimir.")
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
        }
    }
}
