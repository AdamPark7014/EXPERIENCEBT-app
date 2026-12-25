import SwiftUI
import UIKit

/// Cuánto espacio hay. Los mismos cortes que en Android (`Ancho.kt`): 600 y 960 puntos de ancho.
/// Tableta: menú lateral de íconos y cuadrícula de dos. Escritorio (iPad en horizontal): menú con nombres, cuadrícula
/// de tres y dos columnas, como el panel en la computadora. El iPhone siempre es teléfono: la app va en vertical.
enum Ancho {
    case telefono, tableta, escritorio

    var grande: Bool { self != .telefono }
    var doble: Bool { self == .escritorio }
    var riel: CGFloat { self == .escritorio ? 240 : 96 }

    @MainActor static func de(_ ancho: CGFloat) -> Ancho {
        guard UIDevice.current.userInterfaceIdiom == .pad, ancho >= 600 else { return .telefono }
        return ancho < 960 ? .tableta : .escritorio
    }
}

private struct LlaveAncho: EnvironmentKey { static let defaultValue = Ancho.telefono }

extension EnvironmentValues {
    var ancho: Ancho {
        get { self[LlaveAncho.self] }
        set { self[LlaveAncho.self] = newValue }
    }
}

extension View {
    /// Ancho de lectura: en iPad el contenido no se estira de orilla a orilla.
    func columna(_ maximo: CGFloat) -> some View {
        frame(maxWidth: maximo).frame(maxWidth: .infinity)
    }
}

/// Dos columnas en iPad horizontal; una debajo de la otra en lo demás.
struct EnColumnas<Principal: View, Lateral: View>: View {
    @Environment(\.ancho) private var ancho
    var lado: CGFloat?
    @ViewBuilder let principal: Principal
    @ViewBuilder let lateral: Lateral

    var body: some View {
        if ancho.doble {
            HStack(alignment: .top, spacing: Medida.xl) {
                VStack(alignment: .leading, spacing: 0) { principal }.frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .leading, spacing: 0) { lateral }
                    .frame(width: lado)
                    .frame(maxWidth: lado == nil ? .infinity : nil, alignment: .leading)
            }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                principal
                lateral
            }
        }
    }
}
