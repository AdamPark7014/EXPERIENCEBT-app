import SwiftUI

/// Lugares numerados en una sola pantalla: la vista desde el asiento, las zonas en pastillas y el plano. Entra con los
/// mejores juntos ya elegidos; tocar otros los cambia. Las zonas de pie se compran por cantidad, aquí mismo.
struct ElegirLugares: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var ancho
    @Environment(\.dynamicTypeSize) private var letra
    @Environment(\.accessibilityReduceMotion) private var quieto
    let evento: Evento
    let plano: PlanoZonas
    let zonas: [ZonaVenta]
    let totalAnterior: Double?
    let alAtras: (() -> Void)?

    @State private var activa: String?
    @State private var planos: [String: PlanoLugares] = [:]
    /// Cuántos lugares se buscan en cada zona: quitar uno deja un hueco que llena el siguiente toque.
    @State private var meta: [String: Int] = [:]
    /// Nadie ha movido nada: cambiar de zona se lleva los lugares.
    @State private var intacta = true
    @State private var error: String?
    @State private var intento = 0
    @State private var recinto = ControlRecinto()
    @State private var recorrer = false
    @State private var arte: String?
    @State private var listaEspera = false

    private struct Lectura: Equatable { let zona: String?; let perdidos: Int; let intento: Int }

    private var flujo: FlujoCompra { modelo.flujo }
    private var zona: ZonaVenta? { zonas.first { $0.ofertaId == activa } }
    private var mias: [Butaca] { activa.flatMap { modelo.butacas[$0] } ?? [] }
    private var cantidad: Int { activa.flatMap { flujo.seleccion[$0] } ?? 0 }
    private var ordenadas: [ZonaVenta] {
        zonas.sorted { a, b in a.agotada != b.agotada ? !a.agotada : a.precio > b.precio }
    }
    private var sin3D: Bool { modelo.mapaCrudo == nil || recinto.estado == .falla }

    var body: some View {
        GeometryReader { geo in
            if ancho.doble {
                HStack(spacing: 0) {
                    escenaGrande.ignoresSafeArea(edges: [.bottom, .leading])
                    VStack(spacing: 0) { eleccion(fija: true); barra }.frame(width: 440)
                }
            } else {
                let total = geo.size.height + (ancho.grande ? 0 : geo.safeAreaInsets.top)
                VStack(spacing: 0) {
                    if letra.isAccessibilitySize {
                        ScrollView {
                            escenaGrande.frame(height: recorrer ? total * 0.6 : 240)
                            eleccion(fija: false)
                        }
                    } else {
                        // Al recorrer, la sala toma todo lo que dejan las zonas y la barra.
                        escenaGrande.frame(height: recorrer ? nil : total * 0.31)
                        eleccion(fija: true)
                    }
                    barra
                }
                .ignoresSafeArea(edges: ancho.grande ? [] : .top)
            }
        }
        .background(p.fondo.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(true)
        .toolbar {
            if let alAtras {
                ToolbarItem(placement: .topBarLeading) { BotonSobreFoto(simbolo: "chevron.left", etiqueta: "Volver", sobreFondo: ancho.grande, accion: alAtras) }
            }
            if !ancho.grande { ToolbarItem(placement: .topBarTrailing) { botonRecorrer } }
        }
        .toolbarBackground(p.fondo, for: .navigationBar)
        .toolbarBackground(ancho.grande ? .visible : .hidden, for: .navigationBar)
        .background(GestoAtras(horaBlanca: !ancho.grande && !sin3D && !modelo.otraPantallaEncima))
        .task { arte = await ArteRecinto.datos(evento.imagenRef(host: modelo.hostCompra)) }
        .task(id: Lectura(zona: activa, perdidos: modelo.lugaresPerdidos, intento: intento)) { await cargar() }
        .onAppear(perform: entrar)
        .onChange(of: recinto.estado) { _, _ in mirar() }
        .onChange(of: recorrer) { _, _ in mirar() }
        .onChange(of: activa) { _, _ in mirar() }
        .onChange(of: mias.last?.mapaId) { _, _ in mirar() }
        .sensoryFeedback(.selection, trigger: activa)
        .sensoryFeedback(.impact(weight: .light), trigger: mias.map(\.id))
        .sheet(isPresented: $listaEspera) {
            HojaListaEspera(evento: evento, host: modelo.hostCompra)
                .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }

    // MARK: Vista

    /// En iPad «Recorrer en 3D» va sobre la sala; en el teléfono, en la barra de arriba.
    private var escenaGrande: some View {
        escena.overlay(alignment: .topTrailing) { if ancho.grande { botonRecorrer.padding(Medida.m) } }
    }

    private var escena: some View {
        ZStack {
            if sin3D {
                p.superficie2
                LienzoZonas(plano: plano, zonas: zonas, resaltada: activa) { cambiar(a: $0) }
                    .padding(.top, 96).padding([.horizontal, .bottom], Medida.m)
            } else {
                Color(hex: 0x0B0B0C)
                if let crudo = modelo.mapaCrudo {
                    Recinto3D(mapa: crudo, ofertas: evento.ofertas, acento: p.marca?.acento ?? "#1D4ED8", nombre: evento.title,
                              cartel: arte, control: recinto) { id in
                        guard let z = zonas.first(where: { $0.ofertaId == id && !$0.agotada }) else { return }
                        cambiar(a: z)
                        withAnimation(Movimiento.corto(quieto)) { recorrer = false }
                    }
                    .allowsHitTesting(recorrer || ancho.doble)
                }
                // Mientras se arma la escena, la foto del evento.
                if recinto.estado == .cargando {
                    ImagenCliente(ref: evento.imagenRef(host: modelo.hostCompra))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .overlay(Color.black.opacity(0.35))
                        .clipped()
                }
                LinearGradient(colors: [.black.opacity(0.55), .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: 120).frame(maxHeight: .infinity, alignment: .top).allowsHitTesting(false)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
        .accessibilityHidden(!sin3D)
        .overlay(alignment: .bottomLeading) { pieEscena }
    }

    @ViewBuilder private var pieEscena: some View {
        if !sin3D, recinto.estado == .listo {
            if recorrer {
                HStack(spacing: 0) {
                    mando("arrow.counterclockwise", "Girar a la izquierda") { recinto.girar(-1) }
                    mando("arrow.clockwise", "Girar a la derecha") { recinto.girar(1) }
                    mando("plus", "Acercar") { recinto.acercar(0.75) }
                    mando("minus", "Alejar") { recinto.acercar(1.35) }
                }
                .background(Capsule().fill(Color.black.opacity(0.6)))
                .padding(Medida.l)
            } else if let desde = mias.last?.corto ?? zona?.nombre {
                Text("Así se ve desde \(desde)").font(Tipo.etiqueta()).foregroundStyle(.white)
                    .padding(.horizontal, Medida.m).padding(.vertical, 6)
                    .background(Capsule().fill(Color.black.opacity(0.6)))
                    .padding(Medida.m)
            }
        }
    }

    private func mando(_ sistema: String, _ etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: sistema).font(.system(size: 16, weight: .semibold)).foregroundStyle(.white)
                .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .accessibilityLabel(etiqueta)
    }

    @ViewBuilder private var botonRecorrer: some View {
        if !sin3D {
            Button {
                withAnimation(Movimiento.corto(quieto)) { recorrer.toggle() }
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: recorrer ? "xmark" : "cube").accessibilityHidden(true)
                    Text(recorrer ? "Ver lugares" : "Recorrer en 3D")
                }
                .font(Tipo.enlace()).foregroundStyle(.white)
                .padding(.horizontal, 14).frame(minHeight: 44)
                .background(Capsule().fill(Color.black.opacity(0.55)))
                .contentShape(Capsule())
            }
            .buttonStyle(Presionable())
            .fixedSize()
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
    }

    // MARK: Zonas y plano

    /// `fija`: el plano llena lo que sobra; con letra de accesibilidad la pantalla corre y mide fijo.
    private func eleccion(fija: Bool) -> some View {
        VStack(spacing: 0) {
            if evento.pideCodigo {
                SeccionCodigo(evento: evento, seleccion: flujo.elegida, preventa: true)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
            } else if !evento.puedeComprar, !evento.agotado {
                AvisoApertura(evento: evento) { flujo.agendar = true }
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
            }
            pastillas
            if !recorrer || ancho.doble {
                lugares.frame(maxWidth: .infinity)
                    .frame(minHeight: fija ? 0 : 340, maxHeight: fija ? .infinity : 340)
                pie
            }
        }
    }

    private var pastillas: some View {
        ScrollViewReader { lector in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Medida.s) {
                    ForEach(ordenadas) { z in pastilla(z).id(z.ofertaId) }
                }
                .padding(.horizontal, Medida.margen)
            }
            .padding(.vertical, Medida.s)
            .onChange(of: activa) { _, a in
                if let a { withAnimation(Movimiento.corto(quieto)) { lector.scrollTo(a, anchor: .center) } }
            }
        }
    }

    private func pastilla(_ z: ZonaVenta) -> some View {
        let elegida = z.ofertaId == activa
        let n = flujo.seleccion[z.ofertaId] ?? 0
        let precio: String = z.agotada ? "Agotado" : Formato.pesos(modelo.precioConCargos(z.ofertaId) ?? z.precio)
        return Button { cambiar(a: z) } label: {
            HStack(spacing: Medida.s) {
                Circle().fill(z.agotada ? p.apagado.opacity(0.4) : Color(hexTexto: z.color)).frame(width: 10, height: 10)
                Text(z.nombre).font(Tipo.enlace())
                Text(precio).font(Tipo.secundario()).monospacedDigit().opacity(elegida ? 0.8 : 1)
                if n > 0, !elegida {
                    Text("\(n)").font(Tipo.etiqueta()).foregroundStyle(p.fondo)
                        .frame(minWidth: 22, minHeight: 22).background(Circle().fill(p.texto))
                }
            }
            .foregroundStyle(elegida ? p.fondo : z.agotada ? p.apagado : p.texto)
            .padding(.horizontal, 14).frame(minHeight: 44)
            .background(Capsule().fill(elegida ? p.texto : p.superficie2))
            .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(etiqueta(z, precio: precio, n: n))
        .accessibilityAddTraits(elegida ? [.isButton, .isSelected] : .isButton)
    }

    private func etiqueta(_ z: ZonaVenta, precio: String, n: Int) -> String {
        guard !z.agotada else { return "\(z.nombre), agotado, avísame si se liberan" }
        let cargos = modelo.precioConCargos(z.ofertaId) == nil ? "más cargos" : "con cargos"
        return "\(z.nombre), \(precio) \(cargos)" + (n == 0 ? "" : n == 1 ? ", 1 elegido" : ", \(n) elegidos")
    }

    @ViewBuilder private var lugares: some View {
        if let error {
            VStack(spacing: Medida.l) {
                Text(error).font(Tipo.cuerpo()).foregroundStyle(p.texto).multilineTextAlignment(.center)
                BotonTonal(texto: "Reintentar", completo: false) { intento += 1 }
            }
            .padding(Medida.xl).frame(maxHeight: .infinity)
        } else if let zona, let pl = planos[zona.ofertaId], !pl.butacas.isEmpty {
            VStack(spacing: 0) {
                ArcoEscenario()
                LienzoButacas(plano: pl, elegidas: Set(mias.map(\.id)), color: Color(hexTexto: zona.color)) { tocar($0) }
                    .id(zona.ofertaId)
            }
        } else if let zona, !zona.sentada || planos[zona.ofertaId] != nil {
            if sin3D {
                Text("En esta zona los lugares se asignan al comprar.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                    .multilineTextAlignment(.center).padding(Medida.xl).frame(maxHeight: .infinity)
            } else {
                LienzoZonas(plano: plano, zonas: zonas, resaltada: activa) { cambiar(a: $0) }.padding(.horizontal, Medida.margen)
            }
        } else {
            ProgressView().controlSize(.large).frame(maxHeight: .infinity).accessibilityLabel("Cargando los lugares")
        }
    }

    private var nota: String {
        guard let zona else { return "Elige una zona." }
        let numerada = planos[zona.ofertaId].map { !$0.butacas.isEmpty } ?? zona.sentada
        if !numerada { return cantidad == 1 ? "1 boleto de \(zona.nombre)" : "\(cantidad) boletos de \(zona.nombre)" }
        if cantidad == 0 { return "Toca los lugares que quieras." }
        if intacta {
            return cantidad == 1 ? "Te elegimos el mejor lugar. Toca otro para cambiarlo."
                : "Te elegimos los \(cantidad) mejores\(sonJuntos ? " juntos" : ""). Toca otros para cambiarlos."
        }
        return "\(zona.nombre), \(Butaca.frase(mias))"
    }

    private var sonJuntos: Bool { Set(mias.map { $0.seccion + "|" + $0.fila }).count == 1 }

    private var pie: some View {
        HStack(spacing: Medida.m) {
            Text(nota).font(Tipo.secundario()).foregroundStyle(p.apagado).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let zona, modelo.carga.seVende {
                PasoCantidad(cantidad: cantidad, maximo: tope(zona), que: zona.nombre) { poner($0, en: zona) }
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xs)
        .frame(minHeight: 60)
    }

    private var barra: some View {
        let n = flujo.boletos
        var titulo: String?
        var cifra: String?
        var calculando = false
        if n > 0 {
            let c = CifraCompra.de(modelo, flujo.elegida, evento: evento, titulo: modelo.resumen(flujo.elegida, evento: evento), anterior: totalAnterior)
            (titulo, cifra, calculando) = (c.titulo, c.cifra, c.calculando)
        }
        return BarraCompra(titulo: titulo, cifra: cifra, calculando: calculando) {
            AccionCompra(evento: evento, boletos: n, sinBoletos: "Elige tus lugares") { listaEspera = true }
        }
    }

    // MARK: Elegir

    private func entrar() {
        guard activa == nil else { return }
        let ya = flujo.elegida.keys.first
        let inicial = zonas.first { $0.ofertaId == flujo.zonaInicial && !$0.agotada }
            ?? zonas.first { $0.ofertaId == ya } ?? zonas.first { !$0.agotada }
        // De regreso con lugares elegidos: se conservan.
        intacta = ya == nil
        activa = inicial?.ofertaId
        flujo.zonaInicial = nil
        #if DEBUG
        if modelo.demoCliente, UserDefaults.standard.string(forKey: "pantalla") == "comprar-mapa" { recorrer = true }
        #endif
    }

    private func cambiar(a z: ZonaVenta) {
        guard !z.agotada else { listaEspera = true; return }
        guard z.ofertaId != activa else { return }
        error = nil
        if intacta {
            if cantidad > 0 { meta[z.ofertaId] = cantidad }
            flujo.seleccion = [:]
            modelo.butacas = [:]
        }
        withAnimation(Movimiento.corto(quieto)) { activa = z.ofertaId }
        elegirSolos()
    }

    private func cargar() async {
        guard let id = activa, let z = zona else { return }
        error = nil
        guard z.sentada else { elegirSolos(); return }
        do {
            let pl = try await modelo.cargarButacas(id)
            guard !Task.isCancelled else { return }
            planos[id] = pl
            // Lo que se vendió mientras tanto sale de la elección.
            if let antes = modelo.butacas[id] {
                let siguen = antes.filter { b in pl.butacas.contains { $0.id == b.id && $0.libre } }
                if siguen.count != antes.count { guardar(siguen.count == 0 || intacta ? [] : siguen, en: id) }
            }
            elegirSolos()
        } catch is CancellationError {
        } catch {
            if planos[id] == nil { self.error = (error as? ApiError)?.mensaje ?? "No pudimos cargar los lugares." }
        }
    }

    /// Los mejores juntos de la zona, sin que nadie toque nada: al entrar y cuando se perdió un lugar.
    private func elegirSolos() {
        guard let z = zona, modelo.carga.seVende, (modelo.butacas[z.ofertaId] ?? []).isEmpty else { return }
        let previa = flujo.seleccion[z.ofertaId] ?? 0
        guard intacta || previa > 0 else { return }
        let n = min(previa > 0 ? previa : meta[z.ofertaId] ?? 2, tope(z))
        guard n > 0 else { return }
        if z.sentada {
            guard let pl = planos[z.ofertaId] else { return }
            if pl.butacas.isEmpty { flujo.seleccion[z.ofertaId] = n; return }
            meta[z.ofertaId] = n
            guardar(pl.juntos(n) ?? pl.cercanos(n), en: z.ofertaId)
        } else {
            flujo.seleccion[z.ofertaId] = n
        }
    }

    private func guardar(_ b: [Butaca], en id: String) {
        modelo.butacas[id] = b
        flujo.seleccion[id] = b.count
    }

    /// Lo más que se puede llevar de una zona, contando lo elegido en las demás.
    private func tope(_ z: ZonaVenta) -> Int {
        let otras = flujo.boletos - (flujo.seleccion[z.ofertaId] ?? 0)
        return max(0, min(z.maximo, z.quedan ?? Int.max, evento.maximoPorCompra - otras))
    }

    /// Tocar un lugar propio lo suelta; con un hueco, el siguiente lo llena; si no, el grupo se muda ahí.
    private func tocar(_ b: Butaca) {
        guard let z = zona, let pl = planos[z.ofertaId], modelo.carga.seVende else { return }
        let id = z.ofertaId
        var suyas = mias
        intacta = false
        if let i = suyas.firstIndex(where: { $0.id == b.id }) {
            meta[id] = max(meta[id] ?? 0, suyas.count)
            suyas.remove(at: i)
        } else if suyas.count < min(max(1, meta[id] ?? 1), tope(z)) {
            suyas.append(b)
        } else if !suyas.isEmpty {
            suyas = pl.juntos(suyas.count, incluye: b) ?? [b] + pl.cercanos(suyas.count - 1, a: b.punto, sin: [b.id])
        } else {
            modelo.aviso = "Máximo \(evento.maximoPorCompra) boletos por compra."
        }
        withAnimation(Movimiento.corto(quieto)) { guardar(suyas, en: id) }
    }

    /// − y +: suma el lugar de al lado o suelta el último.
    private func poner(_ n: Int, en z: ZonaVenta) {
        let id = z.ofertaId
        guard let pl = planos[id], !pl.butacas.isEmpty else {
            intacta = false
            flujo.seleccion[id] = n
            return
        }
        var suyas = mias
        if n < suyas.count {
            suyas = Array(suyas.prefix(n))
            if n == 0 { intacta = false }
        } else if intacta, let juntos = pl.juntos(n) {
            suyas = juntos
        } else {
            let tengo = Set(suyas.map(\.id))
            let vecino = pl.butacas.first { c in
                c.libre && !tengo.contains(c.id) && suyas.contains { s in
                    s.fila == c.fila && s.seccion == c.seccion && hypot(s.punto.x - c.punto.x, s.punto.y - c.punto.y) <= pl.paso * 1.7
                }
            }
            if let vecino { suyas.append(vecino) } else { suyas += pl.cercanos(1, a: suyas.last?.punto, sin: tengo) }
        }
        meta[id] = n
        guardar(suyas, en: id)
    }

    private func mirar() {
        guard recinto.estado == .listo else { return }
        if recorrer { recinto.ver(nil) } else { recinto.ver(activa, asiento: mias.last?.mapaId) }
    }
}

/// El escenario, siempre arriba del plano.
private struct ArcoEscenario: View {
    @Environment(\.paleta) private var p

    var body: some View {
        VStack(spacing: 2) {
            Arco().stroke(p.texto, style: StrokeStyle(lineWidth: 3, lineCap: .round)).frame(height: 12)
            Text("Escenario").font(Tipo.nota()).foregroundStyle(p.apagado).dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
        .padding(.horizontal, 56).padding(.top, Medida.xs)
        .accessibilityHidden(true)
    }

    private struct Arco: Shape {
        func path(in r: CGRect) -> Path {
            var c = Path()
            c.move(to: CGPoint(x: r.minX, y: r.maxY))
            c.addQuadCurve(to: CGPoint(x: r.maxX, y: r.maxY), control: CGPoint(x: r.midX, y: r.minY - r.height))
            return c
        }
    }
}

/// El plano de una zona: se arrastra y se acerca con dos dedos. La letra de fila se queda en las orillas.
private struct LienzoButacas: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let plano: PlanoLugares
    let elegidas: Set<String>
    let color: Color
    let tocar: (Butaca) -> Void
    private let limites: CGRect
    @State private var zoom: CGFloat = 1
    @State private var zoomBase: CGFloat = 1
    @State private var corrido: CGSize = .zero
    @State private var corridoBase: CGSize = .zero

    init(plano: PlanoLugares, elegidas: Set<String>, color: Color, tocar: @escaping (Butaca) -> Void) {
        self.plano = plano
        self.elegidas = elegidas
        self.color = color
        self.tocar = tocar
        let xs = plano.butacas.map(\.punto.x)
        let ys = plano.butacas.map(\.punto.y)
        let x0 = xs.min() ?? 0
        let y0 = ys.min() ?? 0
        let m = plano.paso
        // A los lados cabe la letra de la fila.
        limites = CGRect(x: x0 - m * 1.6, y: y0 - m * 0.8, width: (xs.max() ?? 0) - x0 + m * 3.2, height: (ys.max() ?? 0) - y0 + m * 1.6)
    }

    var body: some View {
        GeometryReader { geo in
            let tam = geo.size
            let e = Encuadre(limites: limites, tamano: tam, zoom: zoom, desplazamiento: corrido)
            Canvas { ctx, lienzo in dibujar(&ctx, e, lienzo) }
                .contentShape(Rectangle())
                .onTapGesture(coordinateSpace: .local) { punto in toque(punto, e, tam) }
                .gesture(MagnifyGesture()
                    .onChanged { v in zoom = min(8, max(1, zoomBase * v.magnification)) }
                    .onEnded { _ in poner(zoom, corrido, tam) })
                .simultaneousGesture(DragGesture(minimumDistance: 6)
                    .onChanged { v in
                        guard zoom > 1.01 else { return }
                        corrido = CGSize(width: corridoBase.width + v.translation.width, height: corridoBase.height + v.translation.height)
                    }
                    .onEnded { _ in withAnimation(Movimiento.corto(quieto)) { poner(zoom, corrido, tam) } })
                // Abre ya cerca de lo elegido: con toda la zona a la vista los lugares salían del tamaño de un punto.
                .task(id: tam) {
                    let z = cerca(tam)
                    poner(z, haciaFoco(z, tam), tam)
                }
                .onChange(of: elegidas) { antes, ahora in
                    // Lo elegido solo (al entrar o por «+») puede quedar fuera de la vista.
                    guard !ahora.isEmpty, !ahora.subtracting(antes).isEmpty, !aLaVista(e, tam) else { return }
                    withAnimation(Movimiento.corto(quieto)) { poner(zoom, haciaFoco(zoom, tam), tam) }
                }
        }
        .clipped()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Plano de lugares: \(plano.butacas.filter(\.libre).count) libres. Con los botones de quitar y agregar te damos los mejores.")
    }

    private func cerca(_ t: CGSize) -> CGFloat {
        guard t.width > 0, t.height > 0, limites.width > 0, limites.height > 0 else { return 1 }
        let base = min(t.width / limites.width, t.height / limites.height)
        return max(1, min(8, 34 / (plano.paso * base)))
    }

    private func aLaVista(_ e: Encuadre, _ tam: CGSize) -> Bool {
        let marco = CGRect(origin: .zero, size: tam).insetBy(dx: 36, dy: 12)
        return plano.butacas.filter { elegidas.contains($0.id) }.allSatisfy { marco.contains(e.aVista($0.punto)) }
    }

    /// Desplazamiento que deja al centro lo elegido o, si no hay, donde están los libres.
    private func haciaFoco(_ z: CGFloat, _ tam: CGSize) -> CGSize {
        let mias = plano.butacas.filter { elegidas.contains($0.id) }
        let libres = plano.butacas.filter(\.libre)
        let a = !mias.isEmpty ? mias : (!libres.isEmpty ? libres : plano.butacas)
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
        let lado = plano.paso * e.escala
        if lado < 22, zoom < 7.9 {
            // Muy juntos para el dedo: el toque acerca ahí mismo y el siguiente elige.
            let z = min(8, zoom * 36 / lado)
            let r = z / zoom
            let d = CGSize(width: -(v.x - tam.width / 2 - corrido.width) * r, height: -(v.y - tam.height / 2 - corrido.height) * r)
            withAnimation(Movimiento.corto(quieto)) { poner(z, d, tam) }
            return
        }
        if let b = LectorButacas.cercana(plano.butacas, a: e.aMapa(v), radio: 24 / e.escala), b.libre || elegidas.contains(b.id) { tocar(b) }
    }

    private func dibujar(_ ctx: inout GraphicsContext, _ e: Encuadre, _ tam: CGSize) {
        let paso = plano.paso * e.escala
        let lado = min(40, max(3, paso * 0.8))
        let libre = GraphicsContext.Shading.color(color)
        let tomado = GraphicsContext.Shading.color(p.superficie2)
        let tinta = GraphicsContext.Shading.color(p.texto)
        var cuadros: [CGPoint] = []
        for b in plano.butacas {
            let c = e.aVista(b.punto)
            guard c.x > -lado, c.y > -lado, c.x < tam.width + lado, c.y < tam.height + lado else { continue }
            cuadros.append(c)
            let caja = CGRect(x: c.x - lado / 2, y: c.y - lado / 2, width: lado, height: lado)
            let suya = elegidas.contains(b.id)
            ctx.fill(Path(roundedRect: caja, cornerRadius: lado * 0.3, style: .continuous), with: suya ? tinta : b.libre ? libre : tomado)
            guard suya else { continue }
            ctx.stroke(Path(roundedRect: caja.insetBy(dx: -3, dy: -3), cornerRadius: lado * 0.3 + 3, style: .continuous), with: tinta, lineWidth: 1.5)
            if lado >= 18 {
                ctx.draw(Text(b.numero).font(.system(size: min(15, lado * 0.46), weight: .bold)).foregroundStyle(p.fondo), at: c)
            }
        }
        if paso >= 14 { letras(&ctx, e, tam, paso, cuadros) }
    }

    /// La letra de cada fila a los dos lados y en los pasillos. Si la fila sigue fuera de la vista, va en una franja de
    /// la orilla. Nunca sobre un lugar ni repetida junto a la del bloque de al lado.
    private func letras(_ ctx: inout GraphicsContext, _ e: Encuadre, _ tam: CGSize, _ paso: CGFloat, _ lugares: [CGPoint]) {
        let franja: CGFloat = 28
        var orillas: [(letra: String, en: CGPoint)] = []
        var pasillos: [(letra: String, en: CGPoint)] = []
        for f in plano.filas where !f.letra.isEmpty {
            guard let a = f.butacas.first, let z = f.butacas.last else { continue }
            let ini = e.aVista(a.punto), fin = e.aVista(z.punto)
            // De lado (bloques laterales) no hay izquierda ni derecha.
            guard abs(fin.x - ini.x) >= abs(fin.y - ini.y) else { continue }
            let puntos = f.butacas.map { e.aVista($0.punto) }
            for (extremo, x) in [(ini, ini.x - paso), (fin, fin.x + paso)] {
                if x >= franja, x <= tam.width - franja {
                    pasillos.append((f.letra, CGPoint(x: x, y: extremo.y)))
                }
            }
            for x in [franja / 2, tam.width - franja / 2] where ini.x - paso < max(x, franja) && fin.x + paso > min(x, tam.width - franja) {
                // En filas curvas, a la altura del lugar que queda junto a la letra.
                guard let y = puntos.min(by: { abs($0.x - x) < abs($1.x - x) })?.y else { continue }
                orillas.append((f.letra, CGPoint(x: x, y: y)))
            }
        }
        var puestas: [(letra: String, en: CGPoint)] = []
        func poner(_ l: (letra: String, en: CGPoint)) {
            guard l.en.y > -10, l.en.y < tam.height + 10,
                  !puestas.contains(where: { $0.letra == l.letra && abs($0.en.x - l.en.x) < paso * 2.6 && abs($0.en.y - l.en.y) < paso }) else { return }
            puestas.append(l)
            ctx.draw(Text(l.letra).font(Tipo.etiqueta()).foregroundStyle(p.texto), at: l.en)
        }
        for x in [franja / 2, tam.width - franja / 2] where orillas.contains(where: { $0.en.x == x }) {
            ctx.fill(Path(CGRect(x: x - franja / 2, y: 0, width: franja, height: tam.height)), with: .color(p.fondo))
        }
        for l in orillas { poner(l) }
        for l in pasillos where !lugares.contains(where: { abs($0.x - l.en.x) < paso * 0.7 && abs($0.y - l.en.y) < paso * 0.7 }) { poner(l) }
    }
}
