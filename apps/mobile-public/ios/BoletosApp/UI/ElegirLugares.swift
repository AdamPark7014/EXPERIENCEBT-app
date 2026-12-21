import SwiftUI

/// «Elige tus lugares»: la zona a pantalla completa con sus butacas. Se toca para elegir o soltar; si los lugares salen
/// muy juntos para el dedo, el primer toque acerca.
struct ElegirLugares: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    let zona: ZonaVenta
    let maximo: Int
    let listo: ([Butaca]) -> Void
    @State private var butacas: [Butaca]?
    @State private var error: String?
    @State private var elegidas: [Butaca]
    @State private var tope = false
    @State private var intento = 0

    init(zona: ZonaVenta, maximo: Int, iniciales: [Butaca], listo: @escaping ([Butaca]) -> Void) {
        self.zona = zona
        self.maximo = maximo
        self.listo = listo
        _elegidas = State(initialValue: iniciales)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: Medida.s) {
                Button { cerrar() } label: {
                    Image(systemName: "xmark").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                        .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
                }
                .buttonStyle(Presionable())
                .accessibilityLabel("Cerrar")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Elige tus lugares").font(Tipo.renglon()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
                    Text("\(zona.nombre) · \(Formato.pesos(zona.precio)) cada uno").font(Tipo.secundario()).foregroundStyle(p.apagado)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Medida.s).padding(.vertical, Medida.s)
            plano.frame(maxWidth: .infinity, maxHeight: .infinity)
            pie
        }
        .background(p.fondo)
        .task(id: intento) { await cargar() }
        .sensoryFeedback(.selection, trigger: elegidas.count)
    }

    @ViewBuilder private var plano: some View {
        if let error {
            VStack(spacing: Medida.l) {
                Text(error).font(Tipo.cuerpo()).foregroundStyle(p.texto).multilineTextAlignment(.center)
                BotonTonal(texto: "Reintentar", completo: false) { intento += 1 }
            }
            .padding(Medida.xl)
        } else if let butacas, butacas.isEmpty {
            Text("En esta zona los lugares se asignan al comprar.").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(Medida.xl)
        } else if let butacas {
            LienzoButacas(butacas: butacas, elegidas: Set(elegidas.map(\.id)), color: Color(hexTexto: zona.color)) { tocar($0) }
        } else {
            ProgressView().controlSize(.large)
        }
    }

    private var pie: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            HStack(spacing: Medida.l) {
                muestra("Libre", Color(hexTexto: zona.color))
                muestra("Tuyo", p.texto)
                muestra("Ocupado", p.apagado.opacity(0.38))
            }
            .accessibilityHidden(true)
            Text(resumen).font(Tipo.cuerpo()).foregroundStyle(tope ? p.aviso : p.texto)
                .fixedSize(horizontal: false, vertical: true)
            BotonPrimario(texto: elegidas.isEmpty ? "Elige un lugar" : elegidas.count == 1 ? "Usar este lugar" : "Usar estos \(elegidas.count) lugares",
                          habilitado: !elegidas.isEmpty) {
                listo(elegidas)
                cerrar()
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(p.superficie.ignoresSafeArea(edges: .bottom))
    }

    private var resumen: String {
        if tope { return "Puedes elegir hasta \(maximo) lugares por compra." }
        if elegidas.isEmpty { return "Toca los lugares que quieras. Arrastra para ver más." }
        return elegidas.map(\.nombre).joined(separator: "   ")
    }

    private func muestra(_ texto: String, _ color: Color) -> some View {
        HStack(spacing: 6) {
            Circle().fill(color).frame(width: 14, height: 14)
            Text(texto).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(1).minimumScaleFactor(0.7)
        }
    }

    private func tocar(_ b: Butaca) {
        if let i = elegidas.firstIndex(where: { $0.id == b.id }) {
            elegidas.remove(at: i)
            tope = false
        } else if elegidas.count >= maximo {
            tope = true
        } else {
            elegidas.append(b)
        }
    }

    private func cargar() async {
        error = nil
        do {
            let l = try await modelo.cargarButacas(zona.ofertaId)
            butacas = l
            // Un lugar que se vendió mientras tanto sale de la elección.
            elegidas = elegidas.filter { e in l.contains { $0.id == e.id && $0.libre } }
        } catch is CancellationError {
        } catch {
            self.error = (error as? ApiError)?.mensaje ?? "No pudimos cargar los lugares."
        }
    }
}

