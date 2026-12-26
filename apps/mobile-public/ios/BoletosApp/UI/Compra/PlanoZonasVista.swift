import SwiftUI

/// Encuadre del mapa en la vista: ajusta los límites al tamaño, acerca alrededor del centro y desplaza.
struct Encuadre {
    let limites: CGRect
    let tamano: CGSize
    let zoom: CGFloat
    let desplazamiento: CGSize

    private var base: CGFloat {
        guard limites.width > 0, limites.height > 0 else { return 1 }
        return min(tamano.width / limites.width, tamano.height / limites.height)
    }
    var escala: CGFloat { base * zoom }
    private var origen: CGPoint {
        let x0: CGFloat = (tamano.width - limites.width * base) / 2
        let y0: CGFloat = (tamano.height - limites.height * base) / 2
        let cx: CGFloat = tamano.width / 2
        let cy: CGFloat = tamano.height / 2
        return CGPoint(x: cx + (x0 - cx) * zoom + desplazamiento.width, y: cy + (y0 - cy) * zoom + desplazamiento.height)
    }

    /// Arrastre corregido para que el plano no se pierda fuera de la vista: lleno si es más grande, centrado si cabe.
    var sujeto: CGSize {
        let o = origen
        func eje(_ ini: CGFloat, _ tam: CGFloat, _ vista: CGFloat) -> CGFloat {
            tam >= vista ? min(0, max(vista - tam, ini)) - ini : (vista - tam) / 2 - ini
        }
        return CGSize(width: desplazamiento.width + eje(o.x, limites.width * escala, tamano.width),
                      height: desplazamiento.height + eje(o.y, limites.height * escala, tamano.height))
    }

    func aVista(_ p: CGPoint) -> CGPoint {
        let o = origen
        return CGPoint(x: o.x + (p.x - limites.minX) * escala, y: o.y + (p.y - limites.minY) * escala)
    }

    func aMapa(_ v: CGPoint) -> CGPoint {
        let o = origen
        let e = max(escala, 0.0001)
        return CGPoint(x: (v.x - o.x) / e + limites.minX, y: (v.y - o.y) / e + limites.minY)
    }

    func camino(_ puntos: [CGPoint]) -> Path {
        var c = Path()
        guard let primero = puntos.first else { return c }
        c.move(to: aVista(primero))
        for p in puntos.dropFirst() { c.addLine(to: aVista(p)) }
        c.closeSubpath()
        return c
    }
}

