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

    /// Solo si hay un cliente elegido: lo que se ve es de él y no de todos.
    private var clientName: String? { scope.name(of: scope.selected) }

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
                onBack: enBarra(tab) ? nil : { tab = enBarra("more") ? "more" : "home" }
            ) {
                tabContent
            }
            .actions {
                nuevo(tab)
            }
            // En Inicio, el cliente y la cuenta van sobre la foto del evento que sigue.
            .sinEncabezado(tab == "home" && !ancho.grande)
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
        case "events":
            PildoraCliente()
            EbtNuevo(que: "Nuevo evento") { path.append(.eventNew(scope.selected)) }
        case "orders", "payouts", "reports", "audit": PildoraCliente()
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
                onOpenClients: { openModule("clients") },
                onOpenModule: openModule,
                onNewEvent: { path.append(.eventNew(scope.selected)) },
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
            page(scope.name(of: id) ?? "Cliente") {
                PlatformClientDetailScreen(
                    organizationId: id,
                    onOpenEvent: onOpenEvent,
                    onNewEvent: { path.append(.eventNew(id)) },
                    onOpenOrders: { openModule("orders") }
                )
            }
        case .clientNew:
            page("Nuevo cliente") {
                PlatformNewClientScreen(onNewEvent: { relevar(.eventNew($0)) }, onOpenClient: { relevar(.client($0)) })
            }
        case .eventNew(let id):
            page("Nuevo evento") {
                PlatformNewEventScreen(organizationId: id, onOpenEvent: onOpenEvent, onOpenClient: { relevar(.client($0)) })
            }
        case .order(let id):
            page("Orden", context: clientName) { PlatformOrderDetailScreen(orderId: id) }
        case .clients:
            page("Clientes", modulo: "clients") { PlatformClientsScreen(onOpenClient: { path.append(.client($0)) }) }
        case .events:
            page("Eventos", modulo: "events") { PlatformEventsScreen(onOpenEvent: onOpenEvent) }
        case .orders:
            page("Órdenes", modulo: "orders") { PlatformOrdersScreen(onOpenOrder: { path.append(.order($0)) }) }
        case .account:
            page("Tu cuenta") { cuenta }
        case .accounting:
            page("Cuentas") { PlatformAccountingScreen() }
        case .payouts:
            page("Liquidaciones", modulo: "payouts") { PlatformPayoutsScreen() }
        case .reports:
            page("Reportes", modulo: "reports") { PlatformReportsScreen(onOpenEvent: onOpenEvent) }
        case .audit:
            page("Auditoría", modulo: "audit") { PlatformAuditScreen() }
        case .venues:
            page("Recintos") {
                PlatformVenuesScreen(onOpenVenue: { path.append(.venue($0.id, $0.name)) })
            }
        case .venue(let id, let name):
            page(name) { PlatformVenueDetailScreen(venueId: id) }
        }
    }

    private func page<Content: View>(
        _ title: String,
        context: String? = nil,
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

    @Environment(\.dynamicTypeSize) private var letra

    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: letra.isAccessibilitySize ? 240 : 150), spacing: 12, alignment: .top)], spacing: 12) {
                ForEach(modulos) { modulo in
                    Button { onOpen(modulo.key) } label: {
                        VStack(alignment: .leading, spacing: 10) {
                            EbtIcono3D(modulo.icon, size: 56)
                            Text(modulo.label)
                                .font(.body.weight(.semibold))
                                .foregroundStyle(EbtColors.paper)
                                .multilineTextAlignment(.leading)
                        }
                        .padding(EbtDimens.gutter)
                        .frame(maxWidth: .infinity, minHeight: 124, alignment: .leading)
                        .background(EbtColors.surfaceHigh, in: RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(modulo.label)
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

    private var nombre: String { auth.bootstrap?.user.displayName ?? "" }

    var body: some View {
        ScrollView {
            HStack(spacing: EbtDimens.gutter) {
                EbtAvatar(nombre: nombre, lado: 76)
                VStack(alignment: .leading, spacing: 2) {
                    Text(nombre.isEmpty ? "Tu sesión" : nombre).font(EbtTipo.pantalla).foregroundStyle(EbtColors.paper)
                    if let correo = auth.bootstrap?.user.email {
                        Text(correo).font(.subheadline).foregroundStyle(EbtColors.muted)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.top, EbtDimens.gap)
            .columna()
            EbtCard {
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
