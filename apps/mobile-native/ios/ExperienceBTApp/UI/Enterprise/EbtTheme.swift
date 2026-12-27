import SwiftUI
import UIKit

/// Marca ExperienceBT: negro, blanco y plata, con cuatro tonos semanticos para
/// estados. Sigue el tema del dispositivo; en claro la plata se vuelve grafito
/// para que se lea. Los hex son EXACTAMENTE los de `EbtTheme.kt`.
enum EbtColors {
    static let ink = Color(claro: 0xFFFFFF, oscuro: 0x0A0B0D)
    static let inkSoft = Color(claro: 0xF7F8FA, oscuro: 0x111317)
    static let surface = Color(claro: 0xFFFFFF, oscuro: 0x0F1114)
    static let surfaceHigh = Color(claro: 0xF0F2F5, oscuro: 0x1C1F24)
    static let border = Color(claro: 0xE3E6EB, oscuro: 0x25282E)
    static let borderStrong = Color(claro: 0xC3C9D2, oscuro: 0x3A3F47)
    static let paper = Color(claro: 0x0A0B0D, oscuro: 0xF5F6F8)
    static let muted = Color(claro: 0x4F5764, oscuro: 0xA1A1AA)
    static let faint = Color(claro: 0x667080, oscuro: 0x8A8A94)
    /// Lo elegido y los íconos: tinta, nunca un color.
    static let silver = paper

    // Semantica: solo para estado, nunca para decorar.
    static let success = Color(claro: 0x0B7A4B, oscuro: 0x34D399)
    static let warning = Color(claro: 0x8A5A00, oscuro: 0xFBBF24)
    static let danger = Color(claro: 0xBE2430, oscuro: 0xF87171)
    static let info = Color(claro: 0x0A6592, oscuro: 0x7DD3FC)

    /// Acciones de texto: «Cambiar», «Ver todo».
    static let enlace = Color(claro: 0x1D4ED8, oscuro: 0x7FB0FF)

    /// Accion principal: verde a azul, una por pantalla. La misma del panel y la app del publico.
    static let cta = LinearGradient(
        colors: [Color(ebtHex: 0x0F7A43), Color(ebtHex: 0x0B6B7A), Color(ebtHex: 0x1D4ED8)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    /// Las graficas van en tinta: los colores de estado quedan para el estado.
    static let grafica = paper
    static let graficaSuave = paper.opacity(0.16)

    /// Un evento sin foto, o mientras llega. Cada evento conserva siempre el mismo color.
    static func sinFoto(_ nombre: String) -> LinearGradient {
        let pares: [(UInt32, UInt32)] = [(0x5B3FD6, 0x2A1C73), (0x1677C9, 0x0B3A6E), (0x0E8A6B, 0x07463A), (0xC2417C, 0x641C45), (0xC4581F, 0x6B2A10), (0x3F5BD9, 0x1D2A73)]
        let suma = nombre.unicodeScalars.reduce(0) { ($0 + Int($1.value)) % 9973 }
        let (a, b) = pares[suma % pares.count]
        return LinearGradient(colors: [Color(ebtHex: a), Color(ebtHex: b)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }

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
    /// Titulo de una pantalla a la que se entra desde otra.
    static let modulo = Font.custom(titular, size: 21, relativeTo: .title3)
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
    static let radius: CGFloat = 16
    static let radiusSmall: CGFloat = 13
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

extension View {
    /// Filas o campos que se tocan: una linea alrededor, sin sombra.
    func superficie() -> some View {
        let forma = RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous)
        return self
            .background(EbtColors.surface)
            .clipShape(forma)
            .overlay { forma.strokeBorder(EbtColors.border, lineWidth: 1) }
    }

    /// Fondo y esquema de la app. Se aplica una sola vez en la raiz.
    func ebtTheme() -> some View {
        self
            .tint(EbtColors.silver)
            .background(EbtColors.ink)
            #if DEBUG
            // Capturas: el simulador de CI no le pasa el cambio de tema a la app, y
            // solo hay uno: la pantalla chica se recorta a su medida.
            .frame(
                width: ProcessInfo.processInfo.environment["EBT_PANTALLA"] == "chica" ? 375 : nil,
                height: ProcessInfo.processInfo.environment["EBT_PANTALLA"] == "chica" ? 667 : nil
            )
            .preferredColorScheme(ProcessInfo.processInfo.environment["EBT_TEMA"] == "oscuro" ? .dark : nil)
            #endif
    }
}
