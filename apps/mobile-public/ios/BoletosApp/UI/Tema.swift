import SwiftUI

/// Tokens de la app del comprador (ronda 6, `.ai/drafts/app-publica-ronda-6.md`).
///
/// Neutros para todo y un solo acento de la Feria, el rosa mexicano, que solo pinta el botón primario de cada
/// pantalla y el foco. Verde solo para «válido / a la venta». El cromo del logo solo va en el nombre del evento del
/// pase, su filo y la marca. Claro por omisión (regla de Adam para sus apps); el oscuro es «negro de sala».
struct Paleta {
    let oscuro: Bool
    /// Fondo de pantalla (agrupado, como Ajustes).
    let fondo: Color
    /// Tarjetas y listas agrupadas.
    let superficie: Color
    /// Botón tonal, campos, píldora activa.
    let superficie2: Color
    /// Divisores y filo de tarjetas en oscuro.
    let linea: Color
    let texto: Color
    let apagado: Color
    /// Rosa mexicano (o el color del cliente, ronda 9): solo el primario y el foco.
    var acento: Color
    var sobreAcento: Color
    let exito: Color
    let aviso: Color
    let error: Color
    let sombra: Color
    /// Tinta para ir encima del cromo (tarjeta del boleto en Comprar).
    let sobreCromo = Color(hex: 0x07080A)
    /// Enlaces y cifras resaltadas con el color del cliente (≥ 4.5:1). Sin marca, la tinta.
    var acentoTexto: Color?
    /// Superficie fuerte del cliente (héroe sin foto). Texto blanco encima.
    var profundo = Color(hex: 0x15181D)
    /// Tokens con los que se tiñó (nil = canon).
    var marca: MarcaCliente.Tokens?
    /// Degradado del primario en la app ExperienceBT; `nil`: el acento plano del cliente.
    var cta: LinearGradient?

    var tintaAcento: Color { acentoTexto ?? texto }

    /// Misma paleta con el acento del cliente (ronda 9 §4.2): neutros, semánticos y QR no cambian.
    func conMarca(_ t: MarcaCliente.Tokens?) -> Paleta {
        guard let t else { return self }
        var p = self
        p.acento = Color(hexTexto: t.acento)
        p.sobreAcento = Color(hexTexto: t.sobreAcento)
        p.acentoTexto = Color(hexTexto: t.acentoTexto)
        p.profundo = Color(hexTexto: t.profundo)
        p.marca = t
        return p
    }

    /// El casco de la app ExperienceBT: tinta, cromo y verde a azul en lo principal. Ningún color de cliente.
    func dePlataforma() -> Paleta {
        var p = self
        p.acento = Color(hex: 0x0B6B7A)
        p.sobreAcento = .white
        p.acentoTexto = oscuro ? Color(hex: 0x6FC7E8) : Color(hex: 0x1D4ED8)
        p.profundo = Color(hex: 0x14171C)
        p.cta = Self.degradadoCta
        return p
    }

    static let degradadoCta = LinearGradient(colors: [Color(hex: 0x0F7A43), Color(hex: 0x0B6B7A), Color(hex: 0x1D4ED8)],
                                             startPoint: .topLeading, endPoint: .bottomTrailing)

    /// Relleno del botón primario.
    var rellenoPrimario: AnyShapeStyle { cta.map { AnyShapeStyle($0) } ?? AnyShapeStyle(acento) }

    static let clara = Paleta(
        oscuro: false,
        fondo: Color(hex: 0xF2F3F5), superficie: .white, superficie2: Color(hex: 0xE8EAED),
        linea: Color(hex: 0x0B0D10, alpha: 0.10), texto: Color(hex: 0x0B0D10), apagado: Color(hex: 0x5A616B),
        acento: Color(hex: 0xE6007E), sobreAcento: .white,
        exito: Color(hex: 0x0B7A4B), aviso: Color(hex: 0x8A5A00), error: Color(hex: 0xB3261E),
        sombra: Color(hex: 0x0B0D10, alpha: 0.06)
    )
    static let oscura = Paleta(
        oscuro: true,
        fondo: Color(hex: 0x050506), superficie: Color(hex: 0x121418), superficie2: Color(hex: 0x1D2026),
        linea: Color(hex: 0xFFFFFF, alpha: 0.08), texto: Color(hex: 0xF4F6F8), apagado: Color(hex: 0x9EA5AF),
        acento: Color(hex: 0xFF3FA4), sobreAcento: .white,
        exito: Color(hex: 0x3DDC97), aviso: Color(hex: 0xFFC46B), error: Color(hex: 0xFF8A80),
        sombra: .clear
    )
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}

