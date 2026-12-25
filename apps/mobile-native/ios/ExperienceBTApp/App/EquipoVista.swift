import SwiftUI

/// Permiso de la API que presta la app de boletos.
public struct EquipoAcceso: Sendable {
    public let token: String
    public let vence: Date

    public init(token: String, vence: Date) {
        self.token = token
        self.vence = vence
    }
}

/// Lo que la app de boletos le presta a estos módulos cuando viven dentro de ella.
///
/// Un solo dueño del refresh: si las dos partes renovaran con el mismo, la API lo
/// leería como reuso y revocaría TODAS las sesiones de la persona. En la app del
/// equipo suelta todo esto es nil y manda `AuthRepository`.
enum EquipoPuente {
    private static let candado = NSLock()
    private static var _renovar: (@Sendable () async -> EquipoAcceso?)?

    static var renovar: (@Sendable () async -> EquipoAcceso?)? {
        get { candado.lock(); defer { candado.unlock() }; return _renovar }
        set { candado.lock(); _renovar = newValue; candado.unlock() }
    }

    @MainActor static var salir: (() -> Void)?
    /// Cartelera y compras personales. Solo existe dentro de la app de boletos.
    @MainActor static var verPublico: (() -> Void)?

    static var prestado: Bool { renovar != nil }
}

/// Lo que la app de boletos hace al cerrar su sesión.
public enum EquipoSesion {
    /// Olvida el permiso prestado y lo que se vio con él.
    @MainActor public static func olvidar() { AuthRepository.shared.dropSession() }
}

/// Los módulos del puesto dentro de la app de boletos: plataforma, consola del
/// evento, taquilla y acceso, según `SurfaceResolver`.
public struct EquipoVista: View {

    private let correo: String
    private let rol: String
    private let renovar: @Sendable () async -> EquipoAcceso?
    private let verPublico: () -> Void
    private let salir: () -> Void

    @StateObject private var app = AppState()
    @Environment(\.scenePhase) private var fase
    @State private var listo = false
    @State private var fallo = false

    public init(
        correo: String,
        rol: String,
        renovar: @escaping @Sendable () async -> EquipoAcceso?,
        verPublico: @escaping () -> Void,
        salir: @escaping () -> Void
    ) {
        self.correo = correo
        self.rol = rol
        self.renovar = renovar
        self.verPublico = verPublico
        self.salir = salir
    }

    public var body: some View {
        Group {
            if listo {
                AppLockGate { RootView().environmentObject(app) }
            } else if fallo {
                EbtScreen {
                    EbtOffline(onRetry: { Task { await preparar() } })
                    EbtSecondaryButton("Ver como comprador", action: verPublico)
                        .padding(EbtDimens.gutter)
                }
            } else {
                EbtLoading("Preparando tu espacio…")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(EbtColors.ink.ignoresSafeArea())
        .tint(EbtColors.silver)
        .task { await preparar() }
        .onChange(of: fase) { _, nueva in
            guard nueva == .active, listo else { return }
            Task {
                await AuthRepository.shared.maybeRefresh()
                await AuthRepository.shared.refreshBootstrapQuietly()
            }
        }
    }

    @MainActor
    private func preparar() async {
        fallo = false
        EquipoPuente.renovar = renovar
        EquipoPuente.salir = salir
        EquipoPuente.verPublico = verPublico
        NetworkMonitor.shared.start()

        let auth = AuthRepository.shared
        // Otra persona entró en este teléfono: nada de lo anterior sirve.
        if let previa = auth.currentSession, previa.email.lowercased() != correo.lowercased() || previa.role != rol {
            auth.dropSession()
        }
        if let acceso = await renovar() {
            auth.prestar(acceso, correo: correo, rol: rol)
        }
        // Sin señal se abre con lo último que se guardó: la puerta y la caja siguen.
        if auth.bootstrap == nil { _ = try? await auth.loadBootstrap() } else { await auth.refreshBootstrapQuietly() }
        guard auth.isSignedIn, auth.bootstrap != nil else {
            fallo = true
            return
        }
        app.landAfterAuth()
        listo = true
    }
}

/// Fila «Ver como comprador» de los menús de cuenta. No ocupa nada en la app del
/// equipo suelta.
struct EbtVerPublico: View {
    var body: some View {
        if let abrir = EquipoPuente.verPublico {
            EbtSecondaryButton("Ver como comprador", action: abrir)
        }
    }
}
