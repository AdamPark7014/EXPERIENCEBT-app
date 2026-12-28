import SwiftUI
import UIKit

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
        if state.clients.isEmpty { state.clients = Memoria.shared.leer("clientes") ?? [] }
        state.loading = state.clients.isEmpty
        state.refreshing = !state.clients.isEmpty
        state.error = nil
        state.forbidden = false
        state.offline = false
        do {
            let clients = try await repository.clients()
            PlatformScope.shared.merge(clients.map { ScopeOrg(id: $0.id, name: $0.name) })
            state.clients = clients
            Memoria.shared.guardar(clients, en: "clientes")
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
                EbtBuscador("Buscar cliente", text: $query)
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, EbtDimens.gapSmall)

                if let error = state.error {
                    EbtCard {
                        Text(error)
                            .font(.footnote)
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
                            avatar: client.name,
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
    @State private var mes: ExecutiveMetrics?
    @State private var copiada: String?

    private var state: PlatformClientsUiState { viewModel.state }
    private var client: PlatformClient? { state.clients.first { $0.id == organizationId } }
    private var events: [EventCard] {
        EventCard.porCercania((auth.bootstrap?.events ?? []).filter { $0.organization.id == organizationId })
    }
    /// Lo que sigue de este cliente: su foto y su color visten la ficha.
    private var hito: HitoEvento? { HitoEvento.proximos(events, organizationId: organizationId).first }

    var body: some View {
        content
            .task { await viewModel.load() }
            .task(id: organizationId) { await pedirMes() }
    }

    /// Sin cifras la ficha se sigue leyendo: un fallo aquí no estorba.
    @MainActor
    private func pedirMes() async {
        if let leido = try? await PlatformRepository().executive(organizationId: organizationId) { mes = leido }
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
                encabezado(client).padding(.horizontal, EbtDimens.gutter).celda()
                eventos.celda()
                if !client.hostList.isEmpty {
                    EbtCard {
                        EbtSectionHeader("Direcciones", subtitle: "Toca una para copiarla")
                        VStack(spacing: 0) {
                            ForEach(client.hostList, id: \.label) { row in
                                if row.label != client.hostList.first?.label { EbtDivider().padding(.leading, 52) }
                                direccion(row.label, row.host)
                            }
                        }
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                }

                EbtCard {
                    EbtSectionHeader("Datos")
                    PlatformField("Correo", client.email)
                    PlatformField("País", EbtFormat.pais(client.country))
                    PlatformField("Alta", EbtFormat.day(client.createdAt))
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
        }
        .refreshable {
            await viewModel.load(force: true)
            await pedirMes()
        }
    }

    private static let iconos = [
        "Tienda": "mod-comprar", "Taquilla": "mod-taquilla", "Panel": "mod-reportes", "Administración": "mod-ajustes", "Acceso": "mod-accesos"
    ]

    private func direccion(_ nombre: String, _ host: String) -> some View {
        EbtRow(
            title: nombre,
            subtitle: host,
            icon: Self.iconos[nombre] ?? "mod-buscar",
            action: {
                UIPasteboard.general.string = host
                copiada = nombre
            },
            showsChevron: false
        ) {
            Image(systemName: copiada == nombre ? "checkmark" : "doc.on.doc")
                .foregroundStyle(copiada == nombre ? EbtColors.success : EbtColors.muted)
                .accessibilityLabel(copiada == nombre ? "Copiado" : "Copiar")
        }
    }

    private func encabezado(_ client: PlatformClient) -> some View {
        let muestra = hito?.evento ?? events.first
        return VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtPortada(
                url: muestra?.image,
                titulo: client.name,
                linea: hito.map(sigue),
                estado: client.verified == true ? "Verificado" : nil,
                tono: .success
            )
            if let mes {
                EbtCifraPrincipal(
                    label: "Vendido este mes",
                    value: EbtFormat.moneyCorto(mes.revenue ?? 0),
                    oscura: true,
                    datos: [
                        EbtDato("Boletos", EbtFormat.int(mes.ticketsSold ?? 0)),
                        EbtDato("Órdenes", EbtFormat.int(mes.ordersCount ?? 0)),
                        EbtDato(events.count == 1 ? "Evento" : "Eventos", EbtFormat.int(events.count))
                    ],
                    fondo: muestra.map { ColorDeCliente.de($0) }
                )
            }
            if scope.selected == client.id {
                EbtSecondaryButton("Ver sus órdenes", action: onOpenOrders)
            } else {
                EbtPrimaryButton("Trabajar con este cliente") {
                    scope.select(client.id)
                    onOpenOrders()
                }
            }
        }
        .padding(.bottom, EbtDimens.gapSmall)
    }

    private func sigue(_ hito: HitoEvento) -> String {
        let cuando = hito.dias == 0 ? hito.hoy.replacingOccurrences(of: "\n", with: " ").lowercased() : "\(hito.faltan) \(hito.para)"
        return "\(hito.evento.title): \(cuando)"
    }

    private var eventos: some View {
        VStack(alignment: .leading, spacing: 0) {
            EbtSectionHeader(events.count == 1 ? "1 evento" : events.isEmpty ? "Eventos" : "\(events.count) eventos") {
                EbtNuevo(que: "Nuevo evento", action: onNewEvent)
            }
            .padding(.horizontal, EbtDimens.gutter)
            if events.isEmpty {
                EbtEmpty("Sin eventos", body: "Este cliente todavía no tiene eventos.")
            }
            ForEach(events) { event in
                EbtRow(
                    title: event.title,
                    subtitle: [EbtFormat.eventDate(event.startsAt, en: event.timezone), event.venue?.name].joinedNonEmpty(),
                    foto: event.image ?? "",
                    action: { onOpenEvent(event.id) }
                ) {
                    EbtChip(EbtFormat.eventStatusLabel(event), tone: EbtFormat.eventTone(event))
                }
            }
        }
    }
}
