import SwiftUI

/// Un evento en una sola pantalla: foto a sangre, nombre, fecha y lugar, y sus boletos ahí mismo. Admisión general pasa
/// directo a Pagar; con lugares numerados, a elegirlos. Debajo, lo que publicó el organizador.
struct DetalleEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.ancho) private var ancho
    @Environment(\.dynamicTypeSize) private var letra
    @Environment(\.accessibilityReduceMotion) private var quieto
    let host: String
    let slug: String
    /// Lo que ya se sabe del evento (de la cartelera o de la visita anterior) se pinta al instante; lo demás llega solo.
    @State private var evento: Evento?
    /// Con sus boletos (no solo la fila de la cartelera).
    @State private var completo = false
    /// Ya llegó la respuesta de la red en esta visita.
    @State private var cargado = false
    @State private var falla: (mensaje: String, noExiste: Bool)?
    @State private var agendar = false
    @State private var listaEspera = false
    /// La foto ya pasó: los botones van sobre el fondo y se ve el nombre arriba.
    @State private var pasada = false
    @State private var totalAnterior: Double?
    @State private var irABoletos = 0
    /// Ya se pintó el primer cuadro: se arma lo que queda abajo. Al volver sigue puesto y la página no pierde su lugar.
    @State private var todo = false

    private var esPrincipal: Bool { modelo.esElPrincipal(slug, host: host) }
    private var enlace: URL { URL(string: "https://\(host)/events/\(slug)") ?? modelo.cliente.web }
    /// Este evento es el que está en compra.
    private var enCompra: Bool { modelo.carga.evento?.slug == slug && modelo.hostCompra.caseInsensitiveCompare(host) == .orderedSame }
    /// Encima no hay otra pantalla (los lugares, «Tu día»).
    private var arriba: Bool {
        if case .evento? = modelo.rutas.last { return true }
        return false
    }

    var body: some View {
        // En compra manda la copia del modelo: se refresca con el cupo.
        let e = enCompra && completo ? modelo.carga.evento ?? evento : evento
        Group {
            if let e {
                contenido(e)
            } else if let falla {
                ErrorDetalle(mensaje: falla.mensaje, noExiste: falla.noExiste, reintentar: { Task { await cargar() } }, volver: { cerrar() })
            } else {
                EsqueletoEvento()
            }
        }
        .background(p.fondo.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(true)
        .toolbar { botones(e) }
        .toolbarBackground(p.fondo, for: .navigationBar)
        .toolbarBackground(sobreFoto(e) ? .hidden : .visible, for: .navigationBar)
        .background(GestoAtras(horaBlanca: sobreFoto(e) && !modelo.otraPantallaEncima))
        .modifier(MotorCompra(flujo: modelo.flujo, activo: enCompra && completo && arriba))
        .sheet(isPresented: $agendar) {
            if let e, let inicio = e.startsAt {
                AgendarEvento(titulo: e.title, inicio: inicio, enlace: enlace).ignoresSafeArea()
            }
        }
        .sheet(isPresented: $listaEspera) {
            if let e {
                HojaListaEspera(evento: e, host: host)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
                    .environment(\.paleta, p)
            }
        }
        .task { await cargar() }
        // La venta abrió con la pantalla puesta.
        .onChange(of: modelo.carga.seVende) { _, si in if si, enCompra, let e = modelo.carga.evento { preparar(e) } }
        .onChange(of: modelo.totalExacto(modelo.flujo.elegida)?.total.valor) { antes, _ in if let antes { totalAnterior = antes } }
    }

    /// En el teléfono la foto llega hasta arriba. En iPad la barra queda lisa: cruza también el menú y la columna de compra.
    private func sobreFoto(_ e: Evento?) -> Bool { e != nil && !pasada && !ancho.grande }

    @ToolbarContentBuilder private func botones(_ e: Evento?) -> some ToolbarContent {
        let plano = !sobreFoto(e)
        ToolbarItem(placement: .topBarLeading) {
            BotonSobreFoto(simbolo: "chevron.left", etiqueta: "Volver", sobreFondo: plano) { cerrar() }
        }
        ToolbarItem(placement: .principal) {
            Text(pasada ? e?.title ?? "" : "").font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(1)
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            if let e {
                let guardado = modelo.esFavorito(host: host, slug: slug)
                BotonSobreFoto(simbolo: guardado ? "heart.fill" : "heart", etiqueta: guardado ? "Quitar de Guardados" : "Guardar evento", sobreFondo: plano) {
                    modelo.alternarFavorito(e, host: host)
                }
                .sensoryFeedback(.selection, trigger: guardado)
                ShareLink(item: enlace, message: Text(e.title)) { CirculoSobreFoto(simbolo: "square.and.arrow.up", sobreFondo: plano) }
                    .accessibilityLabel("Compartir evento")
            }
        }
    }

    private func cargar() async {
        if evento == nil, let previo = modelo.detalleGuardado(host: host, slug: slug) {
            evento = previo
            completo = previo.offers != nil
        }
        // De vuelta desde otra pantalla el evento ya está.
        if cargado, enCompra { return }
        do {
            async let fresco = modelo.detalleEvento(host: host, slug: slug)
            if completo, let evento { await modelo.prepararCompra(evento, host: host) }
            let e = try await fresco
            guard !Task.isCancelled else { return }
            evento = e
            completo = true
            falla = nil
            // «Tu día», el asistente y la compra son del evento abierto.
            await modelo.prepararCompra(e, host: host)
            guard !Task.isCancelled else { return }
            cargado = true
            preparar(e)
        } catch let e as ApiError where e.status == 404 {
            evento = nil
            falla = ("Este evento ya no está disponible.", true)
        } catch is CancellationError {
        } catch {
            if evento == nil { falla = ((error as? ApiError)?.mensaje ?? "No pudimos cargar el evento.", false) }
        }
    }

    /// Un solo tipo de boleto: ya va uno puesto.
    private func preparar(_ e: Evento) {
        let libres = e.ofertas.filter(\.disponible)
        if modelo.flujo.boletos == 0, !e.porMapa, modelo.carga.seVende, libres.count == 1, let unica = libres.first {
            modelo.flujo.seleccion = [unica.id: 1]
        }
        #if DEBUG
        let pantalla = UserDefaults.standard.string(forKey: "pantalla") ?? ""
        if modelo.demoCliente, pantalla.hasPrefix("comprar"), !e.porMapa, let o = libres.last {
            modelo.flujo.seleccion = [o.id: 2]
            irABoletos += 1
        }
        #endif
    }

    // MARK: Página

    @ViewBuilder private func contenido(_ e: Evento) -> some View {
        if ancho.doble {
            // En horizontal la compra va en su propia columna, siempre a la vista, como en la web.
            HStack(alignment: .top, spacing: 0) {
                ficha(e, conBoletos: false)
                Rectangle().fill(p.linea).frame(width: 1).ignoresSafeArea()
                VStack(spacing: 0) {
                    ScrollView { boletos(e).padding(Medida.margen) }
                    barra(e)
                }
                .frame(width: 380)
            }
        } else {
            ficha(e, conBoletos: true).safeAreaInset(edge: .bottom, spacing: 0) { barra(e) }
        }
    }

    private func ficha(_ e: Evento, conBoletos: Bool) -> some View {
        GeometryReader { geo in
            let total = geo.size.height + geo.safeAreaInsets.top
            let foto = e.imagenRef(host: host)
            let alto = foto == nil ? 220 : max(240, total * (letra.isAccessibilitySize ? 0.3 : 0.42))
            ScrollViewReader { lector in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        FotoEvento(ref: foto, nombre: e.title, alto: alto) { baja in
                            if baja != pasada { withAnimation(Movimiento.corto(quieto)) { pasada = baja } }
                        }
                        hoja(e, conBoletos: conBoletos)
                            .background(p.fondo, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous))
                            .padding(.top, -26)
                    }
                }
                .ignoresSafeArea(edges: ancho.grande ? [] : .top)
                .onChange(of: irABoletos) { _, _ in withAnimation(Movimiento.corto(quieto)) { lector.scrollTo("boletos", anchor: .center) } }
            }
        }
    }

    private func hoja(_ e: Evento, conBoletos: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                DatosEvento(evento: e) { agendar = true }
                if e.cancelado {
                    FranjaInfo(icono: "xmark.circle", titulo: "Este evento fue cancelado",
                               detalle: "Si compraste, te escribiremos al correo de tu compra.").padding(.top, Medida.l)
                } else if e.reprogramado {
                    FranjaInfo(icono: "calendar.badge.clock", titulo: "Cambió de fecha",
                               detalle: "Tus boletos siguen siendo válidos.").padding(.top, Medida.l)
                }
                if conBoletos { boletos(e).padding(.top, Medida.xl).id("boletos") }
                if let texto = e.description, !texto.isEmpty { TextoEvento(texto: texto).padding(.top, Medida.xl) }
            }
            .padding(.horizontal, Medida.margen)
            if todo {
                resto(e)
            } else {
                Color.clear.frame(height: 1).task {
                    try? await Task.sleep(for: .milliseconds(32))
                    todo = true
                }
            }
        }
        .padding(.top, Medida.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Lo que publicó el organizador y las políticas: casi siempre fuera de la vista al abrir.
    private func resto(_ e: Evento) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if esPrincipal {
                PaginaEvento(evento: e, host: host, esPrincipal: true, conBarra: true).padding(.top, Medida.xl)
                if modelo.plataforma, modelo.cliente.pagina != nil || modelo.cliente.editorial != nil {
                    Button { modelo.rutas.append(.dia) } label: {
                        FilaGrupo(icono: "map", titulo: "Tu día en el evento", detalle: "Cómo llegar, horarios y preguntas", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
                }
            }
            PoliticasEvento(evento: e).padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
            SelloEbt()
        }
    }

    @ViewBuilder private func boletos(_ e: Evento) -> some View {
        if !completo {
            VStack(alignment: .leading, spacing: Medida.m) {
                TituloBloque(texto: "Boletos")
                ForEach(0..<2, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.superficie2).frame(height: 56)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Cargando boletos")
        } else if !e.cancelado, !e.ofertas.isEmpty || e.apertura != nil {
            VStack(alignment: .leading, spacing: Medida.s) {
                TituloBloque(texto: "Boletos")
                // «Agendar» ya está arriba, junto a la fecha.
                if !e.pideCodigo, let abre = e.apertura {
                    FranjaInfo(icono: "clock", titulo: Formato.aperturaVenta(abre, en: e.timezone), detalle: e.sale?.message.flatMap { $0.isEmpty ? nil : $0 })
                }
                if e.pideCodigo { SeccionCodigo(evento: e, seleccion: modelo.flujo.elegida, preventa: true).padding(.bottom, Medida.s) }
                FilasBoletos(evento: e, abierta: enCompra && modelo.carga.seVende, alLugares: conMapa(e) ? { id in lugares(id) } : nil,
                             alAvisar: { listaEspera = true })
            }
        }
    }

    /// Vende por mapa (hasta que se sabe que el mapa no sirve, se da por bueno).
    private func conMapa(_ e: Evento) -> Bool {
        e.porMapa && modelo.carga.seVende && !(modelo.flujo.planoListo && modelo.flujo.zonas.isEmpty)
    }

    private func lugares(_ ofertaId: String?) {
        guard arriba else { return }
        if let ofertaId { modelo.flujo.zonaInicial = ofertaId }
        modelo.rutas.append(.comprar)
    }

    // MARK: Barra

    private func barra(_ e: Evento) -> some View {
        let flujo = modelo.flujo
        let n = enCompra ? flujo.boletos : 0
        let completa = letra.isAccessibilitySize || ancho.doble
        var titulo: String?
        var cifra: String?
        var calculando = false
        if n > 0 {
            let c = CifraCompra.de(modelo, flujo.elegida, evento: e, titulo: n == 1 ? "1 boleto, total" : "\(n) boletos, total", anterior: totalAnterior)
            (titulo, cifra, calculando) = (c.titulo, c.cifra, c.calculando)
        } else if !e.cancelado, !e.agotado, let d = modelo.desde(e) {
            (titulo, cifra) = (d.conCargos ? "Desde, con cargos" : "Desde, más cargos", Formato.pesos(d.monto))
        }
        return BarraCompra(titulo: titulo, cifra: cifra, calculando: calculando) { accion(e, n: n, completa: completa) }
    }

    @ViewBuilder private func accion(_ e: Evento, n: Int, completa: Bool) -> some View {
        let flujo = modelo.flujo
        let estado = e.sale?.state ?? ""
        let porAbrir = ["ANNOUNCED", "PRESALE", "DRAFT"].contains(estado) && (e.salesStartAt ?? e.sale?.nextChangeAt ?? e.sale?.countdownTo) != nil
        if e.cancelado {
            nota("Evento cancelado")
        } else if e.agotado {
            BotonPrimario(texto: "Avísame si se liberan", completo: completa) { listaEspera = true }
                .accessibilityHint("Agotado. Te escribimos si se liberan boletos")
        } else if e.puedeComprar || e.pideCodigo {
            if !completo || !enCompra {
                BotonPrimario(texto: "Continuar", cargando: true, completo: completa) {}
            } else if !modelo.carga.seVende {
                nota("La venta en línea no está disponible")
            } else if conMapa(e) {
                BotonPrimario(texto: "Elegir lugares", completo: completa) { lugares(nil) }
            } else if n == 0 {
                BotonPrimario(texto: "Elegir boletos", completo: completa) { irABoletos += 1 }
            } else if e.pideCodigo, modelo.codigoParaApartar(e) == nil {
                BotonPrimario(texto: "Escribe tu código", habilitado: false, completo: completa) {}
            } else {
                BotonPrimario(texto: "Continuar", cargando: flujo.apartando, completo: completa) { continuarCompra(modelo, flujo) }
            }
        } else if porAbrir, modelo.plataforma, modelo.esFavorito(host: host, slug: slug) {
            BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: completa) { modelo.alternarFavorito(e, host: host) }
                .accessibilityHint("Toca para dejar de recibir el aviso")
        } else if porAbrir {
            BotonPrimario(texto: "Avísame", completo: completa) { avisarApertura(modelo, flujo) }
                .accessibilityHint("Te mandamos una notificación cuando abra la venta")
        } else {
            nota(e.sale?.message ?? "Venta no disponible")
        }
    }

    private func nota(_ texto: String) -> some View {
        Text(texto).font(Tipo.fila()).foregroundStyle(p.apagado).multilineTextAlignment(.trailing).lineLimit(3)
    }
}

