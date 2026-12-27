import SwiftUI

struct PlatformHomeUiState: Sendable {
    var loading = true
    var refreshing = false
    var overview: PlatformOverview?
    var overviewError: String?
    var overviewNeedsClient = false
    var executive: ExecutiveMetrics?
    var executiveError: String?
    var executiveNeedsClient = false
    var alerts: [PlatformAlert] = []
    var alertsError: String?

    var anyData: Bool { overview != nil || executive != nil || !alerts.isEmpty }
}

/// Tablero de entrada. Tres fuentes independientes (resumen del cliente, resumen
/// ejecutivo y alertas) que se piden a la vez y fallan por separado: que la API
/// niegue una no puede dejar la pantalla en blanco.
final class PlatformHomeViewModel: ObservableObject {

    @Published private(set) var state = PlatformHomeUiState()

    private let repository = PlatformRepository()
    private var loadedScope: String?
    private var started = false

    @MainActor
    func load(organizationId: String?, force: Bool = false) async {
        if started && loadedScope == organizationId && !force { return }
        started = true
        loadedScope = organizationId
        state.loading = !state.anyData
        state.refreshing = state.anyData

        // Las tres a la vez; cada una puede fallar sin tirar a las demás.
        let api = repository
        async let resumen = Self.probar { try await api.overview(organizationId: organizationId) }
        async let mes = Self.probar { try await api.executive(organizationId: organizationId) }
        async let avisos = Self.probar { try await api.alerts(organizationId: organizationId) }

        var next = PlatformHomeUiState(loading: false, refreshing: false)
        switch await resumen {
        case .success(let valor): next.overview = valor
        case .failure(let error):
            next.overviewError = error.toUserMessage()
            next.overviewNeedsClient = needsClient(error)
        }
        switch await mes {
        case .success(let valor): next.executive = valor
        case .failure(let error):
            next.executiveError = error.toUserMessage()
            next.executiveNeedsClient = needsClient(error)
        }
        switch await avisos {
        case .success(let valor): next.alerts = valor
        case .failure(let error): next.alertsError = error.toUserMessage()
        }
        // Mientras llegaba, se eligió otro cliente: esto ya no se enseña.
        guard loadedScope == organizationId else { return }
        state = next
    }

    private static func probar<T: Sendable>(_ pedir: @Sendable () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await pedir()) } catch { return .failure(error) }
    }

    @MainActor
    func refresh() async {
        await load(organizationId: loadedScope, force: true)
    }
}

struct PlatformHomeScreen: View {

    let onOpenEvent: (String) -> Void
    let onOpenOrder: (String) -> Void
    let onOpenClients: () -> Void
    let onExit: () -> Void

    @StateObject private var viewModel = PlatformHomeViewModel()
    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared
    @ObservedObject private var network = NetworkMonitor.shared

    private var state: PlatformHomeUiState { viewModel.state }
    private var clientName: String? { scope.name(of: scope.selected) }
    private var events: [EventCard] { auth.bootstrap?.events ?? [] }

    var body: some View {
        content
            .task(id: scope.selected) {
                await viewModel.load(organizationId: scope.selected)
            }
    }

    @ViewBuilder
    private var content: some View {
        if state.loading && !state.anyData {
            EbtLoading("Cargando la plataforma…")
        } else {
            board
        }
    }

    private var board: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                if !scope.orgs.isEmpty {
                    PlatformScopeBar(orgs: scope.orgs, selected: scope.selected) { scope.select($0) }
                        .padding(.top, 4)
                }
                if !network.isOnline {
                    EbtSyncBar("Sin conexión. Estás viendo la última carga.", tone: .warning) {
                        Task { await viewModel.refresh() }
                    }
                }
                overviewCard
                executiveCard
                channelsCard
                alertsCard
                upcomingSection
                recentOrdersSection
                if let overview = state.overview {
                    EbtCard {
                        EbtSectionHeader("La plataforma")
                        KpiGrid(items: overviewKpis(overview))
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.refresh() }
    }