/// Cromo del logo (ebt-mark.svg): nombre del evento en el pase, filo del pase y tarjeta del producto.
enum Cromo {
    static let degradado = LinearGradient(stops: [
        .init(color: .white, location: 0),
        .init(color: Color(hex: 0xD3D8DF), location: 0.28),
        .init(color: Color(hex: 0x9AA2AD), location: 0.5),
        .init(color: Color(hex: 0xF1F4F7), location: 0.66),
        .init(color: Color(hex: 0xB4BBC4), location: 0.86),
        .init(color: Color(hex: 0xE7EBF0), location: 1),
    ], startPoint: .topLeading, endPoint: .bottomTrailing)

    /// Cromo apenas insinuado: la tarjeta del boleto en Comprar, donde manda el texto en tinta.
    static let sutil = LinearGradient(stops: [
        .init(color: Color(hex: 0xFAFBFC), location: 0),
        .init(color: Color(hex: 0xE4E7EB), location: 0.45),
        .init(color: Color(hex: 0xF3F5F7), location: 0.7),
        .init(color: Color(hex: 0xD9DDE3), location: 1),
    ], startPoint: .topLeading, endPoint: .bottomTrailing)
}

extension Cromo {
    /// Grafito: la tarjeta del boleto en Comprar con la app en oscuro (mismo brillo diagonal, sin deslumbrar).
    static let grafito = LinearGradient(stops: [
        .init(color: Color(hex: 0x2B2F36), location: 0),
        .init(color: Color(hex: 0x1A1D22), location: 0.45),
        .init(color: Color(hex: 0x262A31), location: 0.7),
        .init(color: Color(hex: 0x16181C), location: 1),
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

/// Escala de espacio (4/8/12/16/24/32), margen lateral y radios (continuos).
enum Medida {
    static let xs: CGFloat = 4
    static let s: CGFloat = 8
    static let m: CGFloat = 12
    static let l: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32
    /// Margen lateral de todas las pantallas.
    static let margen: CGFloat = 20
    /// Filas, campos y franjas.
    static let radioFila: CGFloat = 12
    /// Tarjetas y listas agrupadas.
    static let radioTarjeta: CGFloat = 16
    /// Pase y héroe.
    static let radioPase: CGFloat = 24
    /// Alto del botón primario y tonal.
    static let boton: CGFloat = 52
    /// Objetivo táctil mínimo de la app (Apple pide 44).
    static let toque: CGFloat = 48
}

/// Tipografía (OFL, google/fonts), con Dynamic Type por `relativeTo:`.
/// - Inter Tight 800: titulares.
/// - Inter 400/500/600: todo el texto.
/// Son instancias estáticas (no variables): el nombre PostScript elige el peso, sin depender de `.weight`.
enum Tipo {
    private static let titular = "InterTight-ExtraBold"
    private static let regular = "Inter-Regular"
    private static let medio = "Inter-Medium"
    private static let semi = "Inter-SemiBold"

    /// Título grande de pantalla (34).
    static func titulo() -> Font { .custom(titular, size: 34, relativeTo: .largeTitle) }
    /// Héroe del Inicio (40–44).
    static func heroe(_ tam: CGFloat) -> Font { .custom(titular, size: tam, relativeTo: .largeTitle) }
    /// Encabezado de sección y título de hoja (22).
    static func seccion() -> Font { .custom(titular, size: 22, relativeTo: .title2) }
    /// Título de fila y de tarjeta (17).
    static func renglon() -> Font { .custom(semi, size: 17, relativeTo: .headline) }
    /// Título de fila en lista agrupada (16).
    static func fila() -> Font { .custom(medio, size: 16, relativeTo: .body) }
    /// Cuerpo (16).
    static func cuerpo() -> Font { .custom(regular, size: 16, relativeTo: .body) }
    /// Secundario (14): subtítulos de fila y notas largas.
    static func secundario() -> Font { .custom(regular, size: 14, relativeTo: .subheadline) }
    /// Texto de botón (17).
    static func boton() -> Font { .custom(semi, size: 17, relativeTo: .body) }
    /// Nota corta (13), el mínimo de la app.
    static func nota() -> Font { .custom(medio, size: 13, relativeTo: .footnote) }
    /// Etiqueta de un dato o de un grupo (13).
    static func etiqueta() -> Font { .custom(semi, size: 13, relativeTo: .caption) }
    /// Dato (fecha, precio, cuenta): la letra de la app con cifras de ancho fijo.
    static func dato(_ tam: CGFloat = 15, relativeTo estilo: Font.TextStyle = .subheadline) -> Font {
        .custom(tam > 15 ? semi : medio, size: tam, relativeTo: estilo).monospacedDigit()
    }
    /// Barra de pestañas (no crece: igual que la del sistema).
    static func pestana(_ activa: Bool) -> Font { .custom(activa ? semi : medio, size: 13, relativeTo: .caption2) }

    /// Tracking de los titulares: −2 % del tamaño.
    static func apretado(_ tam: CGFloat) -> CGFloat { -0.02 * tam }
}

/// Animación corta del canon (≈200 ms); nula si el usuario pidió menos movimiento.
enum Movimiento {
    static func corto(_ quieto: Bool) -> Animation? { quieto ? nil : .snappy(duration: 0.2) }
}