private struct LienzoButacas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let butacas: [Butaca]
    let elegidas: Set<String>
    let color: Color
    let tocar: (Butaca) -> Void
    private let paso: CGFloat
    private let limites: CGRect
    @State private var zoom: CGFloat = 1
    @State private var zoomBase: CGFloat = 1
    @State private var corrido: CGSize = .zero
    @State private var corridoBase: CGSize = .zero

    init(butacas: [Butaca], elegidas: Set<String>, color: Color, tocar: @escaping (Butaca) -> Void) {
        self.butacas = butacas
        self.elegidas = elegidas
        self.color = color
        self.tocar = tocar
        let paso = LectorButacas.separacion(butacas)
        let xs = butacas.map(\.punto.x)
        let ys = butacas.map(\.punto.y)
        let x0 = xs.min() ?? 0
        let y0 = ys.min() ?? 0
        self.paso = paso
        // Arriba va la línea del escenario.
        limites = CGRect(x: x0 - paso, y: y0 - paso * 2.4, width: (xs.max() ?? 0) - x0 + paso * 2, height: (ys.max() ?? 0) - y0 + paso * 3.4)
    }

    var body: some View {
        GeometryReader { geo in
            let e = Encuadre(limites: limites, tamano: geo.size, zoom: zoom, desplazamiento: corrido)
            let cerca = Self.cerca(limites, paso, geo.size)
            Canvas { ctx, tam in dibujar(&ctx, e, tam) }
                .contentShape(Rectangle())
                .onTapGesture(coordinateSpace: .local) { punto in toque(punto, e, geo.size) }
                .gesture(MagnifyGesture()
                    .onChanged { v in zoom = min(8, max(1, zoomBase * v.magnification)) }
                    .onEnded { _ in
                        poner(zoom, corrido, geo.size)
                    })
                .simultaneousGesture(DragGesture(minimumDistance: 6)
                    .onChanged { v in
                        guard zoom > 1.01 else { return }
                        corrido = CGSize(width: corridoBase.width + v.translation.width, height: corridoBase.height + v.translation.height)
                    }
                    .onEnded { _ in withAnimation(Movimiento.corto(quieto)) { poner(zoom, corrido, geo.size) } })
                // Abre ya cerca: con toda la zona a la vista los lugares salían del tamaño de un punto.
                .task(id: geo.size) { poner(cerca, .zero, geo.size) }
                .overlay(alignment: .bottom) {
                    if cerca > 1.15 {
                        let lejos = zoom < cerca * 0.98
                        Button {
                            withAnimation(Movimiento.corto(quieto)) { poner(lejos ? cerca : 1, .zero, geo.size) }
                        } label: {
                            Text(lejos ? "Acercar" : "Ver toda la zona").font(Tipo.fila()).foregroundStyle(p.texto)
                                .padding(.horizontal, Medida.l).frame(minHeight: Medida.toque)
                                .background(p.superficie2, in: Capsule())
                        }
                        .buttonStyle(Presionable())
                        .padding(.bottom, Medida.m)
                    }
                }
        }
        .clipped()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Plano de lugares: \(butacas.filter(\.libre).count) libres de \(butacas.count). Con VoiceOver puedes cerrar y comprar por cantidad: te damos los mejores lugares juntos.")
    }

    private static func cerca(_ l: CGRect, _ paso: CGFloat, _ t: CGSize) -> CGFloat {
        guard t.width > 0, t.height > 0, l.width > 0, l.height > 0, paso > 0 else { return 1 }
        let base = min(t.width / l.width, t.height / l.height)
        return max(1, min(8, 30 / (paso * base), t.height / (l.height * base)))
    }

    private func poner(_ z: CGFloat, _ d: CGSize, _ tam: CGSize) {
        zoom = z
        zoomBase = z
        corrido = Encuadre(limites: limites, tamano: tam, zoom: z, desplazamiento: d).sujeto
        corridoBase = corrido
    }

    private func toque(_ v: CGPoint, _ e: Encuadre, _ tam: CGSize) {
        let lado = paso * e.escala
        if lado < 22, zoom < 7.9 {
            // Muy juntos para el dedo: el toque acerca ahí mismo y el siguiente elige.
            let z = min(8, zoom * 36 / lado)
            let r = z / zoom
            let d = CGSize(width: -(v.x - tam.width / 2 - corrido.width) * r, height: -(v.y - tam.height / 2 - corrido.height) * r)
            withAnimation(Movimiento.corto(quieto)) { poner(z, d, tam) }
            return
        }
        if let b = LectorButacas.cercana(butacas, a: e.aMapa(v), radio: 24 / e.escala), b.libre || elegidas.contains(b.id) { tocar(b) }
    }

    private func dibujar(_ ctx: inout GraphicsContext, _ e: Encuadre, _ tam: CGSize) {
        let r = min(20, max(2, paso * e.escala * 0.42))
        let arriba = e.aVista(CGPoint(x: limites.midX, y: limites.minY + paso * 0.7))
        let ancho = limites.width * e.escala * 0.5
        ctx.fill(Path(roundedRect: CGRect(x: arriba.x - ancho / 2, y: arriba.y - 3, width: ancho, height: 6), cornerRadius: 3),
                 with: .color(p.texto.opacity(0.85)))
        // El rótulo se queda a la vista aunque el escenario sea más ancho que la pantalla.
        ctx.draw(Text("Escenario").font(Tipo.nota()).foregroundStyle(p.texto),
                 at: CGPoint(x: min(max(arriba.x, 48), tam.width - 48), y: arriba.y - 18))
        for b in butacas {
            let c = e.aVista(b.punto)
            guard c.x > -r, c.y > -r, c.x < tam.width + r, c.y < tam.height + r else { continue }
            let suya = elegidas.contains(b.id)
            ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)),
                     with: .color(suya ? p.texto : b.libre ? color : p.apagado.opacity(0.38)))
            if suya {
                let q = r * 0.4
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - q, y: c.y - q, width: q * 2, height: q * 2)), with: .color(color))
            }
        }
    }
}
