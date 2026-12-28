import SwiftUI

struct ChannelsUiState: Equatable, Sendable {
    var load = LoadState()
    var hub: EventHub?
    var health: [ChannelHealth] = []
    var healthForbidden = false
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
        state.hub = Memoria.shared.leer("hub:\(eventId)")
        state.health = Memoria.shared.leer("canales:\(eventId)") ?? []
        await load(eventId: eventId, initial: true)
    }

    @MainActor
    func load(eventId: String, initial: Bool) async {
        state.load = LoadState(loading: initial && state.hub == nil, refreshing: !initial)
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
            Memoria.shared.guardar(health, en: "canales:\(eventId)")
        } catch {
            state.load = LoadState(error)
        }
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
            RepartoSheet(eventId: event.id, evento: state.hub?.event ?? [:], capacidad: capacity ?? 0) {
                showAllocate = false
                await viewModel.load(eventId: event.id, initial: false)
            } onDismiss: { showAllocate = false }
        }
    }

    private var content: some View {
        let channels = state.hub?.channels ?? []
        let totalRevenue = channels.reduce(0.0) { $0 + channelRevenue($1) }

        return ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                EbtCifraPrincipal(
                    label: "Vendido en todos los canales",
                    value: EbtFormat.moneyCorto(totalRevenue, currency: currency),
                    oscura: true,
                    datos: [
                        JsonMaps.int(inventory, "sold").map { EbtDato("Vendidos", EbtFormat.int($0)) },
                        JsonMaps.int(inventory, "available").map { EbtDato("Disponibles", EbtFormat.int($0)) },
                        JsonMaps.num(inventory, "occupancyPercent").map { EbtDato("Ocupación", EbtFormat.percent($0 / 100)) }
                    ]
                )
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()

                EbtCard {
                    EbtSectionHeader(
                        "Venta por canal",
                        subtitle: channels.isEmpty ? "Todavía no hay ventas" : nil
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
            EbtPrimaryButton("Repartir boletos", isEnabled: (capacity ?? 0) > 0) { showAllocate = true }
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            ConsoleNote("Tu cuenta solo puede consultar los canales.")
                .padding(.horizontal, EbtDimens.gutter)
        }
    }
}
