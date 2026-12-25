import SwiftUI

/// Destinos que se empujan sobre las pestañas de la consola.
enum PlatformRoute: Hashable {
    case client(String)
    case order(String)
    case accounting
    case payouts
    case reports
    case audit
    case venues
    case venue(String, String)
}

/// Consola de plataforma: lo que ve quien opera ExperienceBT entera y no un
/// cliente. Espejo de `PlatformNavHost.kt`: cinco pestañas —Inicio, Eventos,
/// Clientes, Órdenes y Más— sobre una pila propia, para que entrar a un detalle
/// no saque de la consola.
struct PlatformRootView: View {

    let onOpenEvent: (String) -> Void
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    @Environment(\.ancho) private var ancho
    @State private var tab = "home"
    @State private var path: [PlatformRoute] = []
    @State private var showTeam = false

    init(
        onOpenEvent: @escaping (String) -> Void,
        onExit: @escaping () -> Void,
        onLogout: @escaping () -> Void
    ) {
        self.onOpenEvent = onOpenEvent
        self.onExit = onExit
        self.onLogout = onLogout
    }

    private static let tabs = [
        EbtTab(route: "home", label: "Inicio", icon: "mod-inicio"),
        EbtTab(route: "events", label: "Eventos", icon: "mod-eventos"),
        EbtTab(route: "clients", label: "Clientes", icon: "mod-clientes"),
        EbtTab(route: "orders", label: "Órdenes", icon: "mod-ventas"),
        EbtTab(route: "more", label: "Más", icon: "ellipsis")
    ]

    private static let menu = ModuleCatalog.platformGroups.map(EbtMenuGrupo.init)

    private var title: String {
        if ancho.grande {
            return ModuleCatalog.platformModule(tab)?.label ?? "Tu cuenta"
        }
        return Self.tabs.first { $0.route == tab }?.label ?? "Inicio"
    }

    /// «client/…» y «order/…» siguen siendo Clientes y Órdenes en el menú.
    private var lugar: String {
        switch path.last {
        case .client: return "clients"
        case .order: return "orders"
        case .venue: return "venues"
        default: return tab
        }
    }

    private var clientName: String { scope.name(of: scope.selected) ?? "Todos los clientes" }

    var body: some View {
        HStack(spacing: 0) {
            if ancho.grande {
                // El mismo menú lateral que el panel web, con todos los módulos a la vista.
                EbtMenuLateral(
                    grupos: Self.menu,
                    activo: lugar,
                    amplio: ancho.doble,
                    subtitulo: "Administración",
                    salirLabel: "Mis eventos",
                    onSalir: onExit,
                    pie: [EbtMenuItem(key: "more", label: "Tu cuenta", icon: "person.crop.circle")]
                ) { key in
                    path = []
                    tab = key
                }
            }
            if ancho.grande && tab == "team" {
                TeamListView(eventId: nil, onOpenMember: { _ in }, onCreate: {}, onOpenRoles: {}, enMenu: true)
            } else {
                pila
            }
        }
        .onChange(of: ancho.grande) { _, grande in
            // Al encoger la ventana vuelven las cinco pestañas.
            if !grande && !Self.tabs.contains(where: { $0.route == tab }) { tab = "more" }
        }
        // El equipo trae su propia pila: va encima, no dentro de esta.
        .fullScreenCover(isPresented: $showTeam) {
            TeamListView(eventId: nil, onOpenMember: { _ in }, onCreate: {}, onOpenRoles: {})
        }
        .task(id: auth.bootstrap?.user.id) {
            // El bootstrap ya trae las organizaciones de los eventos visibles: el
            // selector de cliente funciona antes de que responda la red.
            scope.bind(userId: auth.bootstrap?.user.id)
            scope.seed(events: auth.bootstrap?.events ?? [])
        }
    }

    private var pila: some View {
        NavigationStack(path: $path) {
            EbtModuleScaffold(
                title: title,
                context: clientName,
                onBack: { if tab == "home" { onExit() } else { tab = "home" } }
            ) {
                tabContent
            }
            .pestanas {
                if !ancho.grande {
                    EbtBottomBar(tabs: Self.tabs, selected: tab) { tab = $0 }
                }
            }
            .environment(\.enMenu, ancho.grande)
            .navigationDestination(for: PlatformRoute.self) { destination($0) }
        }
    }

