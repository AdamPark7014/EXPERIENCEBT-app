import SwiftUI

/// Destinos de la consola de un evento.
enum EventRoute: Hashable {
    case module(String)
    case orderDetail(String)
    case zReport(String)
    case hilo(String)
}

/// Módulos que abren otra superficie en vez de una ruta de esta consola.
private let jumpOutModules: Set<String> = ["scan", "pos"]

/// Espacio de trabajo de UN evento.
///
/// Una pila propia: en iPhone la raíz es el evento (`EventHomeScreen`) y cada
/// módulo un destino; en iPad los módulos van en el menú lateral.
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
    /// En iPhone, la pestaña de abajo.
    @State private var pestana = "overview"
    @State private var sinLeer = 0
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
        .cadaRato(visibleKeys.contains("mensajes"), segundos: 60) {
            if visibleKeys.contains("mensajes"), let n = await MensajesApi.sinLeer(eventId: eventId) { sinLeer = n }
        }
        .task(id: eventId) {
            if auth.bootstrap == nil { await reloadBootstrap() }
            applyInitialModule()
        }
    }

    /// Lo de diario del evento, a un toque; vender y escanear abren su propia pantalla.
    private var pestanas: [EbtTab] {
        let lista = ["overview", "orders", "pos", "scan", "mensajes"].filter { visibleKeys.contains($0) }.compactMap { ModuleCatalog.eventModule($0) }
        guard lista.count >= 3 else { return [] }
        return lista.map { EbtTab(route: $0.key, label: $0.key == "overview" ? "Evento" : $0.label, icon: $0.icon, globo: $0.key == "mensajes" ? sinLeer : 0) }
    }

    private var barra: AnyView? {
        let tabs = pestanas
        guard !ancho.grande, !tabs.isEmpty else { return nil }
        return AnyView(EbtBottomBar(tabs: tabs, selected: pestana, onSelect: openModule))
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
            Group {
                if pestana == "overview" {
                    EventHomeScreen(event: event, groups: groups, usuario: auth.bootstrap?.user.id, sinLeer: sinLeer, onOpenModule: openModule, onExit: onExit)
                } else {
                    moduleView(key: pestana, event: event)
                }
            }
            .environment(\.barra, barra)
        } else {
            ConsolePage(
                title: "Evento",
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
                ConsolePage(title: "Orden", onBack: goBack) {
                    EventOrderDetailScreen(event: event, orderId: orderId)
                }
            case .zReport(let sessionId):
                ConsolePage(title: "Corte de turno", onBack: goBack) {
                    EventZReportDetailScreen(sessionId: sessionId)
                }
            case .hilo(let id):
                EventHiloScreen(eventId: event.id, hiloId: id, onBack: goBack)
            }
        } else {
            ConsolePage(title: "Evento", onBack: goBack) {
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
                EventOverviewScreen(event: event)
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
        case "mensajes":
            page(title, event) { EventMensajesScreen(eventId: event.id) { path.append(.hilo($0)) } }
        case "cortesias":
            page(title, event) { EventCortesiasScreen(event: event) }
        case "espera":
            page(title, event) {
                EventEsperaScreen(event: event, puedeAvisar: (isPlatformOperator || event.can("event:write")) && auth.bootstrap?.user.role != "VENUE_MANAGER")
            }
        case "zones":
            page(title, event) { EventZonesScreen(event: event) }
        case "audit":
            page(title, event) { EventAuditScreen(event: event) }
        case "public":
            PublicPageView(
                eventStatus: event.status,
                publicUrl: event.hosts.publicUrl,
                onBack: goBack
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
        ConsolePage(title: title, onBack: goBack) {
            content()
        }
    }

    // MARK: Navegación

    private func goBack() {
        if path.isEmpty, pestana != "overview", !ancho.grande {
            pestana = "overview"
        } else if path.isEmpty {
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
        } else if key == "overview" {
            // En iPhone el resumen es la raíz.
            path = []
            pestana = key
        } else if pestanas.contains(where: { $0.route == key }) {
            path = []
            pestana = key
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
