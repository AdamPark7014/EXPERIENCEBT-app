import SwiftUI

/// «Elige tu zona» (ronda 9, Ola 2 §2.1) para eventos con `saleMode = map`: plano 2D con el escenario arriba, cada
/// zona rellena de su color al 85 % (agotada en gris rayado), pellizcar para acercar y arrastrar ya acercado; debajo,
/// la lista sincronizada («VIP · $1,200 · Quedan 34»). Tocar una zona (en el plano o en la lista) abre la hoja con el
/// precio final, la cantidad y «Continuar». Con lector de pantalla la lista es la vía principal y el plano es un
/// resumen.
struct ElegirZona: View {
    @Environment(\.paleta) private var p
    let plano: PlanoZonas
    let zonas: [ZonaVenta]
    let abierta: Bool
    /// Tope de boletos por compra del evento.
    let maximo: Int
    @Binding var seleccion: Seleccion
    let continuar: (Seleccion) -> Void
    @State private var elegida: ZonaVenta?

    var body: some View {
        let resaltada: String? = elegida?.ofertaId ?? seleccion.first(where: { $0.value > 0 })?.key
        VStack(alignment: .leading, spacing: Medida.m) {
            Text("Elige tu zona").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .accessibilityAddTraits(.isHeader)
            LienzoZonas(plano: plano, zonas: zonas, resaltada: resaltada) { z in elegida = z }
                .frame(height: 300)
                .tarjeta()
            Grupo(pie: "Pellizca el plano para acercarlo. Precios por boleto, antes de cargos.") {
                ForEach(Array(zonas.enumerated()), id: \.element.id) { i, z in
                    if i > 0 { DivisorFila(sangria: Medida.l + 20 + Medida.m) }
                    FilaZona(zona: z, elegida: z.ofertaId == resaltada) { elegida = z }
                }
            }
        }
        .sensoryFeedback(.selection, trigger: elegida?.ofertaId)
        .sheet(item: $elegida) { z in
            HojaZona(zona: z, abierta: abierta, tope: min(maximo, z.maximo, z.quedan ?? Int.max),
                     inicial: max(1, seleccion[z.ofertaId] ?? 1)) { n in
                let nueva: Seleccion = [z.ofertaId: n]
                elegida = nil
                Task {
                    // Deja cerrar esta hoja antes de abrir la de datos.
                    try? await Task.sleep(for: .milliseconds(450))
                    continuar(nueva)
                }
            }
            .presentationDetents([.medium])
            .presentationDragIndicator(.visible)
            .environment(\.paleta, p)
        }
    }
}

/// Fila de la lista: muestra del color, «VIP», «$1,200 · Quedan 34» en mono. Agotada: tachada y sin acción.
private struct FilaZona: View {
    @Environment(\.paleta) private var p
    let zona: ZonaVenta
    let elegida: Bool
    let tocar: () -> Void

    var body: some View {
        Button(action: tocar) {
            HStack(spacing: Medida.m) {
                Circle().fill(zona.agotada ? p.superficie2 : Color(hexTexto: zona.color).opacity(0.85))
                    .overlay(Circle().strokeBorder(p.linea, lineWidth: 1))
                    .frame(width: 20, height: 20)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(zona.nombre).font(Tipo.fila()).foregroundStyle(zona.agotada ? p.apagado : p.texto)
                        .strikethrough(zona.agotada, color: p.apagado)
                        .multilineTextAlignment(.leading)
                    Text(detalle).font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
                }
                Spacer(minLength: Medida.s)
                if elegida {
                    Image(systemName: "checkmark").font(.footnote.weight(.bold)).foregroundStyle(p.texto)
                        .accessibilityHidden(true)
                } else if !zona.agotada {
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado.opacity(0.7))
                        .accessibilityHidden(true)
                }
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(PresionFila())
        .disabled(zona.agotada)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lectura)
        .accessibilityAddTraits(elegida ? [.isButton, .isSelected] : .isButton)
        .accessibilityHint(pista)
    }

    private var pista: String { zona.agotada ? "" : "Elige cuántos boletos" }

    private var detalle: String {
        if zona.agotada { return "Agotada" }
        var partes = [Formato.pesos(zona.precio)]
        if let q = zona.quedan { partes.append(q == 1 ? "Queda 1" : "Quedan \(q)") }
        return partes.joined(separator: " · ")
    }

    private var lectura: String {
        zona.agotada ? "\(zona.nombre), agotada" : "\(zona.nombre), \(detalle.replacingOccurrences(of: " · ", with: ", "))"
    }
}

