import AudioToolbox
import UIKit

/// Aviso físico del veredicto. En una puerta de noche, con ruido, el operador no
/// lee: siente y oye. Por eso cada caso vibra distinto y suena distinto.
/// Espejo de `ScanFeedback.kt`.
///
/// El háptico usa los generadores del sistema, que respetan los ajustes de
/// accesibilidad del usuario y no piden permiso alguno.
///
/// La clase no lleva `@MainActor` para que una vista pueda crearla en su propio
/// almacenamiento (`@State`); todas sus llamadas salen del cuerpo de la vista,
/// que ya corre en el hilo principal, que es lo que `UIFeedbackGenerator` exige.
final class ScanFeedback {

    var soundEnabled: Bool = true

    private let notification = UINotificationFeedbackGenerator()
    private let impact = UIImpactFeedbackGenerator(style: .medium)

    /// Sonidos de interfaz del sistema. No hay archivos de audio en el paquete a
    /// propósito: un tono propio obligaría a activar una sesión de audio y a
    /// pelearse con la música que el recinto ya está reproduciendo.
    private enum SystemSound {
        static let positive: SystemSoundID = 1057   // Tink
        static let neutral: SystemSoundID = 1104    // Tock
        static let negative: SystemSoundID = 1053   // Alerta descendente
    }

    private var repeticion: Task<Void, Never>?

    /// Prepara el motor háptico. Se llama al montar el escáner: sin esto el
    /// primer aviso del turno llega con retraso perceptible.
    func prepare() {
        notification.prepare()
        impact.prepare()
    }

    /// Entrada: un golpe y un tono corto. Salida: un golpe más suave y otro tono.
    /// Rechazo: vibración larga y el tono grave dos veces, para que se note con
    /// el teléfono en la mano y la vista en la gente.
    func play(_ verdict: ScanVerdict) {
        repeticion?.cancel()
        repeticion = nil
        switch verdict {
        case .admitted:
            notification.notificationOccurred(.success)
            sonar(SystemSound.positive)
        case .exited:
            impact.impactOccurred()
            sonar(SystemSound.neutral)
        case .offlineQueued:
            notification.notificationOccurred(.warning)
            sonar(SystemSound.neutral)
        default:
            AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
            sonar(SystemSound.negative)
            repeticion = Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 450_000_000)
                guard !Task.isCancelled, let self else { return }
                self.notification.notificationOccurred(.error)
                self.sonar(SystemSound.negative)
            }
        }
        prepare()
    }

    private func sonar(_ sonido: SystemSoundID) {
        if soundEnabled { AudioServicesPlaySystemSound(sonido) }
    }
}
