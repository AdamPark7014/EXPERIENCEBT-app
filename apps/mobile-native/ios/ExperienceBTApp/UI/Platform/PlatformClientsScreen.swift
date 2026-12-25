import SwiftUI

struct PlatformClientsUiState: Sendable {
    var loading = true
    var refreshing = false
    var clients: [PlatformClient] = []
    var error: String?
    var forbidden = false
    var offline = false
}

/// `admin/platform/clients` es el único endpoint de esta consola que no pide
/// cliente: devuelve todas las organizaciones con tema propio. De aquí salen los
/// nombres del selector que usan las demás pantallas.
final class PlatformClientsViewModel: ObservableObject {

    @Published private(set) var state = PlatformClientsUiState()

    private let repository = PlatformRepository()
    private var started = false

    @MainActor
    func load(force: Bool = false) async {
        if started && !force { return }
        started = true
        state.loading = state.clients.isEmpty
        state.refreshing = !state.clients.isEmpty
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let clients = try await repository.clients()
            PlatformScope.shared.merge(clients.map { ScopeOrg(id: $0.id, name: $0.name) })
            state.clients = clients
            state.loading = false
            state.refreshing = false
        } catch {
            state.loading = false
            state.refreshing = false
            state.forbidden = error.isForbidden
            state.offline = error.isOffline
            state.error = error.toUserMessage()
        }
    }
}

struct PlatformClientsScreen: View {

    let onOpenClient: (String) -> Void

    @StateObject private var viewModel = PlatformClientsViewModel()
    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    @State private var query = ""
    @FocusState private var searchFocused: Bool

    private var state: PlatformClientsUiState { viewModel.state }

    private var eventsByOrg: [String: Int] {
        (auth.bootstrap?.events ?? []).reduce(into: [:]) { counts, event in
            counts[event.organization.id, default: 0] += 1
        }
    }

    private var filtered: [PlatformClient] {
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return state.clients }
        return state.clients.filter {
            $0.name.lowercased().contains(needle)
                || $0.slug.lowercased().contains(needle)
                || ($0.email?.lowercased().contains(needle) ?? false)
        }
    }

    var body: some View {
        content
            .task { await viewModel.load() }
            // Un cliente recién dado de alta entra al alcance antes que a esta lista.
            .onChange(of: scope.orgs) { _, orgs in
                guard !state.loading, orgs.contains(where: { org in !state.clients.contains { $0.id == org.id } }) else { return }
                Task { await viewModel.load(force: true) }
            }
    }

    @ViewBuilder
    private var content: some View {
        if state.loading && state.clients.isEmpty {
            EbtLoading("Cargando clientes…")
        } else if state.clients.isEmpty && state.forbidden {
            EbtForbidden("los clientes de la plataforma")
        } else if state.clients.isEmpty && state.offline {
            EbtOffline { Task { await viewModel.load(force: true) } }
        } else if state.clients.isEmpty, let error = state.error {
            EbtError(error) { Task { await viewModel.load(force: true) } }
        } else if state.clients.isEmpty {
            EbtEmpty(
                "Sin clientes",
                body: "La plataforma todavía no tiene organizaciones dadas de alta.",
                actionLabel: "Reintentar",
                onAction: { Task { await viewModel.load(force: true) } }
            )
        } else {
            list
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                EbtTextField(
                    "Buscar cliente",
                    text: $query,
                    submitLabel: .done,
                    focused: $searchFocused
                )
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, EbtDimens.gapSmall)

                if let error = state.error {
                    EbtCard {
                        Text(error)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                        EbtSecondaryButton("Reintentar") { Task { await viewModel.load(force: true) } }
                            .padding(.top, EbtDimens.gapSmall)
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.bottom, EbtDimens.gapSmall)
                }

                EbtEyebrow(filtered.count == 1 ? "1 cliente" : "\(filtered.count) clientes")
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.vertical, EbtDimens.gapSmall)

                if filtered.isEmpty {
                    EbtEmpty(
                        "Sin resultados",
                        body: "Ningún cliente coincide con «\(query)».",
                        actionLabel: "Limpiar",
                        onAction: { query = "" }
                    )
                } else {
                    ForEach(filtered) { client in
                        let count = eventsByOrg[client.id] ?? 0
                        EbtRow(
                            title: client.name,
                            subtitle: client.storefront ?? client.email,
                            meta: count == 1 ? "1 evento" : "\(count) eventos",
                            icon: "mod-clientes",
                            action: { onOpenClient(client.id) },
                            showsChevron: true
                        ) {
                            if client.verified == true {
                                EbtChip("Verificado", tone: .success)
                            }
                        }
                        EbtRowDivider()
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(force: true) }
    }
}