/// Foto a sangre bajo la barra de estado. Se estira al jalar y avisa cuando ya quedó arriba.
private struct FotoEvento: View {
    let ref: String?
    let nombre: String
    let alto: CGFloat
    let alPasar: (Bool) -> Void

    var body: some View {
        GeometryReader { g in
            let y = g.frame(in: .global).minY
            let extra = max(0, y)
            ImagenCliente(ref: ref, nombre: nombre)
                .frame(width: g.size.width, height: alto + extra)
                .clipped()
                .overlay(alignment: .top) {
                    // La hora y los botones se leen sobre cualquier foto.
                    LinearGradient(colors: [.black.opacity(0.55), .clear], startPoint: .top, endPoint: .bottom).frame(height: 130)
                }
                .offset(y: -extra)
                .onChange(of: y < 130 - alto, initial: true) { _, baja in alPasar(baja) }
        }
        .frame(height: alto)
        .accessibilityHidden(true)
    }
}

/// Nombre, fecha y lugar. Cada dato en una línea con su ícono.
private struct DatosEvento: View {
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    @Environment(\.dynamicTypeSize) private var letra
    let evento: Evento
    let agendar: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            Text(evento.title).font(Tipo.heroe(30)).tracking(Tipo.apretado(30)).foregroundStyle(p.texto)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                .padding(.bottom, Medida.xs)
            if let e = EstadoPastilla(evento: evento), e.texto != "A la venta", evento.pideCodigo || evento.apertura == nil { e.chip.padding(.bottom, Medida.xs) }
            if let d = evento.startsAt {
                dato("calendar", Formato.fechaLarga(d, evento.endsAt, en: evento.timezone), enlace: d > .now ? "Agendar" : nil, lectura: "Agregar al calendario", accion: agendar)
            }
            if let puertas = evento.doorsAt { dato("door.left.hand.open", "Puertas \(Formato.horaSede(puertas, en: evento.timezone))") }
            if let sede = evento.venue?.name {
                let mapa = PaginaBasica.mapa(evento)
                dato("mappin.circle", [sede, evento.venue?.city].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "),
                     enlace: mapa == nil ? nil : "Cómo llegar", lectura: "Cómo llegar a \(sede)") { if let mapa { abrir(mapa) } }
            }
            if let org = evento.organization?.name, org != evento.title {
                dato(evento.organization?.verified == true ? "checkmark.seal" : "person.crop.circle", org)
            }
        }
    }

    private func dato(_ icono: String, _ texto: String, enlace: String? = nil, lectura: String = "", accion: @escaping () -> Void = {}) -> some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.s))
        return pila {
            HStack(alignment: .center, spacing: Medida.s) {
                IconoFila(sistema: icono)
                Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.texto).fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
            if let enlace { BotonEnlace(texto: enlace, accion: accion).accessibilityLabel(lectura) }
        }
        .frame(minHeight: enlace == nil ? 34 : 40)
    }
}

