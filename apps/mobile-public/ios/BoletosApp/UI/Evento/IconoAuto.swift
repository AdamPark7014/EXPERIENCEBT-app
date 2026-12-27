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
        case "pin": "mappin.circle"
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

/// Imagen de un cliente: URL https (`Imagenes`), `asset:nombre` o un nombre del catálogo de la app.
/// Sin imagen o si falla la descarga: la inicial de `nombre` sobre el color de la marca o, sin nombre, su superficie
/// fuerte (`profundo`); nunca un hueco.
/// Respeta el encuadre que trae la URL (`EncuadreImagen`): una foto se recorta sin perder su foco y un cartel sale completo.
struct ImagenCliente: View {
    @Environment(\.paleta) private var p
    let ref: String?
    var alt: String?
    /// `.fill` (portadas, tarjetas) o `.fit` (visor de fotos).
    var ajuste: ContentMode = .fill
    /// Logo: mide lo que mide el dibujo, en oscuro lleva placa a su medida y mientras carga no pinta un bloque.
    var logo = false
    /// Lleva texto encima o va borrosa de fondo: un cartel aquí es solo ambiente (cubre todo y sin que se lean sus letras).
    var ambiente = false
    /// De quién es la foto (evento o cliente), para su inicial cuando no hay.
    var nombre: String?
    /// Marca de la inicial; sin ella, la de la paleta.
    var marca: ConfigCliente.Marca?
    /// La inicial va a la esquina porque lleva el nombre encima.
    var discreto = false

    private var encuadre: EncuadreImagen { EncuadreImagen.leer(ref ?? "") }

    var body: some View {
        Group {
            if let nombre = local {
                pintar(Image(nombre))
            } else if let url = remota {
                ImagenRemota(url: url, llenar: ajuste == .fill && !logo) { pintar($0) } vacio: { fallo in
                    if logo { Color.clear } else if fallo { respaldo } else { p.profundo }
                }
            } else {
                respaldo
            }
        }
        .accessibilityLabel(alt ?? "")
        .accessibilityHidden(alt?.isEmpty ?? true)
    }

    @ViewBuilder private var respaldo: some View {
        if let nombre { RespaldoEvento(nombre: nombre, marca: marca, discreto: discreto) } else { p.profundo }
    }

    @ViewBuilder private func pintar(_ imagen: Image) -> some View {
        let e = encuadre
        if e.conocido, ajuste == .fill, !logo {
            if e.tipo == .foto {
                CapaFoco(x: e.x, y: e.y) { imagen.resizable().aspectRatio(contentMode: .fill) }
            } else if ambiente {
                CapaFoco(x: e.x, y: e.y) { imagen.resizable().aspectRatio(contentMode: .fill) }.blur(radius: 24, opaque: true)
            } else {
                (e.color.map { Color(hexTexto: $0) } ?? p.profundo)
                    .overlay { imagen.resizable().aspectRatio(contentMode: .fit) }
            }
        } else {
            simple(imagen)
        }
    }

    @ViewBuilder private func simple(_ imagen: Image) -> some View {
        let base = imagen.resizable().aspectRatio(contentMode: ajuste)
        if logo, p.oscuro {
            base.padding(Medida.xs)
                .background { RoundedRectangle(cornerRadius: 8, style: .continuous).fill(p.superficie2) }
        } else {
            base
        }
    }

    private var local: String? {
        let ref = encuadre.src
        guard !ref.isEmpty else { return nil }
        if ref.hasPrefix("asset:") { return String(ref.dropFirst(6)) }
        return ref.contains("/") || ref.contains(":") ? nil : ref
    }

    private var remota: URL? {
        let ref = encuadre.src
        guard ref.hasPrefix("https://") else { return nil }
        return URL(string: ref)
    }
}

/// Imagen de la red ya reducida al tamaño en que se ve. Si está en memoria sale en el primer cuadro, sin parpadeo.
private struct ImagenRemota<Pintada: View, Vacio: View>: View {
    @Environment(\.displayScale) private var escala
    let url: URL
    let llenar: Bool
    @ViewBuilder let pintada: (Image) -> Pintada
    /// `true`: ya se intentó y no se pudo bajar.
    @ViewBuilder let vacio: (Bool) -> Vacio
    @State private var lista: (url: URL, imagen: UIImage)?
    @State private var fallida: URL?

    private struct Pedido: Equatable { let url: URL; let caja: CGSize }

    var body: some View {
        Group {
            if let imagen = (lista?.url == url ? lista?.imagen : nil) ?? Imagenes.enMemoria(url) {
                pintada(Image(uiImage: imagen))
            } else {
                vacio(fallida == url)
            }
        }
        .background {
            GeometryReader { g in
                Color.clear.task(id: Pedido(url: url, caja: g.size)) {
                    // Una medida de paso (vista a medio acomodar) no vale una descarga.
                    guard g.size.width > 1, g.size.height > 1 else { return }
                    let caja = CGSize(width: g.size.width * escala, height: g.size.height * escala)
                    let imagen = await Imagenes.cargar(url, caja: caja, llenar: llenar)
                    guard !Task.isCancelled else { return }
                    if let imagen {
                        if lista?.imagen !== imagen { lista = (url, imagen) }
                    } else {
                        fallida = url
                    }
                }
            }
            .accessibilityHidden(true)
        }
    }
}

/// Coloca una imagen que cubre la caja con su foco al centro de lo visible, sin salirse de sus orillas. No recorta: eso
/// lo hace quien la usa (`clipped`, `clipShape`), como con cualquier `.fill`.
private struct CapaFoco: Layout {
    let x: Double
    let y: Double

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        proposal.replacingUnspecifiedDimensions()
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let imagen = subviews.first else { return }
        let caja = ProposedViewSize(bounds.size)
        let t = imagen.sizeThatFits(caja)
        let dx = EncuadreImagen.desplazamiento(foco: x, imagen: Double(t.width), caja: Double(bounds.width))
        let dy = EncuadreImagen.desplazamiento(foco: y, imagen: Double(t.height), caja: Double(bounds.height))
        imagen.place(at: CGPoint(x: bounds.minX - CGFloat(dx), y: bounds.minY - CGFloat(dy)), anchor: .topLeading, proposal: caja)
    }
}

/// Foto (o superficie fuerte) a lo ancho con velo inferior para texto blanco encima.
struct PortadaCliente: View {
    let ref: String?
    var alto: CGFloat
    var velo = true

    var body: some View {
        Color.clear.frame(maxWidth: .infinity).frame(height: alto)
            .overlay { ImagenCliente(ref: ref, ambiente: velo) }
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
