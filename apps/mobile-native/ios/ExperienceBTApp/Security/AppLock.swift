import LocalAuthentication
import SwiftUI

/// Bloqueo biometrico al volver a primer plano.
///
/// La tablet de taquilla y el telefono de puerta se quedan solos sobre el
/// mostrador con una sesion que puede vender y admitir gente. Face ID o el
/// codigo del dispositivo es lo que separa eso de que cualquiera lo levante.
enum AppLock {

    private static let defaultsKey = "ebt_app_lock_enabled"

    /// Preferencia del usuario. Activado por omision.
    static var isEnabled: Bool {
        get {
            if UserDefaults.standard.object(forKey: defaultsKey) == nil { return true }
            return UserDefaults.standard.bool(forKey: defaultsKey)
        }
        set { UserDefaults.standard.set(newValue, forKey: defaultsKey) }
    }

    /// Si el dispositivo tiene biometria o codigo configurado.
    static var isAvailable: Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: &error)
    }

    static var shouldLock: Bool { isEnabled && isAvailable }

    /// Nombre de lo que va a pedir, para poder decirselo al usuario.
    static var biometryLabel: String {
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
            return "el código del dispositivo"
        }
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        default: return "el código del dispositivo"
        }
    }

    static func authenticate(reason: String = "Desbloquea ExperienceBT para continuar") async -> Bool {
        let context = LAContext()
        var error: NSError?
        // Sin hardware de bloqueo no hay nada que verificar: dejar fuera al
        // cajero de un dispositivo sin codigo seria peor que no bloquear.
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { return true }
        return await withCheckedContinuation { continuation in
            context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
                continuation.resume(returning: success)
            }
        }
    }
}

/// Cubre la app cuando pasa a segundo plano con sesion abierta.
struct AppLockGate<Content: View>: View {

    @Environment(\.scenePhase) private var scenePhase
    @ObservedObject private var auth = AuthRepository.shared
    @State private var locked = false
    @State private var unlocking = false
    @State private var failed = false

    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        ZStack {
            content
            if locked && auth.isSignedIn {
                lockOverlay
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background, auth.isSignedIn, AppLock.shouldLock {
                locked = true
                failed = false
            }
            if phase == .active, locked {
                Task { await unlock() }
            }
        }
    }

    private var lockOverlay: some View {
        ZStack {
            EbtColors.ink.ignoresSafeArea()
            VStack(spacing: EbtDimens.gap) {
                EbtMark(size: 56)
                Text("ExperienceBT está bloqueado")
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Text(failed
                     ? "No se pudo verificar tu identidad. Inténtalo otra vez."
                     : "Confirma tu identidad con \(AppLock.biometryLabel) para continuar.")
                    .font(.footnote)
                    .foregroundStyle(failed ? EbtColors.danger : EbtColors.muted)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
                EbtPrimaryButton(unlocking ? "Verificando…" : "Desbloquear", isLoading: unlocking) {
                    Task { await unlock() }
                }
                .padding(.horizontal, 48)
            }
        }
    }

    @MainActor
    private func unlock() async {
        guard !unlocking else { return }
        unlocking = true
        let granted = await AppLock.authenticate()
        unlocking = false
        failed = !granted
        if granted { locked = false }
    }
}
