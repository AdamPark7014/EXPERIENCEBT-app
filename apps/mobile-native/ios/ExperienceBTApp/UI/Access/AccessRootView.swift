import SwiftUI

/// Pantallas de la puerta.
enum AccessRoutes {
    static let scan = "access/scan"
    static let activity = "access/activity"
    static let aforo = "access/aforo"
    static let settings = "access/settings"
}

/// Control de acceso: la app de puerta.
///
/// El escáner ocupa toda la pantalla; actividad, aforo y ajustes se abren desde
/// él y comparten un mismo estado, así que ir y volver no pierde los contadores
/// del turno. En iPad van en el menú de la izquierda.
struct AccessRootView: View {

    let eventId: String
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var sync = SyncStatusBus.shared
    @ObservedObject private var queue = ScanQueueSync.shared
    @StateObject private var viewModel = AccessViewModel()
    /// Sin observar: solo se repinta quien lo enseña.
    @State private var aforo = AforoViewModel()
    @Environment(\.ancho) private var ancho

    @State private var route = AccessRoutes.scan
    @State private var confirmLogout = false
    @State private var bootLoading = false
    @State private var bootError: String?
    @State private var pending = 0

    init(eventId: String, onExit: @escaping () -> Void, onLogout: @escaping () -> Void) {
        self.eventId = eventId
        self.onExit = onExit
        self.onLogout = onLogout
    }

    private static let tabs = [
        EbtTab(route: AccessRoutes.scan, label: "Escanear", icon: "mod-accesos"),
        EbtTab(route: AccessRoutes.activity, label: "Actividad", icon: "mod-reloj"),
        EbtTab(route: AccessRoutes.aforo, label: "Aforo", icon: "mod-llegar"),
        EbtTab(route: AccessRoutes.settings, label: "Ajustes", icon: "mod-ajustes")
    ]

    private var event: EventCard? {
        auth.bootstrap?.events.first { $0.id == eventId }
    }

    private var isPlatformOperator: Bool {
        auth.bootstrap?.isPlatformOperator ?? false
    }

    private var canScan: Bool {
        isPlatformOperator || event?.can("ticket:scan") == true
    }

    private var canReadReports: Bool {
        isPlatformOperator || event?.can("analytics:read") == true
    }

    private var enEscaner: Bool { route == AccessRoutes.scan && event != nil && canScan }

    var body: some View {
        // `ZStack` y no `Group`: la puerta se conecta una vez, no en cada cambio
        // de pantalla.
        ZStack {
            if enEscaner {
                HStack(spacing: 0) {
                    if ancho.grande { menu }
                    ScanScreen(
                        viewModel: viewModel,
                        aforo: aforo,
                        eventId: eventId,
                        organizationId: event?.organization.id,
                        canReadReports: canReadReports,
                        onBack: onExit,
                        onOpen: { route = $0 }
                    )
                }
            } else {
                EbtModuleScaffold(
                    title: Self.tabs.first { $0.route == route && route != AccessRoutes.scan }?.label ?? Surface.access.title,
                    onBack: {
                        // Atrás devuelve al escáner; solo desde ahí se sale de la puerta.
                        if route == AccessRoutes.scan { onExit() } else { route = AccessRoutes.scan }
                    }
                ) {
                    content
                }
                .topExtra {
                    if let aviso = accessSyncBar(sync.status) {
                        EbtSyncBar(aviso.text, tone: aviso.tone) { queue.requestSync() }
                    }
                }
                .pestanas {
                    // En iPhone todo se abre desde el escáner y «Volver» regresa a él.
                    if ancho.grande && event != nil && canScan { menu }
                }
            }
        }
        .task {
            pending = OfflineQueue.shared.pendingCount
            guard let card = event else { return }
            await viewModel.bind(eventId: card.id, defaultStation: card.station ?? "")
        }
        .onDisappear { viewModel.unbind() }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
        .alert("Cerrar sesión", isPresented: $confirmLogout) {
            Button("Cerrar sesión", role: .destructive) { onLogout() }
            Button("Seguir en la puerta", role: .cancel) {}
        } message: {
            Text(pending > 0
                 ? "Quedan \(pending) escaneos guardados sin enviar. Si cierras sesión ahora no se podrán reenviar hasta que alguien vuelva a entrar en este dispositivo."
                 : "Se cerrará la sesión en este dispositivo. El historial del turno se pierde.")
        }
    }

    private var menu: some View {
        EbtBottomBar(tabs: Self.tabs, selected: route) { route = $0 }
    }

    @ViewBuilder
    private var content: some View {
        if auth.bootstrap == nil {
            missingBootstrap
        } else if event == nil {
            EbtScreen {
                EbtEmpty(
                    "Evento no disponible",
                    body: "Este evento ya no está entre los que puedes operar. Pide que te asignen de nuevo o vuelve al inicio.",
                    actionLabel: "Volver",
                    onAction: onExit
                )
            }
        } else if !canScan {
            EbtScreen {
                EbtForbidden("el control de acceso de este evento")
            }
        } else {
            tab
        }
    }

    @ViewBuilder
    private var tab: some View {
        switch route {
        case AccessRoutes.activity:
            AccessActivityScreen(viewModel: viewModel)
        case AccessRoutes.aforo:
            AccessAforoScreen(
                eventId: eventId,
                organizationId: event?.organization.id,
                canReadReports: canReadReports,
                viewModel: aforo
            )
        case AccessRoutes.settings:
            AccessSettingsScreen(viewModel: viewModel) { confirmLogout = true }
        default:
            EmptyView()
        }
    }

    @ViewBuilder
    private var missingBootstrap: some View {
        EbtScreen {
            if bootLoading {
                EbtLoading("Cargando el evento…")
            } else if let bootError {
                EbtError(bootError) { Task { await reloadBootstrap() } }
            } else {
                EbtEmpty(
                    "Sin datos del evento",
                    body: "Todavía no se descargaron tus eventos en este dispositivo.",
                    actionLabel: "Cargar",
                    onAction: { Task { await reloadBootstrap() } }
                )
            }
        }
    }

    @MainActor
    private func reloadBootstrap() async {
        bootLoading = true
        bootError = nil
        do {
            try await auth.loadBootstrap()
        } catch {
            bootError = error.toUserMessage(fallback: "No se pudieron cargar tus eventos.")
        }
        bootLoading = false
    }
}