/// El plano en `Canvas`: escenario, zonas y sus nombres. Decorativo para el lector de pantalla (lleva un resumen).
struct LienzoZonas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let plano: PlanoZonas
    let zonas: [ZonaVenta]
    let resaltada: String?
    let tocar: (ZonaVenta) -> Void
    @State private var zoom: CGFloat = 1
    @State private var zoomBase: CGFloat = 1
    @State private var desplazamiento: CGSize = .zero
    @State private var desplazamientoBase: CGSize = .zero

    var body: some View {
        GeometryReader { geo in
            let encuadre = Encuadre(limites: plano.limites, tamano: geo.size, zoom: zoom, desplazamiento: desplazamiento)
            Canvas { contexto, _ in
                dibujar(&contexto, encuadre)
            }
            .contentShape(Rectangle())
            .onTapGesture(coordinateSpace: .local) { punto in
                let m = encuadre.aMapa(punto)
                let tocada = zonas.first { z in !z.agotada && z.contornos.contains { PlanoZonas.dentro(m, $0) } }
                if let tocada { tocar(tocada) }
            }
            .gesture(pellizco)
            .simultaneousGesture(arrastre, including: zoom > 1.01 ? .all : .subviews)
            .overlay(alignment: .topTrailing) {
                if zoom > 1.01 {
                    Button {
                        withAnimation(Movimiento.corto(quieto)) { reiniciar() }
                    } label: {
                        Image(systemName: "arrow.down.right.and.arrow.up.left")
                            .font(.system(size: 15, weight: .semibold)).foregroundStyle(p.texto)
                            .frame(width: 36, height: 36)
                            .background(Circle().fill(p.superficie2))
                            .frame(width: Medida.toque, height: Medida.toque)
                            .contentShape(Circle())
                    }
                    .buttonStyle(Presionable())
                    .accessibilityLabel("Ver el plano completo")
                    .padding(Medida.xs)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(resumen)
        .accessibilityHint("Elige tu zona en la lista de abajo")
    }

    private var resumen: String {
        let libres = zonas.filter { !$0.agotada }.count
        let escenario = plano.escenario == nil ? "" : (plano.escenario?.cancha == true ? ", con la cancha arriba" : ", con el escenario arriba")
        return "Plano del lugar\(escenario): \(zonas.count) zonas, \(libres) con boletos"
    }

    private var pellizco: some Gesture {
        MagnifyGesture()
            .onChanged { v in zoom = min(4, max(1, zoomBase * v.magnification)) }
            .onEnded { _ in
                zoomBase = zoom
                if zoom <= 1.01 { reiniciar() }
            }
    }

    private var arrastre: some Gesture {
        DragGesture(minimumDistance: 4)
            .onChanged { v in
                desplazamiento = CGSize(width: desplazamientoBase.width + v.translation.width,
                                        height: desplazamientoBase.height + v.translation.height)
            }
            .onEnded { _ in desplazamientoBase = desplazamiento }
    }

    private func reiniciar() {
        zoom = 1
        zoomBase = 1
        desplazamiento = .zero
        desplazamientoBase = .zero
    }

    private func dibujar(_ ctx: inout GraphicsContext, _ e: Encuadre) {
        if let esc = plano.escenario {
            let r = CGRect(origin: e.aVista(esc.rect.origin),
                           size: CGSize(width: esc.rect.width * e.escala, height: esc.rect.height * e.escala))
            let forma = Path(roundedRect: r, cornerRadius: min(8, r.height / 3), style: .continuous)
            ctx.fill(forma, with: .color(p.texto.opacity(esc.cancha ? 0.18 : 0.85)))
            let texto = ctx.resolve(Text(esc.cancha ? "CANCHA" : "ESCENARIO").font(Tipo.etiqueta())
                .foregroundStyle(esc.cancha ? p.texto : p.superficie))
            let medida = texto.measure(in: r.size)
            if medida.width < r.width && medida.height < r.height {
                ctx.draw(texto, at: CGPoint(x: r.midX, y: r.midY))
            }
        }
        for z in zonas {
            let elegida = z.ofertaId == resaltada
            for contorno in z.contornos {
                let camino = e.camino(contorno)
                if z.agotada {
                    ctx.fill(camino, with: .color(p.superficie2))
                    var capa = ctx
                    capa.clip(to: camino)
                    capa.stroke(rayas(camino.boundingRect), with: .color(p.apagado.opacity(0.35)), lineWidth: 1.5)
                } else {
                    ctx.fill(camino, with: .color(Color(hexTexto: z.color).opacity(0.85)))
                }
                ctx.stroke(camino, with: .color(elegida ? p.texto : p.superficie), lineWidth: elegida ? 3 : 1)
            }
        }
        // Nombres encima de todo, sobre una pastilla para que se lean sobre cualquier color.
        for z in zonas {
            let texto = ctx.resolve(Text(z.nombre).font(Tipo.nota()).foregroundStyle(z.agotada ? p.apagado : p.texto))
            let medida = texto.measure(in: CGSize(width: 160, height: 40))
            let centro = e.aVista(z.centro)
            let caja = CGRect(x: centro.x - medida.width / 2 - 6, y: centro.y - medida.height / 2 - 2,
                              width: medida.width + 12, height: medida.height + 4)
            ctx.fill(Path(roundedRect: caja, cornerRadius: caja.height / 2, style: .continuous),
                     with: .color(p.superficie.opacity(0.9)))
            ctx.draw(texto, at: centro)
        }
    }

    private func rayas(_ r: CGRect) -> Path {
        var c = Path()
        var x: CGFloat = r.minX - r.height
        while x < r.maxX {
            c.move(to: CGPoint(x: x, y: r.maxY))
            c.addLine(to: CGPoint(x: x + r.height, y: r.minY))
            x += 8
        }
        return c
    }
}
