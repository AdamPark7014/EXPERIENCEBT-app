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
                inventoryCard

                EbtSectionHeader("Venta por canal", subtitle: "\(EbtFormat.money(totalRevenue, currency: currency)) en total")
                    .padding(.horizontal, EbtDimens.gutter)

                if channels.isEmpty {
                    EbtEmpty(
                        "Ningún canal ha vendido",
                        body: "Cuando entren órdenes completadas aparecerá aquí el reparto por canal."
                    )
                } else {
                    ForEach(Array(channels.enumerated()), id: \.offset) { _, row in
                        channelCard(row, totalRevenue: totalRevenue)
                    }
                }

                healthSection
                actionsSection

                ConsoleNote("La reasignación reparte el total que indiques entre los canales según los porcentajes ya configurados para este evento. Esos porcentajes se editan en la consola web.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(eventId: event.id, initial: false) }
    }

    private var inventoryCard: some View {
        EbtCard {
            EbtSectionHeader("Inventario del evento", subtitle: "Base sobre la que se reparte")
            DataRow("Capacidad total", EbtFormat.int(capacity))
            DataRow("Vendidos", EbtFormat.int(JsonMaps.int(inventory, "sold")))
            DataRow("Apartados", EbtFormat.int(JsonMaps.int(inventory, "held")))
            DataRow("Disponibles", EbtFormat.int(JsonMaps.int(inventory, "available")))
            if let occupancy = JsonMaps.num(inventory, "occupancyPercent") {
                DataRow("Ocupación", EbtFormat.percent(occupancy / 100))
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private func channelCard(_ row: JsonObject, totalRevenue: Double) -> some View {
        let revenue = channelRevenue(row)
        let share = totalRevenue > 0 ? revenue / totalRevenue : nil
        return EbtCard {
            EbtSectionHeader(
                channelLabel(JsonMaps.str(row, "channel")),
                subtitle: "\(EbtFormat.int(channelOrders(row))) órdenes completadas"
            ) {
                EbtChip(EbtFormat.money(revenue, currency: currency), tone: .brand)
            }
            if let share {
                DataRow("Participación", EbtFormat.percent(share))
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var healthSection: some View {
        if !state.health.isEmpty {
            EbtSectionHeader("Salud de canales", subtitle: "Cuánto lleva vendido cada canal de lo que tiene asignado")
                .padding(.horizontal, EbtDimens.gutter)
            ForEach(state.health) { row in
                EbtCard {
                    EbtSectionHeader(row.name ?? channelLabel(row.channel)) {
                        EbtChip(EbtFormat.statusLabel(row.status), tone: EbtFormat.statusTone(row.status))
                    }
                    if let allocated = row.allocated { DataRow("Asignados", EbtFormat.int(allocated)) }
                    if let sold = row.sold { DataRow("Vendidos", EbtFormat.int(sold)) }
                    if let remaining = row.remaining { DataRow("Restantes", EbtFormat.int(remaining)) }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        } else if state.healthForbidden {
            ConsoleNote(
                "El detalle de salud por canal necesita permisos que tu cuenta no tiene en este evento.",
                tone: .warning
            )
            .padding(.horizontal, EbtDimens.gutter)
        }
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