    @ViewBuilder
    private var overviewCard: some View {
        if let overview = state.overview {
            EbtCifraPrincipal(
                label: "Venta de hoy",
                value: EbtFormat.moneyCorto(overview.revenueToday),
                datos: [
                    EbtDato("Órdenes", EbtFormat.int(overview.ordersToday)),
                    overview.activeEvents.map { EbtDato("Eventos activos", EbtFormat.int($0)) },
                    overview.activeHolds.map { EbtDato("En proceso de pago", EbtFormat.int($0)) }
                ]
            )
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        } else {
            EbtCard {
                EbtSectionHeader("Hoy")
                if let error = state.overviewError {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                    EbtSecondaryButton("Reintentar") { Task { await viewModel.refresh() } }
                        .padding(.top, EbtDimens.gapSmall)
                    if state.overviewNeedsClient { EbtTextButton("Ver clientes", action: onOpenClients) }
                } else {
                    PlatformCardEmpty("Todavía no hay cifras para mostrar.")
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private var executiveCard: some View {
        EbtCard {
            EbtSectionHeader(
                "Este mes",
                subtitle: clientName
            )
            .padding(.bottom, EbtDimens.gap)
            if let executive = state.executive, executive.hasNumbers {
                KpiGrid(items: platformExecutiveKpis(executive))
            } else if let error = state.executiveError {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                EbtSecondaryButton("Reintentar") { Task { await viewModel.refresh() } }
                    .padding(.top, EbtDimens.gapSmall)
                if state.executiveNeedsClient {
                    EbtTextButton("Elegir cliente", action: onOpenClients)
                        .padding(.top, EbtDimens.gapSmall)
                }
            } else {
                PlatformCardEmpty("Todavía no hay ventas este mes.")
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var alertsCard: some View {
        let shown = Array(state.alerts.prefix(6))
        return EbtCard {
            EbtSectionHeader("Alertas", subtitle: "Lo que conviene atender este mes")
            if !shown.isEmpty {
                ForEach(shown) { alert in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: EbtDimens.gapSmall) {
                            EbtChip(severityLabel(alert.severity), tone: severityTone(alert.severity))
                            Text(alert.title)
                                .font(.subheadline)
                                .foregroundStyle(EbtColors.paper)
                            Spacer(minLength: 0)
                        }
                        if let explanation = alert.explanation {
                            Text(explanation)
                                .font(.footnote)
                                .foregroundStyle(EbtColors.muted)
                        }
                        if let action = alert.suggestedAction {
                            Text(action)
                                .font(.footnote)
                                .foregroundStyle(EbtColors.faint)
                        }
                    }
                    .padding(.top, EbtDimens.gap)
                }
                if state.alerts.count > shown.count {
                    Text("y \(state.alerts.count - shown.count) alertas más en el periodo")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.faint)
                        .padding(.top, EbtDimens.gapSmall)
                }
            } else if let error = state.alertsError {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                    .padding(.top, EbtDimens.gapSmall)
                EbtSecondaryButton("Reintentar") { Task { await viewModel.refresh() } }
                    .padding(.top, EbtDimens.gapSmall)
            } else {
                PlatformCardEmpty("Sin alertas abiertas en el periodo.")
                    .padding(.top, EbtDimens.gapSmall)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var channelsCard: some View {
        let channels = state.overview?.channels ?? []
        if !channels.isEmpty {
            let total = channels.reduce(0) { $0 + ($1.revenue ?? 0) }
            EbtCard {
                EbtSectionHeader("Venta de hoy por canal")
                ForEach(channels.sorted { ($0.revenue ?? 0) > ($1.revenue ?? 0) }) { slice in
                    EbtBarra(
                        nombre: platformChannelLabel(slice.channel),
                        valor: EbtFormat.moneyCorto(slice.revenue),
                        ratio: total > 0 ? (slice.revenue ?? 0) / total : 0,
                        detalle: "\(EbtFormat.int(slice.orders)) órdenes"
                    )
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    @ViewBuilder
    private var upcomingSection: some View {
        let upcoming = upcomingEvents(events)
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader(
                "Próximos eventos",
                subtitle: upcoming.isEmpty ? "Ninguno con fecha futura" : "Los \(upcoming.count) más cercanos"
            )
            .padding(.horizontal, EbtDimens.gutter)

            if upcoming.isEmpty {
                EbtCard {
                    PlatformCardEmpty(
                        events.isEmpty
                            ? "Todavía no hay eventos en la plataforma."
                            : "Todos los eventos visibles ya ocurrieron o no tienen fecha."
                    )
                }
                .padding(.horizontal, EbtDimens.gutter)
            } else {
                ForEach(upcoming) { event in
                    EbtRow(
                        title: event.title,
                        subtitle: [EbtFormat.eventDate(event.startsAt), event.venue?.name].joinedNonEmpty(),
                        foto: event.image ?? "",
                        action: { onOpenEvent(event.id) }
                    ) {
                        EbtChip(EbtFormat.eventStatusLabel(event), tone: EbtFormat.eventTone(event))
                    }
                    EbtRowDivider()
                }
            }
        }
        .celda()
    }

    @ViewBuilder
    private var recentOrdersSection: some View {
        let recent = state.overview?.recentOrders ?? []
        if !recent.isEmpty {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtSectionHeader("Últimas órdenes")
                    .padding(.horizontal, EbtDimens.gutter)
                ForEach(recent) { order in
                    EbtRow(
                        title: order.eventTitle ?? "Orden \(EbtFormat.folio(order.publicId))",
                        subtitle: ["Folio \(EbtFormat.folio(order.publicId))", platformChannelLabel(order.channel)].joinedNonEmpty(),
                        meta: EbtFormat.eventDate(order.createdAt),
                        action: { onOpenOrder(order.publicId) }
                    ) {
                        VStack(alignment: .trailing, spacing: 1) {
                            Text(EbtFormat.money(order.total))
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(EbtColors.paper)
                            Text(EbtFormat.statusLabel(order.status))
                                .font(.footnote)
                                .foregroundStyle(EbtColors.muted)
                        }
                    }
                    EbtRowDivider()
                }
            }
            .celda()
        }
    }
}
