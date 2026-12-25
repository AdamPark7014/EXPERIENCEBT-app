import SwiftUI

/// Paso «Zona» para eventos con `saleMode = map`. Pantalla completa: el recinto en 3D (el mismo de la tienda) o en
/// plano llena la parte de arriba con la cabecera encima, y debajo sube una hoja redondeada con las zonas. La barra fija
/// con la zona, el precio y el botón de seguir es de Comprar (va debajo de esta vista). Tocar una zona sienta la cámara
/// ahí y abre su cantidad en la misma tarjeta; la lista es también la vía principal de VoiceOver.
struct ElegirZona<Encabezado: View, Pie: View>: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Environment(\.dynamicTypeSize) private var letra
    let plano: PlanoZonas
    let zonas: [ZonaVenta]
    let crudo: Data?
    let ofertas: [Oferta]
    let nombre: String?
    /// «sáb 25 abr 2027 · 20:30», bajo el nombre en la cabecera.
    let fecha: String?
    /// Arte del evento para la pantalla del escenario.
    let cartel: String?
    /// Tope de boletos por compra del evento.
    let maximo: Int
    /// Flecha de volver (solo si Comprar se abrió desde el detalle de un evento).
    let alAtras: (() -> Void)?
    @Binding var seleccion: Seleccion
    /// Zona cuyo paso «Lugares» está abierto (lo abre la tarjeta o el botón de la barra de Comprar).
    @Binding var eligiendo: ZonaVenta?
    /// Terminó «Lugares»: sigue Pagar con esta selección.
    let alContinuar: (Seleccion) -> Void
    /// Arriba de la lista de zonas: código de preventa y aviso de venta cerrada.
    let encabezado: Encabezado
    /// iPad en horizontal: la barra con el total va al pie de la columna de zonas (en lo demás la pone Comprar debajo).
    let pie: Pie
    @Environment(\.ancho) private var ancho
    @State private var recinto = ControlRecinto()
    @State private var verPlano = false
    /// Desde dónde está sentada la cámara (oferta); nil = la sala completa.
    @State private var desde: String?
    @State private var arte: String?
    /// La hoja de zonas sube y la escena se encoge.
    @State private var ampliada = false

    /// Cuánto se encima la hoja sobre la escena.
    private let solape: CGFloat = 28

    init(plano: PlanoZonas, zonas: [ZonaVenta], crudo: Data?, ofertas: [Oferta], nombre: String?, fecha: String?, cartel: String?,
         maximo: Int, alAtras: (() -> Void)?, seleccion: Binding<Seleccion>, eligiendo: Binding<ZonaVenta?>,
         alContinuar: @escaping (Seleccion) -> Void, @ViewBuilder encabezado: () -> Encabezado, @ViewBuilder pie: () -> Pie) {
        self.plano = plano
        self.zonas = zonas
        self.crudo = crudo
        self.ofertas = ofertas
        self.nombre = nombre
        self.fecha = fecha
        self.cartel = cartel
        self.maximo = maximo
        self.alAtras = alAtras
        _seleccion = seleccion
        _eligiendo = eligiendo
        self.alContinuar = alContinuar
        self.encabezado = encabezado()
        self.pie = pie()
    }

    private var elegida: String? { seleccion.first(where: { $0.value > 0 })?.key }
    private var sin3d: Bool { crudo == nil || recinto.estado == .falla }
    private var enPlano: Bool { verPlano || sin3d }
    /// Las butacas elegidas de la zona, si cubren la cantidad.
    private var butacas: [Butaca] { elegida.flatMap { modelo.butacasDe(seleccion)[$0] } ?? [] }
    private var ordenadas: [ZonaVenta] {
        zonas.sorted { a, b in a.agotada != b.agotada ? !a.agotada : a.precio > b.precio }
    }
    /// Para la vista «Así se ve desde…» del paso Lugares; nil si el 3D no sirve en este equipo.
    private var escena3D: ComprarEscena? {
        guard let crudo, recinto.estado != .falla else { return nil }
        return ComprarEscena(crudo: crudo, ofertas: ofertas, nombre: nombre, cartel: arte)
    }
    /// Color de la tinta sobre la escena: blanca sobre el 3D (siempre oscuro), la de la app sobre el plano.
    private var tinta: Color { enPlano ? p.texto : Color.white }

    /// Ancho de la columna de zonas en iPad horizontal.
    private let columnaZonas: CGFloat = 420

    /// iPad en horizontal: el recinto ocupa toda la altura y las zonas van en una columna a la derecha.
    private func lado(_ geo: GeometryProxy) -> some View {
        let arriba: CGFloat = max(geo.safeAreaInsets.top, Self.margen(\.top))
        let abajo: CGFloat = max(geo.safeAreaInsets.bottom, Self.margen(\.bottom))
        return HStack(spacing: -solape) {
            ZStack(alignment: .top) {
                escena(alto: geo.size.height, despeje: arriba + 56)
                if !enPlano { controles.padding(.trailing, solape).padding(.top, geo.size.height - abajo - 60) }
                cabecera(arriba: arriba).padding(.trailing, solape)
            }
            VStack(spacing: 0) {
                hoja
                pie
            }
            .padding(.top, arriba).padding(.bottom, abajo)
            .frame(width: columnaZonas)
            .background {
                UnevenRoundedRectangle(topLeadingRadius: 28, bottomLeadingRadius: 28, style: .continuous).fill(p.fondo)
                    .shadow(color: Color.black.opacity(0.22), radius: 14, x: -3, y: 0)
            }
        }
        .frame(width: geo.size.width, height: geo.size.height)
    }

    var body: some View {
        GeometryReader { geo in
            if ancho.doble { lado(geo) } else { apilada(geo) }
        }
        .ignoresSafeArea(edges: ancho.doble ? .bottom : [])
        .background(p.fondo)
        .statusBarHidden(!p.oscuro && !enPlano)
        .task(id: cartel) { arte = await ArteRecinto.datos(cartel) }
        .sensoryFeedback(.selection, trigger: elegida)
        .sensoryFeedback(.selection, trigger: seleccion.values.reduce(0, +))
        .onChange(of: recinto.estado) { _, _ in mirar() }
        .onChange(of: desde) { _, _ in mirar() }
        .onChange(of: butacas) { _, _ in mirar() }
        .fullScreenCover(item: $eligiendo) { z in
            ElegirLugares(zona: z, maximo: tope(z), iniciales: butacas, escena: escena3D) { l in
                seleccion = [z.ofertaId: l.count]
                modelo.butacas = [z.ofertaId: l]
                desde = z.ofertaId
                // Deja cerrar «Lugares» antes de abrir Pagar.
                Task {
                    try? await Task.sleep(for: .milliseconds(450))
                    alContinuar([z.ofertaId: l.count])
                }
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

    private func apilada(_ geo: GeometryProxy) -> some View {
        let arriba: CGFloat = max(geo.safeAreaInsets.top, Self.margen(\.top))
        // La escena llega hasta arriba en claro y en oscuro; en claro, la barra de estado se esconde mientras hay 3D.
        let escenaAlto: CGFloat = altoEscena(total: geo.size.height, arriba: arriba)
        return ZStack(alignment: .top) {
            escena(alto: escenaAlto, despeje: arriba + 56)
            if !enPlano, !ampliada {
                controles.padding(.top, escenaAlto - solape - 52)
            }
            cabecera(arriba: arriba)
            hoja.padding(.top, escenaAlto - solape)
        }
        .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
    }

    // MARK: Medidas

    /// Alto de la barra de estado (o la isla): si el lector de geometría no lo da, se lee de la ventana.
    private static func margen(_ orilla: KeyPath<UIEdgeInsets, CGFloat>) -> CGFloat {
        let ventana = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows).first(where: \.isKeyWindow)
        return ventana?.safeAreaInsets[keyPath: orilla] ?? 0
    }

    /// La escena ocupa cerca de la mitad de la pantalla; con letra grande, menos, para que las zonas se vean.
    private func altoEscena(total: CGFloat, arriba: CGFloat) -> CGFloat {
        if ampliada { return arriba + 92 }
        let fraccion: CGFloat = letra.isAccessibilitySize ? 0.30 : 0.46
        let minimo: CGFloat = arriba + 150
        let techo: CGFloat = max(minimo, total - 230)
        return min(max(total * fraccion, minimo), techo)
    }

    // MARK: Escena

    @ViewBuilder private func escena(alto: CGFloat, despeje: CGFloat) -> some View {
        ZStack {
            if enPlano {
                p.superficie2
                LienzoZonas(plano: plano, zonas: zonas, resaltada: elegida) { elegir($0) }
                    .padding(.top, despeje).padding(.bottom, solape + 12).padding(.horizontal, Medida.m)
            } else {
                Color(hex: 0x0B0B0C)
                // Con «Lugares» abierto la escena se desmonta: solo vive un 3D a la vez. Al volver se rehace sola.
                if let crudo, eligiendo == nil {
                    Recinto3D(mapa: crudo, ofertas: ofertas, acento: p.marca?.acento ?? "#E6007E", nombre: nombre, cartel: arte, control: recinto) { id in
                        if let z = zonas.first(where: { $0.ofertaId == id && !$0.agotada }) { elegir(z) }
                    }
                    if recinto.estado == .cargando {
                        VStack(spacing: Medida.m) {
                            ProgressView().tint(.white)
                            Text("Preparando el recinto").font(Tipo.secundario()).foregroundStyle(.white)
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: alto)
        .clipped()
        .accessibilityHidden(!enPlano)
    }

    /// Atrás, nombre y fecha del evento, y el cambio 3D / plano. Encima de la escena.
    private func cabecera(arriba: CGFloat) -> some View {
        ZStack(alignment: .top) {
            if !enPlano {
                LinearGradient(colors: [Color.black.opacity(0.6), Color.black.opacity(0)], startPoint: .top, endPoint: .bottom)
                    .frame(height: 76 + arriba)
                    .allowsHitTesting(false)
            }
            HStack(spacing: Medida.s) {
                if let alAtras {
                    ComprarBotonRedondo(simbolo: "chevron.left", etiqueta: "Volver", sobrePlano: enPlano, accion: alAtras)
                } else {
                    Color.clear.frame(width: Medida.toque, height: Medida.toque)
                }
                VStack(spacing: 1) {
                    Text(nombre ?? "Elige tu zona").font(Tipo.renglon()).foregroundStyle(tinta)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    if let fecha {
                        Text(fecha).font(Tipo.nota()).foregroundStyle(tinta.opacity(0.8))
                            .lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
                selectorVista
            }
            .padding(.horizontal, Medida.s)
            .padding(.top, arriba + Medida.xs)
        }
    }

    @ViewBuilder private var selectorVista: some View {
        if sin3d {
            Color.clear.frame(width: Medida.toque, height: Medida.toque)
        } else {
            Button {
                withAnimation(Movimiento.corto(quieto)) { verPlano.toggle() }
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: enPlano ? "cube" : "map").accessibilityHidden(true)
                    if !letra.isAccessibilitySize { Text(enPlano ? "3D" : "Plano") }
                }
                .font(Tipo.fila())
                .foregroundStyle(enPlano ? p.texto : Color.white)
                .padding(.horizontal, 14)
                .frame(minWidth: 40, minHeight: 40)
                .background(Capsule().fill(enPlano ? p.superficie : Color.black.opacity(0.5)))
                .overlay(Capsule().strokeBorder(enPlano ? p.linea : Color.white.opacity(0.18), lineWidth: 0.5))
                .frame(minWidth: Medida.toque, minHeight: Medida.toque)
                .contentShape(Capsule())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel(enPlano ? "Ver el recinto en 3D" : "Ver el plano")
        }
    }

    /// Girar y acercar el 3D, y «Ver todo» cuando la cámara está sentada en una zona. Van sobre la escena, abajo.
    private var controles: some View {
        HStack(spacing: Medida.s) {
            HStack(spacing: 0) {
                mando("arrow.counterclockwise", "Girar a la izquierda") { recinto.girar(-1) }
                mando("arrow.clockwise", "Girar a la derecha") { recinto.girar(1) }
                mando("plus", "Acercar") { recinto.acercar(0.75) }
                mando("minus", "Alejar") { recinto.acercar(1.35) }
            }
            .background(Capsule().fill(Color.black.opacity(0.5)))
            .overlay(Capsule().strokeBorder(Color.white.opacity(0.18), lineWidth: 0.5))
            Spacer(minLength: Medida.s)
            if desde != nil {
                ComprarBotonRedondo(simbolo: "arrow.up.left.and.arrow.down.right", etiqueta: "Ver todo el recinto") { desde = nil }
            }
        }
        .padding(.horizontal, Medida.m)
    }

    private func mando(_ sistema: String, _ etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 16, weight: .semibold)).foregroundStyle(Color.white)
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .accessibilityLabel(etiqueta)
    }

    // MARK: Hoja de zonas

    private var hoja: some View {
        VStack(spacing: 0) {
            if ancho.doble { Color.clear.frame(height: Medida.l) } else { asa }
            ScrollViewReader { lector in
                ScrollView {
                    VStack(alignment: .leading, spacing: Medida.m) {
                        encabezado
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Elige tu zona").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                                .accessibilityAddTraits(.isHeader)
                            Text(pista).font(Tipo.secundario()).foregroundStyle(p.apagado)
                        }
                        ForEach(ordenadas) { z in
                            tarjeta(z).id(z.ofertaId)
                        }
                        Text("Precio por boleto. El total con cargos lo ves antes de pagar.")
                            .font(Tipo.nota()).foregroundStyle(p.apagado)
                    }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xs).padding(.bottom, Medida.xl)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: elegida) { _, nueva in
                    guard let nueva else { return }
                    withAnimation(Movimiento.corto(quieto)) { lector.scrollTo(nueva, anchor: .center) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            if !ancho.doble {
                UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
                    .fill(p.fondo)
                    .shadow(color: Color.black.opacity(0.22), radius: 14, x: 0, y: -3)
            }
        }
    }

    /// El asa: un toque (o jalar hacia arriba o abajo) sube la hoja o devuelve la escena.
    private var asa: some View {
        Button {
            withAnimation(Movimiento.corto(quieto)) { ampliada.toggle() }
        } label: {
            Capsule().fill(p.apagado.opacity(0.45)).frame(width: 40, height: 5)
                .frame(maxWidth: .infinity, minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .simultaneousGesture(
            DragGesture(minimumDistance: 14).onEnded { v in
                withAnimation(Movimiento.corto(quieto)) {
                    if v.translation.height < -20 { ampliada = true } else if v.translation.height > 20 { ampliada = false }
                }
            }
        )
        .accessibilityLabel(ampliada ? "Mostrar el recinto" : "Mostrar más zonas")
    }

    private func tarjeta(_ z: ZonaVenta) -> some View {
        ComprarTarjetaZona(zona: z, linea: linea(z), elegida: z.ofertaId == elegida, cantidad: seleccion[z.ofertaId] ?? 0,
                           tope: tope(z), butacas: butacas,
                           tocar: { elegir(z) }, cambiar: { cambiar(z, $0) },
                           elegirLugares: z.sentada ? { eligiendo = z } : nil,
                           mejoresLugares: z.sentada ? { alContinuar([z.ofertaId: max(1, seleccion[z.ofertaId] ?? 1)]) } : nil)
    }

    /// Una línea real: la descripción de la oferta; si no tiene, lo que sí sabemos (si lleva butaca numerada o no).
    private func linea(_ z: ZonaVenta) -> String {
        let d = ofertas.first { $0.id == z.ofertaId }?.description?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if !d.isEmpty { return d }
        return z.sentada ? "Lugares numerados" : "Entrada general"
    }

    private var pista: String {
        if crudo != nil, recinto.estado == .falla { return "El 3D no está disponible en este equipo. Te dejamos el plano." }
        if enPlano { return "Toca una zona en el plano o en la lista" }
        guard let desde else { return "Toca una zona para ver desde ahí" }
        if desde == elegida, !butacas.isEmpty { return "Así se ve desde tu lugar" }
        return "Así se ve desde \(zonas.first { $0.ofertaId == desde }?.nombre ?? "tu zona")"
    }

    // MARK: Acciones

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
