import SwiftUI

/// Destinos de la consola de un evento.
enum EventRoute: Hashable {
    case module(String)
    case orderDetail(String)
    case zReport(String)
}

/// Módulos que abren otra superficie en vez de una ruta de esta consola.
private let jumpOutModules: Set<String> = ["scan", "pos"]

/// Espacio de trabajo de UN evento.
///
/// Una pila propia: la lista de módulos es la raíz y cada módulo un destino. El
/// chrome (`ConsolePage`) lleva siempre el nombre del evento como contexto y el
/// botón de inicio, para que desde cualquier profundidad se salga de una vez a
/// la lista de eventos.
///
/// Qué módulos existen NO lo decide esta pantalla: lo decide
/// `ModuleCatalog.eventModules`, que filtra por los permisos efectivos del
/// usuario DENTRO de este evento (`EventCard.permissions`).
struct EventWorkspaceView: View {

    let eventId: String
    let initialModule: String?
    let onOpenAccess: () -> Void
    let onOpenPos: () -> Void
    let onExit: () -> Void

    @ObservedObject private var auth = AuthRepository.shared

    @Environment(\.ancho) private var ancho
    @State private var path: [EventRoute] = []
    /// En iPad, el módulo abierto desde el menú lateral.
    @State private var modulo: String?
    @State private var showTeam = false
    @State private var showRoles = false
    @State private var load = LoadState(loading: false)
    @State private var appliedInitial = false

    init(
        eventId: String,
        initialModule: String?,
        onOpenAccess: @escaping () -> Void,
        onOpenPos: @escaping () -> Void,
        onExit: @escaping () -> Void
    ) {
        self.eventId = eventId
        self.initialModule = initialModule
        self.onOpenAccess = onOpenAccess
        self.onOpenPos = onOpenPos
        self.onExit = onExit
    }

    private var event: EventCard? {
        auth.bootstrap?.events.first { $0.id == eventId }
    }

    private var isPlatformOperator: Bool {
        auth.bootstrap?.isPlatformOperator ?? false
    }

    private var groups: [ModuleGroup] {
        guard let event else { return [] }
        return ModuleCatalog.eventModules(event: event, isPlatformOperator: isPlatformOperator)
    }

    private var visibleKeys: Set<String> {
        Set(groups.flatMap { $0.modules.map(\.key) })
    }

    var body: some View {
        ZStack {
            if ancho.grande, let event, let activo = moduloActivo {
                HStack(spacing: 0) {
                    EbtMenuLateral(
                        grupos: groups.map(EbtMenuGrupo.init),
                        activo: activo,
                        amplio: ancho.doble,
                        titulo: event.title,
                        subtitulo: event.organization.name,
                        salirLabel: "Salir del evento",
                        onSalir: onExit,
                        onSelect: openModule
                    )
                    conMenu(activo, event: event)
                }
            } else {
                pila { root }
            }
        }
        .onChange(of: ancho.grande) { _, _ in path = [] }
        // Equipo y roles traen su propia pila: van encima, no dentro de esta.
        .fullScreenCover(isPresented: $showTeam) {
            TeamListView(eventId: eventId, onOpenMember: { _ in }, onCreate: {}, onOpenRoles: {})
        }
        .fullScreenCover(isPresented: $showRoles) {
            RolesView { _ in }
        }
        .task(id: eventId) {
            if auth.bootstrap == nil { await reloadBootstrap() }
            applyInitialModule()
        }
    }

    /// En iPad los módulos están en el menú lateral: se entra directo al primero.
    private var moduloActivo: String? {
        modulo ?? groups.flatMap(\.modules).map(\.key).first { !jumpOutModules.contains($0) }
    }

    private func pila<Raiz: View>(@ViewBuilder _ raiz: () -> Raiz) -> some View {
        NavigationStack(path: $path) {
            raiz()
                .navigationDestination(for: EventRoute.self) { route in
                    destination(route)
                }
        }
    }

