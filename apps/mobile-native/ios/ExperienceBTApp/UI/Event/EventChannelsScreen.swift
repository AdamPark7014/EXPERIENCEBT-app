import SwiftUI

struct ChannelsUiState: Equatable, Sendable {
    var load = LoadState()
    var hub: EventHub?
    var health: [ChannelHealth] = []
    var healthForbidden = false
    var working = false
    var actionError: String?
}

/// Canales de venta del evento.
///
/// El reparto real por canal sale del hub (`channels`, agrupado por canal con su
/// importe y número de órdenes) y del inventario del evento.
/// `channels/{id}/health` se pide también: si responde, sus filas se suman; si
/// no, la pantalla se queda con los datos del hub en vez de fallar.
final class EventChannelsViewModel: ObservableObject {

    @Published private(set) var state = ChannelsUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        await load(eventId: eventId, initial: true)
    }

    @MainActor
    func load(eventId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            let hub = try await repository.hub(eventId: eventId)
            var health: [ChannelHealth] = []
            var denied = false
            do {
                health = try await repository.channelHealth(eventId: eventId)
            } catch {
                denied = error.isForbidden
            }
            state.load = .idle
            state.hub = hub
            state.health = health
            state.healthForbidden = denied
        } catch {
            state.load = LoadState(error)
        }
    }

    /// - Returns: `true` si el reparto quedó guardado.
    @MainActor
    func allocate(eventId: String, totalTickets: Int) async -> Bool {
        state.working = true
        state.actionError = nil
        do {
            try await repository.allocate(eventId: eventId, totalTickets: totalTickets)
            state.working = false
            await load(eventId: eventId, initial: false)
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

struct EventChannelsScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventChannelsViewModel()
    @State private var showAllocate = false

    private var state: ChannelsUiState { viewModel.state }
    private var canWrite: Bool { event.can("event:write") }
    private var inventory: JsonObject { state.hub?.inventory ?? [:] }
    private var capacity: Int? { JsonMaps.int(inventory, "total") }

    private var currency: String {
        let raw = JsonMaps.str(state.hub?.event ?? [:], "currency")
        return raw.isEmpty ? "MXN" : raw
    }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.hub != nil,
            what: "los canales de este evento",
            onRetry: { Task { await viewModel.load(eventId: event.id, initial: false) } }
        ) {
            content
        }
        .task(id: event.id) { await viewModel.bind(eventId: event.id) }
        .sheet(isPresented: $showAllocate) {
            AllocateSheet(
                suggested: capacity,
                working: state.working,
                error: state.actionError,
                onDismiss: {
                    showAllocate = false
                    viewModel.clearActionError()
                },
                onConfirm: { total in
                    Task {
                        if await viewModel.allocate(eventId: event.id, totalTickets: total) {
                            showAllocate = false
                        }
                    }
                }
            )
        }
    }

    private var content: some View {
        let channels = state.hub?.channels ?? []
        let totalRevenue = channels.reduce(0.0) { $0 + channelRevenue($1) }

        return ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                EbtTarjetaAforo(titulo: "Boletos del evento", linea: "\(EbtFormat.int(capacity)) para repartir entre los canales", inventario: inventory)
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()

                EbtCard {
                    EbtSectionHeader(
                        "Venta por canal",
                        subtitle: channels.isEmpty ? "Todavía no hay ventas" : "\(EbtFormat.moneyCorto(totalRevenue, currency: currency)) en total"
                    )
                    ForEach(Array(channels.sorted { channelRevenue($0) > channelRevenue($1) }.enumerated()), id: \.offset) { _, row in
                        EbtBarra(
                            nombre: channelLabel(JsonMaps.str(row, "channel")),
                            valor: EbtFormat.moneyCorto(channelRevenue(row), currency: currency),
                            ratio: totalRevenue > 0 ? channelRevenue(row) / totalRevenue : 0,
                            detalle: "\(EbtFormat.int(channelOrders(row))) órdenes"
                        )
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()

                healthSection
                actionsSection

                ConsoleNote("La reasignación reparte el total que indiques entre los canales según los porcentajes ya configurados para este evento. Esos porcentajes se editan en la consola web.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(eventId: event.id, initial: false) }
    }

    @ViewBuilder
    private var healthSection: some View {
        if !state.health.isEmpty {
            EbtCard {
                EbtSectionHeader("Boletos por canal", subtitle: "Cuánto lleva vendido cada uno de lo que tiene asignado")
                ForEach(state.health) { row in saludDeCanal(row) }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        } else if state.healthForbidden {
            ConsoleNote(
                "El detalle de salud por canal necesita permisos que tu cuenta no tiene en este evento.",
                tone: .warning
            )
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func saludDeCanal(_ row: ChannelHealth) -> some View {
        let vendidos = row.sold ?? 0
        let ratio = row.allocated.flatMap { $0 > 0 ? Double(vendidos) / Double($0) : nil } ?? 0
        return EbtBarra(
            nombre: channelLabel(row.name ?? row.channel),
            valor: EbtFormat.percent(ratio),
            ratio: ratio,
            detalle: "\(EbtFormat.int(row.sold)) de \(EbtFormat.int(row.allocated))" + (row.remaining.map { ", quedan \(EbtFormat.int($0))" } ?? "")
        )
    }

    @ViewBuilder
    private var actionsSection: some View {
        if canWrite {
            EbtPrimaryButton("Reasignar inventario", isEnabled: !state.working) { showAllocate = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Tu cuenta solo puede consultar los canales.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }
}

// MARK: - Reasignar

private struct AllocateSheet: View {

    let suggested: Int?
    let working: Bool
    let error: String?
    let onDismiss: () -> Void
    let onConfirm: (Int) -> Void

    @State private var text: String
    @State private var confirming = false

    init(
        suggested: Int?,
        working: Bool,
        error: String?,
        onDismiss: @escaping () -> Void,
        onConfirm: @escaping (Int) -> Void
    ) {
        self.suggested = suggested
        self.working = working
        self.error = error
        self.onDismiss = onDismiss
        self.onConfirm = onConfirm
        _text = State(initialValue: suggested.map(String.init) ?? "")
    }

    private var parsed: Int? { Int(text.trimmingCharacters(in: .whitespacesAndNewlines)) }
    private var isValid: Bool { (parsed ?? -1) >= 0 }

    var body: some View {
        if confirming, let parsed {
            ConsoleFormSheet(
                title: "Confirmar reasignación",
                confirmLabel: "Sí, reasignar",
                working: working,
                onConfirm: { onConfirm(parsed) },
                onDismiss: { if !working { confirming = false } }
            ) {
                Text("Se repartirán \(EbtFormat.int(parsed)) boletos entre los canales configurados. El reparto anterior se sobrescribe.")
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
                title: "Reasignar inventario",
                confirmLabel: "Continuar",
                isConfirmEnabled: isValid,
                working: working,
                onConfirm: { confirming = true },
                onDismiss: onDismiss
            ) {
                EbtTextField(
                    "Boletos a repartir",
                    text: Binding(
                        get: { text },
                        set: { text = String($0.filter(\.isNumber).prefix(7)) }
                    ),
                    error: (!text.isEmpty && !isValid) ? "Escribe un número entero" : nil,
                    hint: suggested.map { "Capacidad del evento: \(EbtFormat.int($0))" } ?? "Número entero",
                    keyboard: .numberPad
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