/// Descripción del organizador, con «Ver más».
private struct TextoEvento: View {
    @Environment(\.paleta) private var p
    let texto: String
    @State private var verMas = false

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            TituloBloque(texto: "Sobre el evento")
            Text(texto).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .lineLimit(verMas ? nil : 4)
                .fixedSize(horizontal: false, vertical: true)
            if texto.count > 180 { BotonEnlace(texto: verMas ? "Ver menos" : "Ver más") { verMas.toggle() } }
        }
    }
}

/// Mientras llega un evento del que aún no se sabe nada.
private struct EsqueletoEvento: View {
    @Environment(\.paleta) private var p
    var body: some View {
        VStack(alignment: .leading, spacing: Medida.l) {
            RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).fill(p.superficie2).frame(height: 280)
            RoundedRectangle(cornerRadius: 8).fill(p.superficie2).frame(width: 220, height: 30)
            RoundedRectangle(cornerRadius: 8).fill(p.superficie2).frame(width: 280, height: 18)
            Spacer()
        }
        .padding(Medida.margen)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Cargando el evento")
    }
}

/// El botón de volver propio apaga el gesto de deslizar desde la orilla: esto lo devuelve.
struct GestoAtras: UIViewControllerRepresentable {
    /// Hay una foto oscura detrás de la hora.
    var horaBlanca = false

