import SwiftUI

struct OverviewUiState: Equatable, Sendable {
    var load = LoadState()
    var hub: EventHub?
    var live: AforoSnapshot?
    var executive: ExecutiveMetrics?
}

/// Resumen del evento.
///
/// El núcleo son los datos de `events/manage/{id}/hub`, que SÍ vienen por
/// evento: inventario y ventas agrupadas por canal. El aforo en vivo se pide
/// aparte y su bloque desaparece si responde 403 —un promotor sin
/// `analytics:read` no puede verlo y eso no es motivo para romper la pantalla—.
/// Lo mismo con `metrics/executive`, que además es de toda la organización.
final class EventOverviewViewModel: ObservableObject {

    @Published private(set) var state = OverviewUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String, organizationId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        await load(eventId: eventId, organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(eventId: String, organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            let hub = try await repository.hub(eventId: eventId)
            // Los dos bloques opcionales se piden después y por separado: que
            // falten no invalida el resumen.
            let live = try? await repository.accessLive(organizationId: organizationId, eventId: eventId)
            let executive = try? await repository.executive(organizationId: organizationId, eventId: eventId)
            state.load = .idle
            state.hub = hub
            state.live = live
            state.executive = executive
        } catch {
            state.load = LoadState(error)
        }
    }
}

struct EventOverviewScreen: View {

    @Environment(\.enMenu) private var enMenu

    let event: EventCard
    let visibleModules: Set<String>
    let onOpenModule: (String) -> Void

    @StateObject private var viewModel = EventOverviewViewModel()

