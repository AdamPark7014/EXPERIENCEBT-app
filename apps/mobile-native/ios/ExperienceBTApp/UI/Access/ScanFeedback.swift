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

    /// Prepara el motor háptico. Se llama al montar el escáner: sin esto el
    /// primer aviso del turno llega con retraso perceptible.
    func prepare() {
        notification.prepare()
        impact.prepare()
    }

    func play(_ verdict: ScanVerdict) {
        haptic(verdict)
        if soundEnabled { beep(verdict) }
    }

    private func haptic(_ verdict: ScanVerdict) {
        switch verdict {
        case .admitted:
            notification.notificationOccurred(.success)
        case .exited:
            impact.impactOccurred()
        case .offlineQueued:
            notification.notificationOccurred(.warning)
        default:
            notification.notificationOccurred(.error)
        }
        notification.prepare()
        impact.prepare()
    }

    private func beep(_ verdict: ScanVerdict) {
        switch verdict {
        case .admitted:
            AudioServicesPlaySystemSound(SystemSound.positive)
        case .exited:
            AudioServicesPlaySystemSound(SystemSound.neutral)
        case .offlineQueued:
            AudioServicesPlaySystemSound(SystemSound.neutral)
        default:
            AudioServicesPlaySystemSound(SystemSound.negative)
        }
    }
}