    @ViewBuilder
    private func conMenu(_ activo: String, event: EventCard) -> some View {
        switch activo {
        case "team":
            TeamListView(eventId: eventId, onOpenMember: { _ in }, onCreate: {}, onOpenRoles: {}, enMenu: true)
        case "roles":
            RolesView(enMenu: true) { _ in }
        default:
            pila {
                moduleView(key: activo, event: event)
                    .environment(\.enMenu, true)
            }
        }
    }

    // MARK: Raíz

    @ViewBuilder
    private var root: some View {
        if let event {
            ConsolePage(
                title: event.title,
                context: event.organization.name,
                onBack: onExit
            ) {
                ModulesList(
                    event: event,
                    isPlatformOperator: isPlatformOperator,
                    groups: groups,
                    onOpenModule: openModule,
                    onOpenAccess: onOpenAccess,
                    onOpenPos: onOpenPos,
                    onRefresh: { await reloadBootstrap() }
                )
            }
        } else {
            ConsolePage(
                title: "Evento",
                context: auth.bootstrap?.organization?.name ?? "ExperienceBT",
                onBack: onExit
            ) {
                ConsoleStateHost(
                    state: load,
                    hasContent: false,
                    what: "este evento",
                    onRetry: { Task { await reloadBootstrap() } }
                ) {
                    EbtEmpty(
                        "Evento no disponible",
                        body: "Este evento no está entre los que tu cuenta puede abrir. Si acaban de asignártelo, vuelve a entrar para actualizar tus permisos.",
                        actionLabel: "Volver al inicio",
                        onAction: onExit
                    )
                }
            }
        }
    }

    // MARK: Destinos

    @ViewBuilder
    private func destination(_ route: EventRoute) -> some View {
        if let event {
            switch route {
            case .module(let key):
                moduleView(key: key, event: event)
            case .orderDetail(let orderId):
                ConsolePage(title: "Orden", context: event.title, onBack: goBack, onHome: onExit) {
                    EventOrderDetailScreen(event: event, orderId: orderId)
                }
            case .zReport(let sessionId):
                ConsolePage(title: "Corte de turno", context: event.title, onBack: goBack, onHome: onExit) {
                    EventZReportDetailScreen(sessionId: sessionId)
                }
            }
        } else {
            ConsolePage(title: "Evento", context: "ExperienceBT", onBack: goBack) {
                EbtEmpty(
                    "Evento no disponible",
                    body: "Se perdió el acceso a este evento mientras lo tenías abierto.",
                    actionLabel: "Volver al inicio",
                    onAction: onExit
                )
            }
        }
    }

    @ViewBuilder
    private func moduleView(key: String, event: EventCard) -> some View {
        let title = ModuleCatalog.eventModule(key)?.label ?? event.title
        switch key {
        case "overview":
            page(title, event) {
                EventOverviewScreen(event: event, visibleModules: visibleKeys, onOpenModule: openModule)
            }
        case "schedule":
            page(title, event) { EventScheduleScreen(event: event) }
        case "orders":
            page(title, event) {
                EventOrdersScreen(event: event) { path.append(.orderDetail($0)) }
            }
        case "channels":
            page(title, event) { EventChannelsScreen(event: event) }
        case "boxoffices":
            page(title, event) {
                EventBoxOfficesScreen(
                    event: event,
                    canSell: isPlatformOperator || event.can("order:write"),
                    onOpenPos: onOpenPos,
                    onOpenSession: { path.append(.zReport($0)) }
                )
            }
        case "reports":
            page(title, event) { EventReportsScreen(event: event) }
        case "zones":
            page(title, event) { EventZonesScreen(event: event) }
        case "audit":
            page(title, event) { EventAuditScreen(event: event) }
        case "public":
            PublicPageView(
                eventTitle: event.title,
                eventStatus: event.status,
                publicUrl: event.hosts.publicUrl,
                onBack: goBack,
                onHome: onExit
            )
        case "domains":
            page(title, event) {
                EventDomainsScreen(
                    event: event,
                    onOpenPublicPage: visibleKeys.contains("public") ? { openModule("public") } : nil
                )
            }
        case "settings":
            page(title, event) {
                EventSettingsScreen(event: event, visibleModules: visibleKeys, onOpenModule: openModule)
            }
        default:
            page(title, event) {
                EbtEmpty(
                    "Módulo no disponible",
                    body: "Este módulo todavía no existe en la app. Vuelve al evento y elige otro.",
                    actionLabel: "Volver",
                    onAction: goBack
                )
            }
        }
    }

