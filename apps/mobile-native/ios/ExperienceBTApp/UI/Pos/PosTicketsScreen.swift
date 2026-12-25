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

    @MainActor
    func fulfill(orderId: String, terminalId: String) async {
        guard state.busyOrderId == nil else { return }
        state.busyOrderId = orderId
        state.message = nil
        do {
            try await repository.fulfillWillCall(orderId: orderId, terminalId: terminalId)
            state.busyOrderId = nil
            state.message = "Boletos marcados como entregados."
            state.messageIsError = false
            state.results = state.results.map { order in
                guard order.orderId == orderId, order.pickedUpAt == nil else { return order }
                var updated = order
                updated.pickedUpAt = ISO8601DateFormatter().string(from: Date())
                return updated
            }
        } catch {
            state.busyOrderId = nil
            state.message = error.toUserMessage()
            state.messageIsError = true
        }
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
    @StateObject private var viewModel = PosTicketsViewModel()

    @FocusState private var queryFocused: Bool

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
                EbtSectionHeader("Entregar boletos", subtitle: "Busca al comprador para entregar o reimprimir boletos ya vendidos.")

                EbtTextField(
                    "Nombre, correo, folio o código",
                    text: Binding(get: { viewModel.state.query }, set: { viewModel.setQuery($0) }),
                    submitLabel: .search,
                    focused: $queryFocused,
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
                onDeliver: { orderId in Task { await viewModel.fulfill(orderId: orderId, terminalId: terminalId) } }
            )
        } else if !state.results.isEmpty {
            ForEach(state.results) { order in
                PosWillCallCard(
                    order: order,
                    busy: state.busyOrderId == order.orderId,
                    onPrint: { Task { await reprint(order.orderId) } },
                    onDeliver: { Task { await viewModel.fulfill(orderId: order.orderId, terminalId: terminalId) } }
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
                body: "Escribe su nombre, correo, folio o el código del boleto. También puedes leer el código del recibo con la cámara."
            )
        }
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
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(order.buyerName?.isEmpty == false ? (order.buyerName ?? "") : "Sin nombre")
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    if let email = order.buyerEmail {
                        Text(email)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                    if let publicId = order.publicId {
                        Text("Folio \(publicId)")
                            .font(.caption2)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
                Spacer(minLength: EbtDimens.gapSmall)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(EbtFormat.money(order.total))
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    Text("\(order.tickets.count) boletos")
                        .font(.caption2)
                        .foregroundStyle(EbtColors.faint)
                }
            }

            HStack(spacing: EbtDimens.gapSmall) {
                if order.delivered {
                    EbtChip(deliveredLabel, tone: .success)
                } else {
                    EbtChip("Sin entregar", tone: .warning)
                }
                if let channel = order.channel {
                    EbtChip(channel, tone: .neutral)
                }
            }
            .padding(.top, EbtDimens.gapSmall)

            if !order.tickets.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(order.tickets.prefix(6)) { ticket in
                        Text(ticketLine(ticket))
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                    if order.tickets.count > 6 {
                        Text("y \(order.tickets.count - 6) más")
                            .font(.caption2)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
                .padding(.top, EbtDimens.gapSmall)
            }

            HStack(spacing: EbtDimens.gapSmall) {
                EbtPrimaryButton(
                    order.delivered ? "Entregado" : "Entregar",
                    isEnabled: !order.delivered && !busy,
                    isLoading: busy,
                    action: onDeliver
                )
                EbtSecondaryButton("Reimprimir", isEnabled: !busy, action: onPrint)
            }
            .padding(.top, EbtDimens.gap)
        }
    }

    private var deliveredLabel: String {
        guard let time = EbtFormat.time(order.pickedUpAt) else { return "Entregado" }
        return "Entregado \(time)"
    }

    private func ticketLine(_ ticket: PosWillCallTicket) -> String {
        var parts: [String] = [ticket.code]
        if let seat = ticket.seatInfo, !seat.isEmpty { parts.append(seat) }
        if let status = ticket.status, !status.isEmpty { parts.append(EbtFormat.statusLabel(status)) }
        return parts.joined(separator: " · ")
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
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
            }
            HStack(spacing: EbtDimens.gapSmall) {
                EbtChip(
                    result.valid ? "Válido" : EbtFormat.statusLabel(result.status),
                    tone: result.valid ? .success : .warning
                )
                if let publicId = result.publicId {
                    EbtChip("Folio \(publicId)", tone: .neutral)
                }
            }
            .padding(.top, EbtDimens.gapSmall)
            if let total = result.total {
                Text("Total de la orden: \(EbtFormat.money(total))")
                    .font(.caption)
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
            HStack(spacing: EbtDimens.gapSmall) {
                EbtPrimaryButton("Reimprimir", isLoading: busy) { onPrint(orderId) }
                EbtSecondaryButton("Entregar", isEnabled: !busy) { onDeliver(orderId) }
            }
        } else {
            Text("Este código no está ligado a una orden, así que no hay recibo que reimprimir.")
                .font(.caption)
                .foregroundStyle(EbtColors.faint)
        }
    }
}
