import SwiftUI

/// Íconos que la IA del panel puede elegir (`AUTO_ICONS` de `packages/shared`) → SF Symbols. Desconocido → `star`.
enum IconoAuto {
    static func sistema(_ nombre: String?) -> String {
        switch nombre ?? "" {
        case "mic": "music.mic"
        case "music": "music.note"
        case "ticket": "ticket"
        case "seat": "chair"
        case "qr": "qrcode"
        case "clock": "clock"
        case "calendar": "calendar"
        case "pin": "mappin.and.ellipse"
        case "bus": "bus"
        case "car": "car"
        case "parking": "parkingsign"
        case "shield": "checkmark.shield"
        case "star": "star"
        case "food": "fork.knife"
        case "drink": "wineglass"
        case "family": "figure.2.and.child.holdinghands"
        case "kids": "figure.and.child.holdinghands"
        case "ferris": "ferriswheel"
        case "flame": "flame"
        case "camera": "camera"
        case "gift": "gift"
        case "heart": "heart"
        case "sparkle": "sparkles"
        case "trophy": "trophy"
        case "mask": "theatermasks"
        case "accessible": "figure.roll"
        case "info": "info.circle"
        case "pet": "pawprint"
        case "leaf": "leaf"
        case "store": "storefront"
        default: "star"
        }
    }
}

/// Imagen de un cliente: URL https (con caché del sistema), `asset:nombre` o un nombre del catálogo de la app.
/// Sin imagen o si falla la descarga: la superficie fuerte del cliente (`profundo`), nunca un hueco.
struct ImagenCliente: View {
    @Environment(\.paleta) private var p
    let ref: String?
    var alt: String?
    /// `.fill` (portadas, tarjetas) o `.fit` (visor de fotos).
    var ajuste: ContentMode = .fill
    /// Logo: mide lo que mide el dibujo, en oscuro lleva placa a su medida y mientras carga no pinta un bloque.
    var logo = false

    var body: some View {
        Group {
            if let nombre = local {
                pintar(Image(nombre))
            } else if let url = remota {
                AsyncImage(url: url, transaction: Transaction(animation: nil)) { fase in
                    switch fase {
                    case let .success(imagen): pintar(imagen)
                    default: if logo { Color.clear } else { p.profundo }
                    }
                }
            } else {
                p.profundo
            }
        }
        .accessibilityLabel(alt ?? "")
        .accessibilityHidden(alt?.isEmpty ?? true)
    }

    @ViewBuilder private func pintar(_ imagen: Image) -> some View {
        let base = imagen.resizable().aspectRatio(contentMode: ajuste)
        if logo, p.oscuro {
            base.padding(Medida.xs)
                .background { RoundedRectangle(cornerRadius: 8, style: .continuous).fill(p.superficie2) }
        } else {
            base
        }
    }

    private var local: String? {
        guard let ref, !ref.isEmpty else { return nil }
        if ref.hasPrefix("asset:") { return String(ref.dropFirst(6)) }
        return ref.contains("/") || ref.contains(":") ? nil : ref
    }

    private var remota: URL? {
        guard let ref, ref.hasPrefix("https://") else { return nil }
        return URL(string: ref)
    }
}

/// Foto (o superficie fuerte) a lo ancho con velo inferior para texto blanco encima.
struct PortadaCliente: View {
    let ref: String?
    var alto: CGFloat
    var velo = true

    var body: some View {
        Color.clear.frame(maxWidth: .infinity).frame(height: alto)
            .overlay { ImagenCliente(ref: ref) }
            .clipped()
            .overlay {
                if velo {
                    LinearGradient(stops: [
                        .init(color: .black.opacity(0.05), location: 0),
                        .init(color: .black.opacity(0.25), location: 0.4),
                        .init(color: .black.opacity(0.85), location: 1),
                    ], startPoint: .top, endPoint: .bottom)
                }
            }
            .accessibilityHidden(true)
    }
}
