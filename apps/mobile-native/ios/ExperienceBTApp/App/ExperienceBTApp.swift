import SwiftUI

/// Punto de entrada.
///
/// Tres cosas pasan aqui y en ningun otro sitio:
///   1. Arranca el vigilante de red, que es de quien depende toda la operacion
///      sin conexion.
///   2. Se cubre la app con el bloqueo biometrico cuando pasa a segundo plano.
///   3. Al volver a primer plano se renueva el token por adelantado y se
///      refrescan los permisos: en un evento, a alguien le pueden dar o quitar
///      acceso a mitad de la jornada.
@main
struct ExperienceBTApp: App {

    @StateObject private var appState = AppState()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            AppLockGate {
                RootView()
                    .environmentObject(appState)
            }
            .ebtTheme()
            .task {
                await MainActor.run { NetworkMonitor.shared.start() }
                guard AuthRepository.shared.isSignedIn else { return }
                // Al abrir con sesion guardada: si el perfil aterriza directo
                // (taquilla o acceso de un solo evento), no lo hacemos pasar
                // por el hub.
                await AuthRepository.shared.maybeRefresh()
                await AuthRepository.shared.refreshBootstrapQuietly()
                await MainActor.run { appState.landAfterAuth() }
            }
            .onOpenURL { url in
                PendingDeepLink.shared.ingest(url)
                appState.applyPendingDeepLink()
            }
            .onChange(of: scenePhase) { _, phase in
                guard phase == .active, AuthRepository.shared.isSignedIn else { return }
                Task {
                    await AuthRepository.shared.maybeRefresh()
                    await AuthRepository.shared.refreshBootstrapQuietly()
                }
            }
        }
    }
}
