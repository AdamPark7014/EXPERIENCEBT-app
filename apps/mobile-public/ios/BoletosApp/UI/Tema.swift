import SwiftUI

/// Tokens de ExperienceBT (docs/IDENTIDAD-MARCA.md): negro profundo y plata cromada,
/// nunca dorado. Claro por omisión (regla de Adam para sus apps): perla y grafito.
struct Paleta {
    let oscuro: Bool
    let fondo: Color
    let superficie: Color
    let superficie2: Color
    let linea: Color
    let texto: Color
    let apagado: Color
    let plata: Color
    let foco: Color
    let exito: Color
    let aviso: Color
    let error: Color
    let sobreCromo = Color(hex: 0x07080A)

    static let clara = Paleta(oscuro: false, fondo: Color(hex: 0xF3F4F6), superficie: .white, superficie2: Color(hex: 0xE8EBEF),
                              linea: Color(hex: 0xD3D8DF), texto: Color(hex: 0x0B0D10), apagado: Color(hex: 0x4A515B), plata: Color(hex: 0x6B737E),
                              foco: Color(hex: 0x1F6FB2), exito: Color(hex: 0x0B7A4B), aviso: Color(hex: 0x8A5A00), error: Color(hex: 0xB3261E))
    static let oscura = Paleta(oscuro: true, fondo: Color(hex: 0x060708), superficie: Color(hex: 0x0D0F13), superficie2: Color(hex: 0x14171C),
                               linea: Color(hex: 0x262A31), texto: Color(hex: 0xF4F6F8), apagado: Color(hex: 0xA3AAB4), plata: Color(hex: 0xC7CCD4),
                               foco: Color(hex: 0x8FD0FF), exito: Color(hex: 0x3DDC97), aviso: Color(hex: 0xFFC46B), error: Color(hex: 0xFF8A80))
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}

/// Cromo del logo (ebt-mark.svg).
enum Cromo {
    static let degradado = LinearGradient(stops: [
        .init(color: .white, location: 0),
        .init(color: Color(hex: 0xD3D8DF), location: 0.28),
        .init(color: Color(hex: 0x9AA2AD), location: 0.5),
        .init(color: Color(hex: 0xF1F4F7), location: 0.66),
        .init(color: Color(hex: 0xB4BBC4), location: 0.86),
        .init(color: Color(hex: 0xE7EBF0), location: 1),
    ], startPoint: .topLeading, endPoint: .bottomTrailing)

    /// Suave para píldoras: el texto grafito manda.
    static let boton = LinearGradient(stops: [
        .init(color: Color(hex: 0xF7F8FA), location: 0),
        .init(color: Color(hex: 0xD9DDE3), location: 0.45),
        .init(color: Color(hex: 0xEEF1F4), location: 0.7),
        .init(color: Color(hex: 0xC9CED6), location: 1),
    ], startPoint: .topLeading, endPoint: .bottomTrailing)
}

enum Apariencia: String, CaseIterable, Identifiable {
    case claro, oscuro, sistema
    var id: String { rawValue }
    var titulo: String { switch self { case .claro: "Claro"; case .oscuro: "Oscuro"; case .sistema: "Sistema" } }
    var esquema: ColorScheme? { switch self { case .claro: .light; case .oscuro: .dark; case .sistema: nil } }
}

private struct PaletaKey: EnvironmentKey { static let defaultValue = Paleta.clara }
extension EnvironmentValues {
    var paleta: Paleta {
        get { self[PaletaKey.self] }
        set { self[PaletaKey.self] = newValue }
    }
}

/// Geist con Dynamic Type: cinco tamaños en toda la app (34 · 24 · 17 · 15 · 13).
enum Tipo {
    static func titulo() -> Font { .custom("Geist", size: 34, relativeTo: .largeTitle).weight(.semibold) }
    static func seccion() -> Font { .custom("Geist", size: 24, relativeTo: .title2).weight(.semibold) }
    static func renglon() -> Font { .custom("Geist", size: 17, relativeTo: .headline).weight(.semibold) }
    static func cuerpo() -> Font { .custom("Geist", size: 15, relativeTo: .body) }
    static func boton() -> Font { .custom("Geist", size: 15, relativeTo: .body).weight(.semibold) }
    static func nota() -> Font { .custom("Geist", size: 13, relativeTo: .footnote).weight(.medium) }
    static func etiqueta() -> Font { .custom("Geist", size: 13, relativeTo: .caption).weight(.semibold) }
}
