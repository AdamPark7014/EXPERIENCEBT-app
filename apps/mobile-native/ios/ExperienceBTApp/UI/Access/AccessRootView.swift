import SwiftUI

/// Rutas de las cuatro pestañas de la puerta.
enum AccessRoutes {
    static let scan = "access/scan"
    static let activity = "access/activity"
    static let aforo = "access/aforo"
    static let settings = "access/settings"
}

/// Control de acceso: la app de puerta.
///
/// Cuatro pestañas sobre un mismo estado (una sola instancia de
/// `AccessViewModel` en la raíz, no una por pestaña) y una barra de estado de
/// red que no desaparece nunca: en puerta, saber si lo que acabas de escanear ya
/// llegó al servidor es tan importante como el veredicto.
///
/// No usa `TabView`: montaría las cuatro pestañas a la vez y eso significa abrir
/// la cámara aunque nadie esté escaneando.
struct AccessRootView: View {

    let eventId: String
    let onExit: () -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var sync = SyncStatusBus.shared
    @ObservedObject private var queue = ScanQueueSync.shared
    @StateObject private var viewModel = AccessViewModel()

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

    var body: some View {
        EbtModuleScaffold(
            title: Self.tabs.first { $0.route == route }?.label ?? Surface.access.title,
            context: event?.title ?? "Evento",
            onBack: {
                // Atrás dentro del módulo devuelve a Escanear; solo desde ahí
                // sale de la puerta. Es el gesto que impide salir sin querer.
                if route == AccessRoutes.scan {
                    onExit()
                } else {
                    route = AccessRoutes.scan
                }
            }
        ) {
            content
        }
        .actions {
            if let verPublico = EquipoPuente.verPublico {
                Button(action: verPublico) {
                    Image(systemName: "ticket")
                        .foregroundStyle(EbtColors.muted)
                        .frame(width: 40, height: 40)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Ver como comprador")
            }
            Button {
                confirmLogout = true
            } label: {
                Image(systemName: "rectangle.portrait.and.arrow.right")
                    .foregroundStyle(EbtColors.muted)
                    .frame(width: 40, height: 40)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cerrar sesión")
        }
        .topExtra {
            syncBar
        }
        .pestanas {
            if event != nil && canScan {
                EbtBottomBar(tabs: Self.tabs, selected: route) { route = $0 }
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

    /// Barra de red y cola. Toca para forzar el reenvío: en puerta el operador
    /// quiere poder empujarlo cuando ve volver la señal.
    private var syncBar: some View {
        let bar = accessSyncBar(sync.status)
        return EbtSyncBar(bar.text, tone: bar.tone) { queue.requestSync() }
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
                canReadReports: canReadReports
            )
        case AccessRoutes.settings:
            AccessSettingsScreen(viewModel: viewModel)
        default:
            ScanScreen(viewModel: viewModel) { route = AccessRoutes.settings }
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
