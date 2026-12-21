import SwiftUI

/// Paso «Lugares»: la zona a pantalla completa con sus butacas. Se toca para elegir o soltar; si los lugares salen muy
/// juntos para el dedo, el primer toque acerca. Abajo: leyenda, «Así se ve desde…» (la escena 3D sentada en el último
/// lugar elegido), los lugares como fichas que se quitan con una X, y la barra con el subtotal y «Continuar», que lleva
/// directo a Pagar. Todo el espacio de abajo es fijo (elegir o quitar un lugar no mueve el plano).
struct ElegirLugares: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.dynamicTypeSize) private var letra
    let zona: ZonaVenta
    let maximo: Int
    /// La escena del recinto para «Así se ve desde…»; nil = sin esa tarjeta (el 3D no sirve en este equipo).
    let escena: ComprarEscena?
    let listo: ([Butaca]) -> Void
    @State private var butacas: [Butaca]?
    @State private var error: String?
    @State private var elegidas: [Butaca]
    @State private var tope = false
    @State private var intento = 0

    init(zona: ZonaVenta, maximo: Int, iniciales: [Butaca], escena: ComprarEscena? = nil, listo: @escaping ([Butaca]) -> Void) {
        self.zona = zona
        self.maximo = maximo
        self.escena = escena
        self.listo = listo
        _elegidas = State(initialValue: iniciales)
    }

    var body: some View {
        VStack(spacing: 0) {
            cabecera
            plano
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .overlay(alignment: .top) {
                    if tope {
                        Text("Puedes elegir hasta \(maximo) lugares por compra.")
                            .font(Tipo.nota()).foregroundStyle(p.texto)
                            .padding(.horizontal, Medida.l).padding(.vertical, Medida.s)
                            .background(Capsule().fill(p.superficie))
                            .overlay(Capsule().strokeBorder(p.aviso, lineWidth: 1.5))
                            .padding(.top, Medida.s)
                    }
                }
            pie
        }
        .background(p.fondo)
        .task(id: intento) { await cargar() }
        .sensoryFeedback(.selection, trigger: elegidas.count)
    }

    // MARK: Cabecera

    private var cabecera: some View {
        HStack(spacing: Medida.s) {
            Button { cerrar() } label: {
                Image(systemName: "chevron.left").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                    .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel("Volver a las zonas")
            VStack(alignment: .leading, spacing: 2) {
                Text("Elige tus lugares").font(Tipo.renglon()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
                HStack(spacing: Medida.s) {
                    Circle().fill(Color(hexTexto: zona.color)).frame(width: 10, height: 10).accessibilityHidden(true)
                    Text("\(zona.nombre) · \(Formato.pesos(zona.precio)) cada uno").font(Tipo.secundario()).foregroundStyle(p.apagado)
                        .lineLimit(2)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Medida.s).padding(.vertical, Medida.xs)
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

    // MARK: Pie

    private var pie: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            HStack(spacing: Medida.l) {
                muestra("Libre", Color(hexTexto: zona.color))
                muestra("Tuyo", p.texto)
                muestra("Ocupado", p.apagado.opacity(0.38))
            }
            .accessibilityHidden(true)
            if let escena, !letra.isAccessibilitySize {
                ComprarVistaDesde(escena: escena, zona: zona, asiento: elegidas.last, alto: altoVista)
            }
            fichas
            barra
        }
        .padding(.horizontal, Medida.margen).padding(.top, Medida.m).padding(.bottom, Medida.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(p.superficie.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
    }

    /// En teléfonos chicos la tarjeta de la vista es más baja para que el plano conserve su lugar.
    private var altoVista: CGFloat { UIScreen.main.bounds.height < 700 ? 96 : 132 }

    /// Los lugares elegidos como fichas con X; sin lugares, la instrucción. El renglón mide lo mismo en los dos casos.
    @ViewBuilder private var fichas: some View {
        if elegidas.isEmpty {
            Text("Toca los lugares que quieras. Arrastra para ver más.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Medida.s) {
                    ForEach(elegidas) { b in ficha(b) }
                }
            }
            .frame(minHeight: 44)
        }
    }

    private func ficha(_ b: Butaca) -> some View {
        Button {
            quitar(b)
        } label: {
            HStack(spacing: 6) {
                Text(b.nombre).font(Tipo.nota()).foregroundStyle(p.texto)
                Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(p.apagado)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, Medida.m).frame(minHeight: 36)
            .background(Capsule().fill(p.superficie2))
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .accessibilityLabel("Quitar \(b.nombre)")
    }

    private var barra: some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        let n = elegidas.count
        let titulo: String = n == 0 ? "Sin lugares" : n == 1 ? "1 lugar" : "\(n) lugares"
        let subtotal: String = Formato.pesos(zona.precio * Double(n))
        return pila {
            VStack(alignment: .leading, spacing: 0) {
                Text(n == 0 ? titulo : "Subtotal · \(titulo)").font(Tipo.nota()).foregroundStyle(p.apagado)
                Text(subtotal).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                    .contentTransition(.numericText()).lineLimit(1).minimumScaleFactor(0.7)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(n == 0 ? "Aún no eliges lugares" : "\(titulo), subtotal \(subtotal)")
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            BotonPrimario(texto: "Continuar", habilitado: n > 0, completo: letra.isAccessibilitySize) {
                listo(elegidas)
                cerrar()
            }
        }
    }

    private func muestra(_ texto: String, _ color: Color) -> some View {
        HStack(spacing: 6) {
            Circle().fill(color).frame(width: 14, height: 14)
            Text(texto).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(1).minimumScaleFactor(0.7)
        }
    }

    // MARK: Acciones

    private func tocar(_ b: Butaca) {
        if let i = elegidas.firstIndex(where: { $0.id == b.id }) {
            elegidas.remove(at: i)
            tope = false
        } else if elegidas.count >= maximo {
            tope = true
        } else {
            elegidas.append(b)
            tope = false
        }
    }

    private func quitar(_ b: Butaca) {
        elegidas.removeAll { $0.id == b.id }
        tope = false
    }

    private func cargar() async {
        error = nil
        do {
            let l = try await modelo.cargarButacas(zona.ofertaId)
            butacas = l
            // Un lugar que se vendió mientras tanto sale de la elección.
            elegidas = elegidas.filter { e in l.contains { $0.id == e.id && $0.libre } }
            #if DEBUG
            // Captura `comprar-lugares`: dos lugares juntos del centro, para que se vea la tarjeta «Así se ve desde…».
            if modelo.demoCliente, UserDefaults.standard.string(forKey: "pantalla") == "comprar-lugares", elegidas.isEmpty {
                let libres = l.filter(\.libre)
                elegidas = Array(libres.dropFirst(libres.count / 2).prefix(2))
            }
            #endif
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
            // El botón tiene su propio renglón: encima del plano tapaba butacas.
            let conBoton = Self.cerca(limites, paso, geo.size) > 1.15
            let tam = CGSize(width: geo.size.width, height: max(0, geo.size.height - (conBoton ? Medida.toque + Medida.s : 0)))
            let e = Encuadre(limites: limites, tamano: tam, zoom: zoom, desplazamiento: corrido)
            let cerca = Self.cerca(limites, paso, tam)
            VStack(spacing: Medida.s) {
            Canvas { ctx, lienzo in dibujar(&ctx, e, lienzo) }
                .frame(width: tam.width, height: tam.height)
                .clipped()
                .contentShape(Rectangle())
                .onTapGesture(coordinateSpace: .local) { punto in toque(punto, e, tam) }
                .gesture(MagnifyGesture()
                    .onChanged { v in zoom = min(8, max(1, zoomBase * v.magnification)) }
                    .onEnded { _ in
                        poner(zoom, corrido, tam)
                    })
                .simultaneousGesture(DragGesture(minimumDistance: 6)
                    .onChanged { v in
                        guard zoom > 1.01 else { return }
                        corrido = CGSize(width: corridoBase.width + v.translation.width, height: corridoBase.height + v.translation.height)
                    }
                    .onEnded { _ in withAnimation(Movimiento.corto(quieto)) { poner(zoom, corrido, tam) } })
                // Abre ya cerca: con toda la zona a la vista los lugares salían del tamaño de un punto.
                .task(id: tam) { poner(cerca, haciaFoco(cerca, tam), tam) }
            if conBoton {
                let lejos = zoom < cerca * 0.98
                Button {
                    withAnimation(Movimiento.corto(quieto)) { poner(lejos ? cerca : 1, lejos ? haciaFoco(cerca, tam) : .zero, tam) }
                } label: {
                    Text(lejos ? "Acercar" : "Ver toda la zona").font(Tipo.fila()).foregroundStyle(p.texto)
                        .padding(.horizontal, Medida.l).frame(minHeight: Medida.toque)
                        .background(p.superficie2, in: Capsule())
                }
                .buttonStyle(Presionable())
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
        return max(1, min(8, 30 / (paso * base)))
    }

    /// Desplazamiento que deja al centro lo que se puede comprar: lo ya elegido o, si no hay, donde están los libres.
    private func haciaFoco(_ z: CGFloat, _ tam: CGSize) -> CGSize {
        let mias = butacas.filter { elegidas.contains($0.id) }
        let libres = butacas.filter(\.libre)
        let a = !mias.isEmpty ? mias : (!libres.isEmpty ? libres : butacas)
        guard !a.isEmpty else { return .zero }
        let n = CGFloat(a.count)
        let foco = CGPoint(x: a.map(\.punto.x).reduce(0, +) / n, y: a.map(\.punto.y).reduce(0, +) / n)
        let v = Encuadre(limites: limites, tamano: tam, zoom: z, desplazamiento: .zero).aVista(foco)
        return CGSize(width: tam.width / 2 - v.x, height: tam.height / 2 - v.y)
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
        // El escenario como trapecio: más angosto hacia el fondo, ancho hacia la sala.
        let medio = ancho / 2
        var escenario = Path()
        escenario.move(to: CGPoint(x: arriba.x - medio * 0.82, y: arriba.y - 7))
        escenario.addLine(to: CGPoint(x: arriba.x + medio * 0.82, y: arriba.y - 7))
        escenario.addLine(to: CGPoint(x: arriba.x + medio, y: arriba.y + 7))
        escenario.addLine(to: CGPoint(x: arriba.x - medio, y: arriba.y + 7))
        escenario.closeSubpath()
        ctx.fill(escenario, with: .color(p.texto.opacity(0.85)))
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