// MARK: - Detalle

struct PlatformClientDetailScreen: View {

    let organizationId: String
    let onOpenEvent: (String) -> Void
    let onNewEvent: () -> Void
    let onOpenOrders: () -> Void

    @StateObject private var viewModel = PlatformClientsViewModel()
    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    private var state: PlatformClientsUiState { viewModel.state }
    private var client: PlatformClient? { state.clients.first { $0.id == organizationId } }
    private var events: [EventCard] {
        (auth.bootstrap?.events ?? []).filter { $0.organization.id == organizationId }
    }

    var body: some View {
        content
            .task { await viewModel.load() }
    }

    @ViewBuilder
    private var content: some View {
        if client == nil && state.loading {
            EbtLoading("Cargando el cliente…")
        } else if client == nil && state.forbidden {
            EbtForbidden("este cliente")
        } else if client == nil && state.offline {
            EbtOffline { Task { await viewModel.load(force: true) } }
        } else if client == nil, let error = state.error {
            EbtError(error) { Task { await viewModel.load(force: true) } }
        } else if let client {
            loaded(client)
        } else {
            EbtEmpty(
                "Cliente no encontrado",
                body: "No está en la lista de organizaciones de la plataforma.",
                actionLabel: "Reintentar",
                onAction: { Task { await viewModel.load(force: true) } }
            )
        }
    }

    private func loaded(_ client: PlatformClient) -> some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                EbtCard {
                    EbtSectionHeader(client.name) {
                        if client.verified == true {
                            EbtChip("Verificado", tone: .success)
                        }
                    }
                    .padding(.bottom, EbtDimens.gap)
                    PlatformField("Correo", client.email)
                    PlatformField("País", EbtFormat.pais(client.country))
                    PlatformField("Alta", EbtFormat.day(client.createdAt))
                    PlatformField("Eventos visibles", events.count == 1 ? "1 evento" : "\(events.count) eventos")
                    if scope.selected == client.id {
                        EbtSecondaryButton("Ver órdenes de este cliente", action: onOpenOrders)
                            .padding(.top, EbtDimens.gap)
                        Text("Es el cliente activo: Inicio, Órdenes, Liquidaciones, Reportes y Auditoría ya usan sus datos.")
                            .font(.caption)
                            .foregroundStyle(EbtColors.faint)
                            .padding(.top, EbtDimens.gapSmall)
                    } else {
                        EbtPrimaryButton("Trabajar con este cliente") {
                            scope.select(client.id)
                            onOpenOrders()
                        }
                        .padding(.top, EbtDimens.gap)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()

                EbtCard {
                    EbtSectionHeader("Dominios", subtitle: "Las direcciones de este cliente")
                    if client.hostList.isEmpty {
                        PlatformCardEmpty("Este cliente todavía no tiene direcciones web.")
                            .padding(.top, EbtDimens.gapSmall)
                    } else {
                        ForEach(client.hostList, id: \.label) { row in
                            HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                                Text(row.label)
                                    .font(.caption)
                                    .foregroundStyle(EbtColors.faint)
                                    .frame(width: 112, alignment: .leading)
                                Text(row.host)
                                    .font(.subheadline)
                                    .foregroundStyle(EbtColors.paper)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()

                EbtSectionHeader(
                    "Eventos",
                    subtitle: events.isEmpty ? "Sin eventos visibles" : "\(events.count) en tu vista"
                ) {
                    EbtNuevo(que: "Nuevo evento", action: onNewEvent)
                }
                .padding(.horizontal, EbtDimens.gutter)

                if events.isEmpty {
                    EbtEmpty("Sin eventos", body: "Este cliente todavía no tiene eventos.")
                } else {
                    VStack(spacing: 0) {
                        EbtRowDivider()
                        ForEach(events) { event in
                            EbtRow(
                                title: event.title,
                                subtitle: [EbtFormat.eventDate(event.startsAt), event.venue?.name].joinedNonEmpty(),
                                foto: event.image ?? "",
                                action: { onOpenEvent(event.id) }
                            ) {
                                EbtChip(EbtFormat.eventStatusLabel(event.status), tone: EbtFormat.statusTone(event.status))
                            }
                            EbtRowDivider()
                        }
                    }
                }
            }
            .padding(.top, EbtDimens.gutter)
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(force: true) }
    }
}
