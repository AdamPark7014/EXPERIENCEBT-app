import SwiftUI
import UIKit

/// Cuánto espacio hay. Los mismos cortes que en Android (`Ancho.kt`) y que en
/// la app del público: 600 y 960 puntos.
///
/// `tableta` (iPad vertical): menú lateral de íconos. `escritorio` (iPad
/// horizontal): menú con nombres y tableros a dos columnas, como el panel web.
/// El iPhone siempre es teléfono.
enum Ancho {
    case telefono, tableta, escritorio

    var grande: Bool { self != .telefono }
    var doble: Bool { self == .escritorio }

    @MainActor static func de(_ ancho: CGFloat) -> Ancho {
        guard UIDevice.current.userInterfaceIdiom == .pad, ancho >= 600 else { return .telefono }
        return ancho < 960 ? .tableta : .escritorio
    }
}

private struct LlaveAncho: EnvironmentKey { static let defaultValue = Ancho.telefono }
private struct LlaveEnMenu: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var ancho: Ancho {
        get { self[LlaveAncho.self] }
        set { self[LlaveAncho.self] = newValue }
    }

    /// La pantalla es un destino del menú lateral: sobra la flecha de volver.
    /// Se pone en la raíz de la pila, no encima de ella, para que los detalles
    /// sí la conserven.
    var enMenu: Bool {
        get { self[LlaveEnMenu.self] }
        set { self[LlaveEnMenu.self] = newValue }
    }
}

extension View {
    /// Centra y limita: un formulario de orilla a orilla en iPad no se puede leer.
    func columna(_ maximo: CGFloat = 720) -> some View {
        frame(maxWidth: maximo).frame(maxWidth: .infinity)
    }
}
