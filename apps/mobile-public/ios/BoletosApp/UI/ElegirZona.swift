import SwiftUI

/// «Elige tu zona» para eventos con `saleMode = map`: el recinto en 3D (el mismo de la tienda) o en plano, y debajo la
/// lista, que es la vía principal de VoiceOver. Tocar una zona sienta la cámara ahí y abre su cantidad en el mismo
/// renglón: sin hojas encima. Se paga con el botón fijo de abajo.
struct ElegirZona: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let plano: PlanoZonas
    let zonas: [ZonaVenta]
    let crudo: Data?
    let ofertas: [Oferta]
    let nombre: String?
    /// Arte del evento para la pantalla del escenario.
    var cartel: String?
    /// Tope de boletos por compra del evento.
    let maximo: Int
    @Binding var seleccion: Seleccion
    @State private var recinto = ControlRecinto()
    @State private var verPlano = false
    /// Desde dónde está sentada la cámara (oferta); nil = la sala completa.
    @State private var desde: String?
    @State private var eligiendo: ZonaVenta?
    @State private var arte: String?

    private var elegida: String? { seleccion.first(where: { $0.value > 0 })?.key }
    private var sin3d: Bool { crudo == nil || recinto.estado == .falla }
    private var enPlano: Bool { verPlano || sin3d }
    /// Las butacas elegidas de la zona, si cubren la cantidad.
    private var butacas: [Butaca] { elegida.flatMap { modelo.butacasDe(seleccion)[$0] } ?? [] }
    private var ordenadas: [ZonaVenta] {
        zonas.sorted { a, b in a.agotada != b.agotada ? !a.agotada : a.precio > b.precio }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            ViewThatFits(in: .horizontal) {
                HStack {
                    titulo.fixedSize()
                    Spacer(minLength: Medida.m)
                    selector
                }
                VStack(alignment: .leading, spacing: Medida.s) {
                    titulo
                    selector
                }
            }
            escena
            controles
            Grupo(pie: "Precio por boleto. El total con cargos lo ves antes de pagar.") {
                ForEach(Array(ordenadas.enumerated()), id: \.element.id) { i, z in
                    if i > 0 { DivisorFila(sangria: Medida.l + 16 + Medida.m) }
                    FilaZona(zona: z, elegida: z.ofertaId == elegida) { elegir(z) }
                    if z.ofertaId == elegida, !z.agotada {
                        DetalleZona(zona: z, cantidad: seleccion[z.ofertaId] ?? 0, tope: tope(z), butacas: butacas,
                                    cambiar: { cambiar(z, $0) }, elegirLugares: z.sentada ? { eligiendo = z } : nil)
                    }
                }
            }
        }
        .task(id: cartel) { arte = await ArteRecinto.datos(cartel) }
        .sensoryFeedback(.selection, trigger: elegida)
        .sensoryFeedback(.selection, trigger: seleccion.values.reduce(0, +))
        .onChange(of: recinto.estado) { _, _ in mirar() }
        .onChange(of: desde) { _, _ in mirar() }
        .onChange(of: butacas) { _, _ in mirar() }
        .fullScreenCover(item: $eligiendo) { z in
            ElegirLugares(zona: z, maximo: tope(z), iniciales: butacas) { l in
                seleccion = [z.ofertaId: l.count]
                modelo.butacas = [z.ofertaId: l]
                desde = z.ofertaId
            }
            .environment(\.paleta, p)
        }
        #if DEBUG
        .onAppear {
            let pantalla = UserDefaults.standard.string(forKey: "pantalla")
            guard modelo.demoCliente, pantalla == "comprar-zona" || pantalla == "comprar-lugares", let z = zonas.first else { return }
            seleccion = [z.ofertaId: 2]
            desde = z.ofertaId
            if pantalla == "comprar-lugares" { eligiendo = z }
        }
        #endif
    }

    private var titulo: some View {
        Text("Elige tu zona").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .accessibilityAddTraits(.isHeader)
    }

    @ViewBuilder private var selector: some View {
        if !sin3d {
            Picker("Cómo ver el recinto", selection: $verPlano) {
                Text("3D").tag(false)
                Text("Plano").tag(true)
            }
            .pickerStyle(.segmented)
            .frame(width: 150)
        }
    }

    /// En teléfonos chicos la escena se queda en 40 % del alto: abajo deben verse las zonas y su precio sin deslizar.
    private var altoEscena: CGFloat {
        let t = UIScreen.main.bounds.size
        return min(t.width / 1.05, t.height * 0.40)
    }

    @ViewBuilder private var escena: some View {
        if enPlano {
            LienzoZonas(plano: plano, zonas: zonas, resaltada: elegida) { elegir($0) }
                .frame(height: altoEscena)
                .tarjeta()
        } else if let crudo {
            Recinto3D(mapa: crudo, ofertas: ofertas, acento: p.marca?.acento ?? "#E6007E", nombre: nombre, cartel: arte, control: recinto) { id in
                if let z = zonas.first(where: { $0.ofertaId == id && !$0.agotada }) { elegir(z) }
            }
            .frame(height: altoEscena)
            .background(Color(hex: 0x0B0B0C))
            .overlay {
                if recinto.estado == .cargando {
                    VStack(spacing: Medida.m) {
                        ProgressView().tint(.white)
                        Text("Preparando el recinto").font(Tipo.secundario()).foregroundStyle(.white)
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
            .accessibilityHidden(true)
        }
    }

    /// Van debajo de la escena, nunca encima.
    private var controles: some View {
        HStack(spacing: 0) {
            Text(pista).font(Tipo.secundario()).foregroundStyle(p.apagado)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: Medida.s)
            if !enPlano, desde != nil {
                BotonTexto(texto: "Ver todo", icono: "arrow.up.left.and.arrow.down.right") { desde = nil }
            } else if !enPlano {
                mando("arrow.counterclockwise", "Girar a la izquierda") { recinto.girar(-1) }
                mando("arrow.clockwise", "Girar a la derecha") { recinto.girar(1) }
                mando("plus", "Acercar") { recinto.acercar(0.75) }
                mando("minus", "Alejar") { recinto.acercar(1.35) }
            }
        }
        .frame(minHeight: Medida.toque)
    }

    private var pista: String {
        if enPlano { return "Pellizca para acercar" }
        guard let desde else { return "Toca una zona para ver desde ahí" }
        if desde == elegida, !butacas.isEmpty { return "Así se ve desde tu lugar" }
        return "Así se ve desde \(zonas.first { $0.ofertaId == desde }?.nombre ?? "tu zona")"
    }

    private func mando(_ sistema: String, _ etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                .frame(width: Medida.toque - 2, height: Medida.toque).contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .accessibilityLabel(etiqueta)
    }

    private func mirar() {
        guard recinto.estado == .listo else { return }
        recinto.ver(desde, asiento: desde == elegida ? butacas.first?.mapaId : nil)
    }

    private func tope(_ z: ZonaVenta) -> Int { max(1, min(maximo, z.maximo, z.quedan ?? Int.max)) }

    private func elegir(_ z: ZonaVenta) {
        desde = z.ofertaId
        if z.ofertaId != elegida { cambiar(z, 1) }
    }

    private func cambiar(_ z: ZonaVenta, _ n: Int) {
        withAnimation(Movimiento.corto(quieto)) { seleccion = n > 0 ? [z.ofertaId: n] : [:] }
        modelo.butacas = [:]
    }
}

/// Fila de la lista: color, nombre, cupo si quedan pocos y precio. Agotada: gris y sin acción.
private struct FilaZona: View {
    @Environment(\.paleta) private var p
    let zona: ZonaVenta
    let elegida: Bool
    let tocar: () -> Void

    private var quedanPocos: Int? { zona.quedan.flatMap { !zona.agotada && $0 <= 50 ? $0 : nil } }

    var body: some View {
        Button(action: tocar) {
            HStack(spacing: Medida.m) {
                Circle().fill(zona.agotada ? p.superficie2 : Color(hexTexto: zona.color)).frame(width: 16, height: 16)
                VStack(alignment: .leading, spacing: 2) {
                    Text(zona.nombre).font(Tipo.renglon()).foregroundStyle(zona.agotada ? p.apagado : p.texto)
                        .multilineTextAlignment(.leading)
                    if zona.agotada {
                        Text("Agotado").font(Tipo.secundario()).foregroundStyle(p.apagado)
                    } else if let q = quedanPocos {
                        Text(q == 1 ? "Queda 1" : "Quedan \(q)").font(Tipo.secundario()).foregroundStyle(p.aviso)
                    }
                }
                Spacer(minLength: Medida.s)
                Text(Formato.pesos(zona.precio)).font(Tipo.renglon()).foregroundStyle(zona.agotada ? p.apagado : p.texto)
                if elegida { Image(systemName: "checkmark").font(.footnote.weight(.bold)).foregroundStyle(p.texto) }
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 64, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(PresionFila())
        .disabled(zona.agotada)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lectura)
        .accessibilityAddTraits(elegida ? [.isButton, .isSelected] : .isButton)
    }

    private var lectura: String {
        var t = "\(zona.nombre), \(Formato.pesos(zona.precio))"
        if zona.agotada { t += ", agotado" } else if let q = quedanPocos { t += ", quedan \(q)" }
        return t
    }
}

/// Cantidad y lugares de la zona elegida, dentro de su renglón.
private struct DetalleZona: View {
    @Environment(\.paleta) private var p
    let zona: ZonaVenta
    let cantidad: Int
    let tope: Int
    let butacas: [Butaca]
    let cambiar: (Int) -> Void
    let elegirLugares: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            HStack(spacing: 0) {
                Text("Boletos").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                paso("minus", "Quitar un boleto de \(zona.nombre)", cantidad > 0) { cambiar(cantidad - 1) }
                Text("\(cantidad)").font(Tipo.seccion()).foregroundStyle(p.texto).frame(minWidth: 44)
                    .contentTransition(.numericText())
                    .accessibilityLabel(cantidad == 1 ? "1 boleto" : "\(cantidad) boletos")
                paso("plus", "Agregar un boleto de \(zona.nombre)", cantidad < tope) { cambiar(cantidad + 1) }
            }
            if let elegirLugares {
                Text(butacas.isEmpty ? "Te damos los mejores lugares juntos." : butacas.map(\.nombre).joined(separator: "   "))
                    .font(Tipo.secundario()).foregroundStyle(butacas.isEmpty ? p.apagado : p.texto)
                    .fixedSize(horizontal: false, vertical: true)
                BotonTonal(texto: butacas.isEmpty ? "Elegir mis lugares" : "Cambiar lugares", icono: "chair", accion: elegirLugares)
            }
        }
        .padding(.horizontal, Medida.l).padding(.bottom, Medida.l)
    }

    private func paso(_ sistema: String, _ etiqueta: String, _ activo: Bool, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? p.texto : p.apagado.opacity(0.5))
                .frame(width: Medida.toque, height: Medida.toque)
                .background(Circle().fill(p.superficie2))
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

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
private struct LienzoZonas: View {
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
