import SwiftUI
import UIKit

/// Marca ExperienceBT: negro, blanco y plata, con cuatro tonos semanticos para
/// estados. Sigue el tema del dispositivo; en claro la plata se vuelve grafito
/// para que se lea. Los hex son EXACTAMENTE los de `EbtTheme.kt`.
enum EbtColors {
    static let ink = Color(claro: 0xF2F4F7, oscuro: 0x0A0A0C)
    static let inkSoft = Color(claro: 0xFAFBFC, oscuro: 0x111114)
    static let surface = Color(claro: 0xFFFFFF, oscuro: 0x17171B)
    static let surfaceHigh = Color(claro: 0xE8EBF0, oscuro: 0x1F1F24)
    static let border = Color(claro: 0xDCE0E7, oscuro: 0x2A2A30)
    static let borderStrong = Color(claro: 0xBFC5CF, oscuro: 0x3A3A42)
    static let paper = Color(claro: 0x0E1116, oscuro: 0xF4F4F5)
    static let muted = Color(claro: 0x4F5764, oscuro: 0xA1A1AA)
    static let faint = Color(claro: 0x667080, oscuro: 0x8A8A94)
    static let silver = Color(claro: 0x252B35, oscuro: 0xC0C0C0)
    static let silverBright = Color(claro: 0x3A4150, oscuro: 0xE4E4E7)

    // Semantica: solo para estado, nunca para decorar.
    static let success = Color(claro: 0x0B7A4B, oscuro: 0x34D399)
    static let warning = Color(claro: 0x8A5A00, oscuro: 0xFBBF24)
    static let danger = Color(claro: 0xBE2430, oscuro: 0xF87171)
    static let info = Color(claro: 0x0A6592, oscuro: 0x7DD3FC)

    /// Rojo de la rendija de Casa del Terror. Solo aparece en su marca.
    static let terrorRed = Color(ebtHex: 0xB3121B)

    /// Accion principal: verde a azul, una por pantalla. La misma del panel y la app del publico.
    static let cta = LinearGradient(
        colors: [Color(ebtHex: 0x0F7A43), Color(ebtHex: 0x0B6B7A), Color(ebtHex: 0x1D4ED8)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    /// Las graficas van en un solo violeta: los colores de estado quedan para el estado.
    static let grafica = Color(claro: 0x5B4BE0, oscuro: 0x8B7CF6)
    static let graficaSuave = grafica.opacity(0.34)

    /// La cifra principal de cada pantalla.
    static let principal = LinearGradient(
        colors: [Color(ebtHex: 0x3329B8), Color(ebtHex: 0x6D28D9), Color(ebtHex: 0xB0208F)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    /// Cromo del logo: la pestana activa, igual que en la app del publico.
    static let cromo = LinearGradient(
        colors: [Color(ebtHex: 0xF7F8FA), Color(ebtHex: 0xC9CED6), Color(ebtHex: 0xEDEFF2)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )
    static let sobreCromo = Color(ebtHex: 0x07080A)
}

/// Titulos y cifras grandes en la letra de la marca; lo demas, en la del sistema.
enum EbtTipo {
    private static let titular = "InterTight-ExtraBold"
    static let pantalla = Font.custom(titular, size: 28, relativeTo: .title)
    static let heroe = Font.custom(titular, size: 42, relativeTo: .largeTitle)
    static let cifra = Font.custom(titular, size: 22, relativeTo: .title2)
}

enum EbtTone: Sendable {
    case neutral, success, warning, danger, info, brand

    var fg: Color {
        switch self {
        case .neutral: return EbtColors.muted
        case .success: return EbtColors.success
        case .warning: return EbtColors.warning
        case .danger: return EbtColors.danger
        case .info: return EbtColors.info
        case .brand: return EbtColors.silver
        }
    }

    var bg: Color { fg.opacity(0.14) }
}

enum EbtDimens {
    static let gutter: CGFloat = 16
    static let gap: CGFloat = 12
    static let gapSmall: CGFloat = 8
    static let radius: CGFloat = 20
    static let radiusSmall: CGFloat = 14
    static let radiusPill: CGFloat = 999
    /// Alto minimo de cualquier cosa que se toque. En puerta se opera con
    /// guantes y mirando a la gente, no a la pantalla.
    static let touch: CGFloat = 48
}

extension Color {
    /// Un color para tema claro y otro para oscuro; el sistema elige.
    init(claro: UInt32, oscuro: UInt32) {
        self.init(uiColor: UIColor { rasgos in
            UIColor(Color(ebtHex: rasgos.userInterfaceStyle == .dark ? oscuro : claro))
        })
    }

    /// Color a partir del mismo entero hexadecimal que usa Android, para que los
    /// dos ficheros de tema se puedan comparar de un vistazo.
    init(ebtHex hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}

private struct Superficie<F: InsettableShape>: ViewModifier {
    @Environment(\.colorScheme) private var tema
    let forma: F

    func body(content: Content) -> some View {
        content
            .clipShape(forma)
            .background {
                forma.fill(EbtColors.surface)
                    .shadow(color: .black.opacity(tema == .dark ? 0 : 0.08), radius: 8, y: 3)
            }
            .overlay { if tema == .dark { forma.strokeBorder(EbtColors.border, lineWidth: 1) } }
    }
}

extension View {
    /// Tarjeta: sombra suave en claro; en oscuro, donde la sombra no se ve, una linea.
    func superficie<F: InsettableShape>(_ forma: F) -> some View { modifier(Superficie(forma: forma)) }

    func superficie() -> some View {
        superficie(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
    }

    /// Fondo y esquema de la app. Se aplica una sola vez en la raiz.
    func ebtTheme() -> some View {
        self
            .tint(EbtColors.silver)
            .background(EbtColors.ink)
            #if DEBUG
            // Capturas: el simulador de CI no le pasa el cambio de tema a la app.
            .preferredColorScheme(ProcessInfo.processInfo.environment["EBT_TEMA"] == "oscuro" ? .dark : nil)
            #endif
    }
}
