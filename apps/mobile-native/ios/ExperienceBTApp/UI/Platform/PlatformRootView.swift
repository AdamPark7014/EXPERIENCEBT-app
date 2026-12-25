import SwiftUI

/// Destinos que se empujan sobre las pestañas de la consola.
enum PlatformRoute: Hashable {
    case client(String)
    case clientNew
    /// Con el cliente ya elegido, o nil para elegirlo ahí.
    case eventNew(String?)
    case order(String)
    case clients
    case events
    case orders
    case account
    case accounting
    case payouts
    case reports
    case audit
    case venues
    case venue(String, String)
}

/// Consola de plataforma: lo que ve quien opera ExperienceBT entera y no un
/// cliente. Espejo de `PlatformNavHost.kt`: los módulos que caben van en la barra
/// de abajo y «Más» lleva solo los demás, sobre una pila propia, para que entrar
/// a un detalle no saque de la consola.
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
    @State private var anchoBarra: CGFloat = 390

    init(
        onOpenEvent: @escaping (String) -> Void,
        onExit: @escaping () -> Void,
        onLogout: @escaping () -> Void
    ) {
        self.onOpenEvent = onOpenEvent
        self.onExit = onExit
        self.onLogout = onLogout
    }

    /// Lo que cabe va en la barra; «Más» solo existe si algo no cupo, y lleva solo eso.
    private var reparto: (barra: [ModuleDef], mas: [ModuleDef]) {
        EbtBarraInferior.repartir(ModuleCatalog.platformGroups.flatMap(\.modules), lugares: EbtBarraInferior.lugares(anchoBarra))
    }

    private var tabs: [EbtTab] {
        let (barra, mas) = reparto
        return barra.map { EbtTab(route: $0.key, label: $0.label, icon: $0.icon) }
            + (mas.isEmpty ? [] : [EbtTab(route: "more", label: "Más", icon: "ellipsis")])
    }

    private func enBarra(_ key: String) -> Bool { tabs.contains { $0.route == key } }

    private static let menu = ModuleCatalog.platformGroups.map(EbtMenuGrupo.init)

    private var title: String {
        if tab == "more" { return "Más" }
        return ModuleCatalog.platformModule(tab)?.label ?? "Tu cuenta"
    }

    /// «client/…» y «order/…» siguen siendo Clientes y Órdenes en el menú.
    private var lugar: String {
        switch path.last {
        case .client, .clientNew: return "clients"
        case .eventNew: return "events"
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
                    pie: [EbtMenuItem(key: "account", label: "Tu cuenta", icon: "person.crop.circle")]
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
        .background {
            GeometryReader { geo in
                Color.clear
                    .onAppear { anchoBarra = geo.size.width }
                    .onChange(of: geo.size.width) { _, nuevo in anchoBarra = nuevo }
            }
        }
        .onChange(of: ancho.grande) { _, grande in
            // Al encoger la ventana vuelve la barra de abajo; al crecer, «Más» sobra.
            if !grande && !enBarra(tab) { tab = "home" }
            if grande && tab == "more" { tab = "home" }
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
            .actions { nuevo(tab) }
            .pestanas {
                if !ancho.grande {
                    EbtBottomBar(tabs: tabs, selected: tab) { tab = $0 }
                }
            }
            .environment(\.enMenu, ancho.grande)
            .environment(\.cuenta, EbtCuenta(nombre: auth.bootstrap?.user.displayName ?? "") { path.append(.account) })
            .navigationDestination(for: PlatformRoute.self) { destination($0) }
        }
    }

    /// El «+» de los módulos donde se da de alta algo.
    @ViewBuilder
    private func nuevo(_ modulo: String) -> some View {
        switch modulo {
        case "clients": EbtNuevo(que: "Nuevo cliente") { path.append(.clientNew) }
        case "events": EbtNuevo(que: "Nuevo evento") { path.append(.eventNew(scope.selected)) }
        default: EmptyView()
        }
    }

    /// Cambia la pantalla de arriba por otra: de un alta terminada no se vuelve al formulario.
    private func relevar(_ route: PlatformRoute) {
        if !path.isEmpty { path.removeLast() }
        path.append(route)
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
            PlatformMoreScreen(modulos: reparto.mas, onOpen: openModule)
        case "account":
            cuenta
        default:
            PlatformHomeScreen(
                onOpenEvent: onOpenEvent,
                onOpenOrder: { path.append(.order($0)) },
                onOpenClients: { openModule("clients") },
                onExit: onExit
            )
        }
    }

    private var cuenta: some View {
        PlatformAccountScreen {
            scope.reset()
            onLogout()
        }
    }

    private func openModule(_ key: String) {
        if ancho.grande || enBarra(key) {
            path = []
            tab = key
            return
        }
        switch key {
        case "home": path = []; tab = "home"
        case "clients": path.append(.clients)
        case "events": path.append(.events)
        case "orders": path.append(.orders)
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
                    onNewEvent: { path.append(.eventNew(id)) },
                    onOpenOrders: { openModule("orders") }
                )
            }
        case .clientNew:
            page("Nuevo cliente", context: "Su marca, su página y su cuenta") {
                PlatformNewClientScreen(onNewEvent: { relevar(.eventNew($0)) }, onOpenClient: { relevar(.client($0)) })
            }
        case .eventNew(let id):
            page("Nuevo evento", context: scope.name(of: id) ?? "Queda en borrador hasta que abras la venta") {
                PlatformNewEventScreen(organizationId: id, onOpenEvent: onOpenEvent, onOpenClient: { relevar(.client($0)) })
            }
        case .order(let id):
            page("Orden", context: clientName) { PlatformOrderDetailScreen(orderId: id) }
        case .clients:
            page("Clientes", context: "Organizaciones y sus dominios", modulo: "clients") { PlatformClientsScreen(onOpenClient: { path.append(.client($0)) }) }
        case .events:
            page("Eventos", context: clientName, modulo: "events") { PlatformEventsScreen(onOpenEvent: onOpenEvent) }
        case .orders:
            page("Órdenes", context: clientName) { PlatformOrdersScreen(onOpenOrder: { path.append(.order($0)) }) }
        case .account:
            page("Tu cuenta", context: auth.bootstrap?.user.displayName ?? "") { cuenta }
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
        modulo: String = "",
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
        .actions { nuevo(modulo) }
    }
}

/// Los módulos que no cupieron en la barra de abajo, en el mismo orden. La
/// cuenta va en el círculo de arriba.
struct PlatformMoreScreen: View {

    let modulos: [ModuleDef]
    let onOpen: (String) -> Void

    var body: some View {
        ScrollView {
            EbtCard(padding: 0) {
                VStack(spacing: 0) {
                    ForEach(modulos) { module in
                        if module.key != modulos.first?.key {
                            EbtDivider().padding(.leading, 72)
                        }
                        EbtRow(title: module.label, subtitle: module.blurb, icon: module.icon, action: { onOpen(module.key) })
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
            .columna()
        }
    }
}

/// Quién entró, con qué cliente trabaja y la salida.
struct PlatformAccountScreen: View {

    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var scope = PlatformScope.shared

    var body: some View {
        ScrollView {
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
            .padding(EbtDimens.gutter)
            .padding(.bottom, 32)
            .columna()
        }
    }
}