    func makeUIViewController(context: Context) -> Vigia { Vigia() }
    func updateUIViewController(_ v: Vigia, context: Context) { v.horaBlanca = horaBlanca }

    final class Vigia: UIViewController, UIGestureRecognizerDelegate {
        private weak var pila: UINavigationController?
        private weak var previo: UIGestureRecognizerDelegate?
        private var velo: UIWindow?
        private var visible = false
        var horaBlanca = false { didSet { if horaBlanca != oldValue { pintarHora() } } }

        /// SwiftUI no deja elegir el color de la hora por pantalla: lo decide una ventana transparente encima, que no
        /// recibe toques ni la lee VoiceOver.
        private func pintarHora() {
            guard horaBlanca, visible, let escena = view.window?.windowScene else {
                velo?.isHidden = true
                velo = nil
                return
            }
            guard velo == nil else { return }
            let v = UIWindow(windowScene: escena)
            v.windowLevel = .normal + 1
            v.backgroundColor = .clear
            v.isUserInteractionEnabled = false
            v.accessibilityElementsHidden = true
            v.rootViewController = HoraBlanca()
            v.isHidden = false
            velo = v
        }

        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            visible = false
            pintarHora()
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            visible = true
            pintarHora()
            pila = navigationController
            guard let gesto = pila?.interactivePopGestureRecognizer, gesto.delegate !== self else { return }
            previo = gesto.delegate
            gesto.isEnabled = true
            gesto.delegate = self
        }