/// Encuadre del mapa en la vista: ajusta los límites al tamaño, acerca alrededor del centro y desplaza.
private struct Encuadre {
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

/// Hoja de la zona: nombre, cupo, precio por boleto, cantidad, total final de la API y «Continuar».
private struct HojaZona: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let zona: ZonaVenta
    let abierta: Bool
    let tope: Int
    let inicial: Int
    let continuar: (Int) -> Void
    @State private var cantidad = 1

    var body: some View {
        let sel: Seleccion = [zona.ofertaId: cantidad]
        let exacto = modelo.totalExacto(sel)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: Medida.m) {
                Circle().fill(Color(hexTexto: zona.color).opacity(0.85)).frame(width: 16, height: 16).accessibilityHidden(true)
                Text(zona.nombre).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
            }
            if let q = zona.quedan {
                Text(q == 1 ? "Queda 1 boleto" : "Quedan \(q) boletos").font(Tipo.dato(13, relativeTo: .footnote))
                    .foregroundStyle(p.apagado).padding(.top, Medida.xs)
            }
            HStack(spacing: Medida.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Cantidad").font(Tipo.fila()).foregroundStyle(p.texto)
                    Text("\(Formato.pesos(zona.precio)) por boleto").font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
                }
                Spacer(minLength: 0)
                paso("minus", activo: cantidad > 1, etiqueta: "Quitar un boleto") { cantidad -= 1 }
                Text("\(cantidad)").font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(p.texto)
                    .frame(minWidth: 32)
                    .contentTransition(.numericText())
                    .accessibilityLabel("\(cantidad) boletos")
                paso("plus", activo: cantidad < tope, etiqueta: "Agregar un boleto") { cantidad += 1 }
            }
            .padding(.top, Medida.xl)
            Rectangle().fill(p.linea).frame(height: 0.5).padding(.vertical, Medida.l).accessibilityHidden(true)
            HStack(alignment: .firstTextBaseline) {
                Text(exacto?.tieneDesglose == true ? "Total con cargos" : "Total").font(Tipo.renglon()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                Text(exacto.map { Formato.pesos($0.total.valor) } ?? (modelo.totalCargando ? "—" : Formato.pesos(zona.precio * Double(cantidad))))
                    .font(Tipo.dato(20, relativeTo: .headline)).foregroundStyle(p.texto)
                    .contentTransition(.numericText())
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: Medida.l)
            BotonPrimario(texto: abierta ? "Continuar" : "La venta aún no abre", habilitado: abierta) { continuar(cantidad) }
        }
        .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.l)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(p.superficie)
        .sensoryFeedback(.selection, trigger: cantidad)
        .onAppear { cantidad = min(max(1, inicial), max(1, tope)) }
        .task(id: Modelo.claveTotal(sel) + modelo.sufijoPromo) {
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await modelo.calcularTotal(sel)
        }
    }

    private func paso(_ sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button {
            withAnimation(Movimiento.corto(quieto)) { accion() }
        } label: {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? p.superficie : p.apagado.opacity(0.6))
                .frame(width: Medida.toque - 4, height: Medida.toque - 4)
                .background(Circle().fill(activo ? p.texto : p.superficie2))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}
