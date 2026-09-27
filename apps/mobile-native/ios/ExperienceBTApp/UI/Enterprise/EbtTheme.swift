import SwiftUI

/// Marca ExperienceBT: negro, blanco y plata. Un solo acento (plata) y cuatro
/// tonos semanticos para estados. Nada calido: el naranja de Pumpkin ya no
/// existe. Los hex son EXACTAMENTE los de `EbtTheme.kt`.
///
/// Tema oscuro fijo a proposito: la app vive en puertas y taquillas de noche, y
/// el chrome negro es la marca en todas las superficies web. Por eso la plist
/// declara `UIUserInterfaceStyle = Dark` y aqui no hay variante clara.
enum EbtColors {
    static let ink = Color(ebtHex: 0x0A0A0C)
    static let inkSoft = Color(ebtHex: 0x111114)
    static let surface = Color(ebtHex: 0x17171B)
    static let surfaceHigh = Color(ebtHex: 0x1F1F24)
    static let border = Color(ebtHex: 0x2A2A30)
    static let borderStrong = Color(ebtHex: 0x3A3A42)
    static let paper = Color(ebtHex: 0xF4F4F5)
    static let muted = Color(ebtHex: 0xA1A1AA)
    static let faint = Color(ebtHex: 0x6B6B75)
    static let silver = Color(ebtHex: 0xC0C0C0)
    static let silverBright = Color(ebtHex: 0xE4E4E7)

    // Semantica: solo para estado, nunca para decorar.
    static let success = Color(ebtHex: 0x34D399)
    static let warning = Color(ebtHex: 0xFBBF24)
    static let danger = Color(ebtHex: 0xF87171)
    static let info = Color(ebtHex: 0x7DD3FC)

    /// Rojo de la rendija de Casa del Terror. Solo aparece en su marca.
    static let terrorRed = Color(ebtHex: 0xB3121B)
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
    static let radius: CGFloat = 12
    static let radiusSmall: CGFloat = 8
    static let radiusPill: CGFloat = 999
    /// Alto minimo de cualquier cosa que se toque. En puerta se opera con
    /// guantes y mirando a la gente, no a la pantalla.
    static let touch: CGFloat = 48
}

extension Color {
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

extension View {
    /// Fondo y esquema de la app. Se aplica una sola vez en la raiz.
    func ebtTheme() -> some View {
        self
            .preferredColorScheme(.dark)
            .tint(EbtColors.silver)
            .background(EbtColors.ink)
    }
}