        override func viewDidDisappear(_ animated: Bool) {
            super.viewDidDisappear(animated)
            if let gesto = pila?.interactivePopGestureRecognizer, gesto.delegate === self { gesto.delegate = previo }
        }

        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool { (pila?.viewControllers.count ?? 0) > 1 }
    }

    private final class HoraBlanca: UIViewController {
        override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    }
}

/// Reembolsos, transferencias y los términos del evento (`storefront.legalText`) en hoja.
private struct PoliticasEvento: View {
    @Environment(\.paleta) private var p
    let evento: Evento
    @State private var terminos = false

    var body: some View {
        let legal = evento.storefront?.legalText.flatMap { $0.isEmpty ? nil : $0 }
        if evento.refundable != nil || evento.transferAllowed == false || legal != nil {
            Grupo(titulo: "Políticas") {
                if let refundable = evento.refundable {
                    FilaGrupo(icono: "arrow.uturn.backward.circle", titulo: "Reembolsos",
                              detalle: refundable ? "Todo menos el cargo por servicio" : nil, valor: refundable ? nil : "No")
                }
                if evento.transferAllowed == false {
                    if evento.refundable != nil { DivisorFila() }
                    FilaGrupo(icono: "person.2", titulo: "Transferible", valor: "No")
                }
                if legal != nil {
                    if evento.refundable != nil || evento.transferAllowed == false { DivisorFila() }
                    Button { terminos = true } label: {
                        FilaGrupo(icono: "doc.text", titulo: "Términos del evento", accesorio: .flecha)
                    }
                    .buttonStyle(PresionFila())
                }
            }
            .sheet(isPresented: $terminos) {
                ScrollView {
                    VStack(alignment: .leading, spacing: Medida.m) {
                        Text("Términos del evento").font(Tipo.seccion()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
                        Text(legal ?? "").font(Tipo.cuerpo()).foregroundStyle(p.texto).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xxl)
                }
                .background(p.superficie)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
            }
        }
    }
}

/// 404 («Este evento ya no está disponible» + «Ver otros eventos») o error de red con «Reintentar».
private struct ErrorDetalle: View {
    @Environment(\.paleta) private var p
    let mensaje: String
    let noExiste: Bool
    let reintentar: () -> Void
    let volver: () -> Void

    var body: some View {
        VStack(spacing: Medida.m) {
            Image(systemName: noExiste ? "calendar.badge.exclamationmark" : "wifi.slash")
                .font(.system(size: 28, weight: .semibold)).foregroundStyle(p.texto)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text(mensaje).font(Tipo.renglon()).foregroundStyle(p.texto).multilineTextAlignment(.center)
            if noExiste {
                BotonPrimario(texto: "Ver otros eventos", icono: "chevron.left", accion: volver).padding(.top, Medida.m)
            } else {
                BotonPrimario(texto: "Reintentar", icono: "arrow.clockwise", accion: reintentar).padding(.top, Medida.m)
            }
        }
        .padding(Medida.margen)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