    private var state: OverviewUiState { viewModel.state }
    private var organizationId: String { event.organization.id }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.hub != nil,
            what: "el resumen de este evento",
            onRetry: { Task { await reload() } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(eventId: event.id, organizationId: organizationId)
        }
    }

    @ViewBuilder
    private var content: some View {
        if let hub = state.hub {
            loaded(hub)
        } else {
            EbtEmpty(
                "Sin datos del evento",
                body: "La API respondió sin información para este evento.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        }
    }

    private func reload() async {
        await viewModel.load(eventId: event.id, organizationId: organizationId, initial: false)
    }

    private func loaded(_ hub: EventHub) -> some View {
        let eventMap = hub.event ?? [:]
        let inventory = hub.inventory ?? [:]
        let channels = hub.channels ?? []
        let currencyRaw = JsonMaps.str(eventMap, "currency")
        let currency = currencyRaw.isEmpty ? "MXN" : currencyRaw
        let revenue = channels.reduce(0.0) { $0 + channelRevenue($1) }
        let orders = channels.reduce(0) { $0 + channelOrders($1) }
        let capacity = JsonMaps.int(inventory, "total")
        let sold = JsonMaps.int(inventory, "sold")
        let occupancy = JsonMaps.num(inventory, "occupancyPercent")

        return ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                header(eventMap)

                KpiGrid(items: [
                    Kpi(label: "Venta del evento", value: EbtFormat.money(revenue, currency: currency), hint: "Órdenes completadas"),
                    Kpi(label: "Órdenes", value: EbtFormat.int(orders)),
                    Kpi(label: "Boletos vendidos", value: EbtFormat.int(sold)),
                    Kpi(
                        label: "Aforo",
                        value: occupancy.map { EbtFormat.percent($0 / 100) } ?? "—",
                        hint: capacity.map { "de \(EbtFormat.int($0)) lugares" }
                    )
                ])
                .padding(.horizontal, EbtDimens.gutter)

                EbtCard {
                    EbtSectionHeader("Inventario", subtitle: "Boletos de este evento")
                    DataRow("Capacidad total", EbtFormat.int(capacity))
                    DataRow("Vendidos", EbtFormat.int(sold))
                    DataRow("Apartados", EbtFormat.int(JsonMaps.int(inventory, "held")))
                    DataRow("Disponibles", EbtFormat.int(JsonMaps.int(inventory, "available")))
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()

                VStack(alignment: .leading, spacing: EbtDimens.gap) {
                    EbtSectionHeader("Venta por canal", subtitle: "Órdenes completadas de este evento")
                        .padding(.horizontal, EbtDimens.gutter)

                    if channels.isEmpty {
                        ConsoleNote("Todavía no hay órdenes completadas en ningún canal para este evento.")
                            .padding(.horizontal, EbtDimens.gutter)
                    } else {
                        EbtCard(padding: 0) {
                            ForEach(Array(channels.enumerated()), id: \.offset) { index, row in
                                if index > 0 { EbtDivider() }
                                EbtRow(
                                    title: channelLabel(JsonMaps.str(row, "channel")),
                                    subtitle: "\(EbtFormat.int(channelOrders(row))) órdenes"
                                ) {
                                    EbtChip(EbtFormat.money(channelRevenue(row), currency: currency), tone: .brand)
                                }
                            }
                        }
                        .padding(.horizontal, EbtDimens.gutter)
                    }
                }
                .celda()

                doorSection
                executiveSection(currency: currency)
                shortcuts
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private func header(_ eventMap: JsonObject) -> some View {
        let statusRaw = JsonMaps.str(eventMap, "status")
        let status = statusRaw.isEmpty ? event.status : statusRaw
        let title = JsonMaps.str(eventMap, "title")
        let startsAt = JsonMaps.optionalStr(eventMap, "startsAt") ?? event.startsAt
        let venueName = JsonMaps.optionalStr(JsonMaps.object(eventMap, "venue"), "name") ?? event.venue?.name
        let subtitle = [EbtFormat.eventDate(startsAt), venueName].joinedNonEmpty()

        return EbtCard {
            EbtSectionHeader(title.isEmpty ? event.title : title, subtitle: subtitle) {
                EbtChip(EbtFormat.eventStatusLabel(status), tone: EbtFormat.statusTone(status))
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var doorSection: some View {
        if let live = state.live, live.entriesToday != nil || live.exitsToday != nil {
            EbtSectionHeader("Actividad en puerta", subtitle: "Escaneos de hoy")
                .padding(.horizontal, EbtDimens.gutter)
            KpiGrid(items: doorKpis(live))
                .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func doorKpis(_ live: AforoSnapshot) -> [Kpi] {
        var items: [Kpi] = []
        if let entries = live.entriesToday {
            items.append(Kpi(label: "Entradas hoy", value: EbtFormat.int(entries), tone: .success))
        }
        if let exits = live.exitsToday {
            items.append(Kpi(label: "Salidas hoy", value: EbtFormat.int(exits)))
        }
        if let avg = live.latencyAvgMs {
            items.append(Kpi(label: "Latencia media", value: "\(Int(avg)) ms", hint: "Escaneos de hoy"))
        }
        return items
    }

    @ViewBuilder
    private func executiveSection(currency: String) -> some View {
        let kpis = executiveKpis(state.executive, currency: currency)
        if !kpis.isEmpty {
            EbtSectionHeader("Organización", subtitle: "Periodo en curso de \(event.organization.name)")
                .padding(.horizontal, EbtDimens.gutter)
            KpiGrid(items: kpis)
                .padding(.horizontal, EbtDimens.gutter)
        }
    }

    /// `metrics/executive` responde con los KPI anidados bajo `kpis`; el DTO
    /// solo lee campos planos, así que hoy llega vacío. Se pinta únicamente lo
    /// que traiga valor: cero KPI inventados.
    private func executiveKpis(_ metrics: ExecutiveMetrics?, currency: String) -> [Kpi] {
        guard let metrics else { return [] }
        var items: [Kpi] = []
        if let value = metrics.revenue { items.append(Kpi(label: "Ingresos", value: EbtFormat.money(value, currency: currency))) }
        if let value = metrics.netRevenue { items.append(Kpi(label: "Ingresos netos", value: EbtFormat.money(value, currency: currency))) }
        if let value = metrics.ordersCount { items.append(Kpi(label: "Órdenes", value: EbtFormat.int(value))) }
        if let value = metrics.ticketsSold { items.append(Kpi(label: "Boletos", value: EbtFormat.int(value))) }
        if let value = metrics.avgTicket { items.append(Kpi(label: "Ticket promedio", value: EbtFormat.money(value, currency: currency))) }
        if let value = metrics.refunds { items.append(Kpi(label: "Reembolsos", value: EbtFormat.money(value, currency: currency), tone: .warning)) }
        if let value = metrics.capacity { items.append(Kpi(label: "Capacidad", value: EbtFormat.int(value))) }
        if let value = metrics.occupancyRate { items.append(Kpi(label: "Ocupación", value: EbtFormat.percent(value))) }
        return items
    }

    @ViewBuilder
    private var shortcuts: some View {
        let links = [("orders", "Ver órdenes"), ("reports", "Ver reportes"), ("channels", "Ver canales")]
            .filter { visibleModules.contains($0.0) }
        // En iPad esos módulos ya están a la vista en el menú lateral.
        if !links.isEmpty && !enMenu {
            VStack(spacing: EbtDimens.gapSmall) {
                ForEach(links, id: \.0) { key, label in
                    EbtSecondaryButton(label) { onOpenModule(key) }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }
}