    @ViewBuilder
    private var tabContent: some View {
        switch tab {
        case "events":
            PlatformEventsScreen(onOpenEvent: onOpenEvent)
        case "clients":
            PlatformClientsScreen(onOpenClient: { path.append(.client($0)) })
        case "orders":
            PlatformOrdersScreen(onOpenOrder: { path.append(.order($0)) })
        case "venues":
            PlatformVenuesScreen(onOpenVenue: { path.append(.venue($0.id, $0.name)) })
        case "accounting":
            PlatformAccountingScreen()
        case "payouts":
            PlatformPayoutsScreen()
        case "reports":
            PlatformReportsScreen(onOpenEvent: onOpenEvent)
        case "audit":
            PlatformAuditScreen()
        case "more":
            PlatformMoreScreen(
                onOpen: openModule,
                onLogout: {
                    scope.reset()
                    onLogout()
                }
            )
        default:
            PlatformHomeScreen(
                onOpenEvent: onOpenEvent,
                onOpenOrder: { path.append(.order($0)) },
                onOpenClients: { tab = "clients" },
                onExit: onExit
            )
        }
    }

    private func openModule(_ key: String) {
        switch key {
        case "accounting": path.append(.accounting)
        case "payouts": path.append(.payouts)
        case "reports": path.append(.reports)
        case "audit": path.append(.audit)
        case "venues": path.append(.venues)
        case "team": showTeam = true
        default: break
        }
    }

    @ViewBuilder
    private func destination(_ route: PlatformRoute) -> some View {
        switch route {
        case .client(let id):
            page(scope.name(of: id) ?? "Cliente", context: "Cliente") {
                PlatformClientDetailScreen(
                    organizationId: id,
                    onOpenEvent: onOpenEvent,
                    onOpenOrders: {
                        path = []
                        tab = "orders"
                    }
                )
            }
        case .order(let id):
            page("Orden", context: clientName) { PlatformOrderDetailScreen(orderId: id) }
        case .accounting:
            page("Cuentas", context: "Por cliente y por evento") { PlatformAccountingScreen() }
        case .payouts:
            page("Liquidaciones", context: clientName) { PlatformPayoutsScreen() }
        case .reports:
            page("Reportes", context: clientName) { PlatformReportsScreen(onOpenEvent: onOpenEvent) }
        case .audit:
            page("Auditoría", context: clientName) { PlatformAuditScreen() }
        case .venues:
            page("Recintos", context: "Los que usan todos los clientes") {
                PlatformVenuesScreen(onOpenVenue: { path.append(.venue($0.id, $0.name)) })
            }
        case .venue(let id, let name):
            page(name, context: "Recintos") { PlatformVenueDetailScreen(venueId: id) }
        }
    }

    private func page<Content: View>(
        _ title: String,
        context: String,
        @ViewBuilder content: () -> Content
    ) -> some View {
        let body = content()
        return EbtModuleScaffold(
            title: title,
            context: context,
            onBack: { if !path.isEmpty { path.removeLast() } }
        ) {
            body
        }
    }
}

/// Lo que no cabe en las pestañas, y la sesión.
struct PlatformMoreScreen: View {

    @Environment(\.ancho) private var ancho

    let onOpen: (String) -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    /// Los que ya son pestaña no se repiten aquí.
    private static let inTabs: Set<String> = ["home", "events", "clients", "orders"]

    private var groups: [ModuleGroup] {
        // Con el menú lateral esos módulos ya están a la vista: aquí queda la cuenta.
        if ancho.grande { return [] }
        return ModuleCatalog.platformGroups.compactMap { group in
            let modules = group.modules.filter { !Self.inTabs.contains($0.key) }
            return modules.isEmpty ? nil : ModuleGroup(id: group.id, label: group.label, modules: modules)
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(groups) { group in
                    EbtEyebrow(group.label)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, EbtDimens.gapSmall)
                    EbtCard(padding: 0) {
                        VStack(spacing: 0) {
                            ForEach(group.modules) { module in
                                if module.key != group.modules.first?.key {
                                    EbtDivider().padding(.leading, 72)
                                }
                                EbtRow(
                                    title: module.label,
                                    subtitle: module.blurb,
                                    icon: module.icon,
                                    action: { onOpen(module.key) }
                                )
                            }
                        }
                    }
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.bottom, EbtDimens.gap)
                }
                session
                    .padding(EbtDimens.gutter)
            }
            .padding(.bottom, 32)
            .columna()
        }
    }

    private var session: some View {
        EbtCard {
            EbtSectionHeader("Tu sesión", subtitle: auth.bootstrap?.user.email)
            PlatformField("Rol", EbtFormat.roleName(auth.bootstrap?.user.role))
            PlatformField("Organización", auth.bootstrap?.organization?.name ?? "Opera toda la plataforma")
            PlatformField("Cliente activo", scope.name(of: scope.selected) ?? "Todos")
            PlatformField("Versión del sistema", auth.bootstrap?.app?.apiVersion)
            EbtVerPublico()
                .padding(.top, EbtDimens.gap)
            EbtDangerButton("Cerrar sesión", action: onLogout)
                .padding(.top, EbtDimens.gap)
        }
    }
}