    private func page<Content: View>(
        _ title: String,
        _ event: EventCard,
        @ViewBuilder content: @escaping () -> Content
    ) -> some View {
        ConsolePage(title: title, context: event.title, onBack: goBack, onHome: onExit) {
            content()
        }
    }

    // MARK: Navegación

    private func goBack() {
        if path.isEmpty {
            onExit()
        } else {
            path.removeLast()
        }
    }

    private func openModule(_ key: String) {
        if key == "scan" {
            onOpenAccess()
        } else if key == "pos" {
            onOpenPos()
        } else if ancho.grande, visibleKeys.contains(key) {
            path = []
            modulo = key
        } else if key == "team", visibleKeys.contains(key) {
            showTeam = true
        } else if key == "roles" {
            showRoles = true
        } else if visibleKeys.contains(key) {
            path.append(.module(key))
        }
    }

    /// Un enlace profundo (`experiencebt://evento/{id}/{modulo}`) entra directo
    /// al módulo, una sola vez.
    private func applyInitialModule() {
        guard !appliedInitial else { return }
        appliedInitial = true
        let key = (initialModule ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !key.isEmpty else { return }
        openModule(key)
    }

    @MainActor
    private func reloadBootstrap() async {
        let hadData = auth.bootstrap != nil
        load = LoadState(loading: !hadData, refreshing: hadData)
        do {
            try await auth.loadBootstrap()
            load = .idle
        } catch {
            load = auth.bootstrap != nil ? .idle : LoadState(error)
        }
    }
}

// MARK: - Lista de módulos

private struct ModulesList: View {

    let event: EventCard
    let isPlatformOperator: Bool
    let groups: [ModuleGroup]
    let onOpenModule: (String) -> Void
    let onOpenAccess: () -> Void
    let onOpenPos: () -> Void
    let onRefresh: () async -> Void

    private var canScan: Bool { isPlatformOperator || event.can("ticket:scan") }
    private var canSell: Bool { isPlatformOperator || event.can("order:write") }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                header
                if groups.isEmpty {
                    EbtEmpty(
                        "Sin módulos disponibles",
                        body: "Tu cuenta puede ver este evento pero no tiene permisos para ninguno de sus módulos. Pídele acceso a quien lo administra."
                    )
                }
                ForEach(groups) { group in
                    EbtEyebrow(group.label)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, 8)
                    ForEach(group.modules) { module in
                        EbtRow(
                            title: module.label,
                            subtitle: module.blurb,
                            meta: jumpOutModules.contains(module.key) ? "Se abre en pantalla completa" : nil,
                            icon: module.icon,
                            action: { onOpenModule(module.key) },
                            showsChevron: true
                        )
                        EbtDivider()
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await onRefresh() }
    }

    private var header: some View {
        EbtCard {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(event.title)
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    if let line = [EbtFormat.eventDate(event.startsAt), event.venue?.name].joinedNonEmpty() {
                        Text(line)
                            .font(.caption)
                            .foregroundStyle(EbtColors.muted)
                    }
                    if let station = event.station, !station.isEmpty {
                        Text("Estación asignada: \(station)")
                            .font(.caption2)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
                Spacer(minLength: EbtDimens.gapSmall)
                EbtChip(EbtFormat.eventStatusLabel(event.status), tone: EbtFormat.statusTone(event.status))
            }
            if canScan || canSell {
                HStack(spacing: EbtDimens.gapSmall) {
                    if canScan {
                        EbtSecondaryButton("Escanear", action: onOpenAccess)
                    }
                    if canSell {
                        EbtSecondaryButton("Vender", action: onOpenPos)
                    }
                }
                .padding(.top, EbtDimens.gap)
            }
        }
        .padding(EbtDimens.gutter)
    }
}
