import Combine
import SwiftUI

/// Grafo raiz. Un login, y desde ahi cuatro superficies.
///
/// Arriba va el aviso de red y de cola, solo si hay algo que decir. Puerta y
/// taquilla llevan el suyo. Y encima de todo, el aviso de sesion caducada, que puede
/// llegar desde cualquier peticion de cualquier pantalla.
struct RootView: View {

    @EnvironmentObject private var app: AppState
    @ObservedObject private var auth = AuthRepository.shared

    @State private var showSessionExpired = false

    var body: some View {
        GeometryReader { geo in
            VStack(spacing: 0) {
                if !conAvisoPropio { OfflineBanner() }
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .environment(\.ancho, .de(geo.size.width))
        }
        .background(EbtColors.ink)
        .onReceive(NotificationCenter.default.publisher(for: SessionEvents.expired)) { _ in
            // Si ya estamos en el login no hay nada que avisar.
            if case .login = app.route { return }
            showSessionExpired = true
        }
        .alert("Sesión expirada", isPresented: $showSessionExpired) {
            Button("Iniciar sesión") { app.goLogin() }
        } message: {
            Text("Tu sesión ya no es válida. Inicia sesión de nuevo para continuar.")
        }
    }

    private var conAvisoPropio: Bool {
        switch app.route {
        case .access, .pos: return true
        default: return false
        }
    }

    @ViewBuilder
    private var content: some View {
        switch app.route {
        case .login:
            LoginView(onLoggedIn: { app.landAfterAuth() })

        case .hub:
            HubView(
                onOpenPlatform: { app.route = .platform },
                onOpenEvent: { app.route = .event(eventId: $0, module: nil) },
                onOpenAccess: { app.route = .access(eventId: $0) },
                onOpenPos: { app.route = .pos(eventId: $0) },
                onLogout: { Task { await app.logout() } }
            )

        case .platform:
            ModuleRouter.root(surface: .platform, context: platformContext)

        case .event(let eventId, let module):
            ModuleRouter.view(
                surface: .events,
                key: module ?? "overview",
                context: eventContext(eventId)
            )

        case .access(let eventId):
            ModuleRouter.root(surface: .access, context: fieldContext(eventId))

        case .pos(let eventId):
            ModuleRouter.root(surface: .pos, context: fieldContext(eventId))
        }
    }

    // MARK: Contextos del router

    private var platformContext: ModuleRouteContext {
        var context = ModuleRouteContext()
        context.onOpenEvent = { app.route = .event(eventId: $0, module: nil) }
        context.onExit = { app.goHub() }
        context.onLogout = { Task { await app.logout() } }
        return context
    }

    private func eventContext(_ eventId: String) -> ModuleRouteContext {
        var context = ModuleRouteContext(eventId: eventId)
        context.onOpenAccess = { app.route = .access(eventId: eventId) }
        context.onOpenPos = { app.route = .pos(eventId: eventId) }
        context.onExit = { app.goHub() }
        context.onLogout = { Task { await app.logout() } }
        return context
    }

    private func fieldContext(_ eventId: String) -> ModuleRouteContext {
        var context = ModuleRouteContext(eventId: eventId)
        context.onExit = { app.goHub() }
        context.onLogout = { Task { await app.logout() } }
        return context
    }
}
