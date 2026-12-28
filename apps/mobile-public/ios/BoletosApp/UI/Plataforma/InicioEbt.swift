import SwiftUI

/// Inicio de ExperienceBT, según quién entra. A quien ya tiene cuenta o boletos lo recibe lo suyo: el boleto que sigue, lo
/// que guardó y sus accesos. A quien apenas mira, la cartelera. Lo próximo va primero, de cualquier organizador.
struct InicioEbt: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.ancho) private var ancho
    @Environment(\.openURL) private var abrir
    /// Cuántos eventos lista Inicio antes de mandar a Buscar.
    private let enInicio = 6
    @State private var hoja: Hoja?
    /// La foto ya subió: la hora vuelve al color del tema.
    @State private var sinFoto = false

    private enum Hoja: String, Identifiable {
        case codigo, enviar, avisos, ayuda
        var id: String { rawValue }
    }

    private var siguiente: OrdenGuardada? { modelo.pagadas.min { ($0.iniciaEvento ?? .distantFuture) < ($1.iniciaEvento ?? .distantFuture) } }
    private var porFecha: [Evento] { modelo.cartelera.eventos.sorted { ($0.startsAt ?? .distantFuture) < ($1.startsAt ?? .distantFuture) } }
    /// Quien ya entró o ya tiene boletos en este teléfono.
    private var conocido: Bool { modelo.cuenta != nil || !modelo.ordenes.isEmpty }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if ancho.grande {
                        // En iPad la cuenta y el buscador ya están en el menú lateral.
                        TituloPantalla(titulo(modelo.cartelera.eventos)).padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)
                        contenido
                    } else {
                        PortadaInicio(titulo: saludo, arriba: geo.safeAreaInsets.top)
                            .background {
                                GeometryReader { foto in
                                    Color.clear.onChange(of: foto.frame(in: .global).maxY < geo.safeAreaInsets.top + 70) { _, subio in sinFoto = subio }
                                }
                            }
                        contenido
                            .padding(.top, Medida.margen)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(p.fondo, in: UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous))
                            .padding(.top, -28)
                    }
                }
                .padding(.bottom, Medida.xl + BarraPestanas.velo)
            }
            .ignoresSafeArea(edges: ancho.grande ? [] : .top)
            .refreshable { await modelo.recargar() }
            .overlay(alignment: .top) {
                if sinFoto, !ancho.grande { p.fondo.frame(height: geo.safeAreaInsets.top).ignoresSafeArea(edges: .top).accessibilityHidden(true) }
            }
        }
        .background(p.fondo)
        .background { if !ancho.grande { GestoAtras(horaBlanca: !sinFoto && hoja == nil && !modelo.otraPantallaEncima) } }
        .task(id: modelo.cuenta?.correo) { if modelo.cuenta != nil { await modelo.cargarBuzon() } }
        .sheet(item: $hoja) { cual in
            Group {
                switch cual {
                case .codigo: HojaCodigo()
                case .enviar: if let o = siguiente { HojaTransferir(publicId: o.publicId) }
                case .avisos: hojaSimple("Avisos") { FilaAvisos() }
                case .ayuda: hojaSimple("¿En qué te ayudamos?") { FilasContacto(folio: siguiente?.publicId) }
                }
            }
            .presentationDetents(cual == .enviar ? [.large] : [.medium, .large])
            .presentationDragIndicator(.visible)
            .environment(\.paleta, p)
        }
    }

    private var saludo: String {
        if let propio = modelo.cuenta?.nombre.split(separator: " ").first { return "Hola, \(propio)" }
        return titulo(modelo.cartelera.eventos)
    }

    private func hojaSimple<Filas: View>(_ titulo: String, @ViewBuilder _ filas: () -> Filas) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.m) {
                TituloBloque(texto: titulo)
                VStack(spacing: 0) { filas() }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
    }

    @ViewBuilder private var contenido: some View {
        let eventos = modelo.cartelera.eventos
        // Lo que ya empezó va primero y después lo más próximo, sea de quien sea.
        let destacados = Array(porFecha.filter { !$0.cancelado && $0.imagenRef(host: "x") != nil }.prefix(5))
        let categorias = modelo.categorias.map(\.key).filter { $0 != "OTHER" }
        VStack(alignment: .leading, spacing: 0) {
            if case let .lista(_, sinRed, actualizada) = modelo.cartelera, sinRed {
                FranjaInfo(icono: "wifi.slash", titulo: "Sin conexión",
                           detalle: (actualizada.map { "Cartelera de \(Formato.hace($0)). " } ?? "") + "Tus boletos siguen disponibles.")
                    .padding(.horizontal, Medida.margen).padding(.bottom, Medida.l)
            }
            if let puesto = modelo.cuenta?.puesto, puesto.trabaja {
                Button { modelo.verComoPublico = false } label: {
                    CarteraFilaCompra(icono: "briefcase", titulo: "Volver a mi trabajo", detalle: puesto.nombre) { FlechaFila() }
                }
                .buttonStyle(PresionFila())
                .padding(.horizontal, Medida.margen).padding(.bottom, Medida.s)
            }
            if conocido {
                loSuyo
                if !destacados.isEmpty { EncabezadoCarril(titulo: "En cartelera") { modelo.buscar(nil) }.padding(.top, Medida.l) }
            }
            if !destacados.isEmpty { Destacados(eventos: destacados) }
            if categorias.count >= 2 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 2) { ForEach(categorias, id: \.self) { categoria($0) } }
                }
                .contentMargins(.horizontal, Medida.m, for: .scrollContent)
                .padding(.top, Medida.xl)
            }
            // Quien aún no entra también encuentra sus boletos y a quién preguntar, después de la cartelera.
            if !conocido {
                TituloBloque(texto: "¿Ya tienes boleto?").padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.s)
                MosaicoAccesos(accesos: [
                    AccesoRapido(titulo: "Entrar", modulo: "cuenta") { modelo.cuentaAbierta = true },
                    AccesoRapido(titulo: "Recuperar", modulo: "recuperar") { recuperarBoletos(modelo) },
                    AccesoRapido(titulo: "Tengo un código", modulo: "regalo") { hoja = .codigo },
                    AccesoRapido(titulo: "Ayuda", modulo: "preguntas") { hoja = .ayuda },
                ])
                .padding(.horizontal, Medida.m)
            }
            if !modelo.semana.isEmpty { semana }
            proximos(eventos)
        }
    }

    // MARK: Lo suyo

    @ViewBuilder private var loSuyo: some View {
        let guardados = porFecha.filter { modelo.esFavorito(host: modelo.hostDe($0), slug: $0.slug) }
        let pila = ancho.grande && siguiente != nil ? AnyLayout(HStackLayout(alignment: .top, spacing: Medida.m)) : AnyLayout(VStackLayout(spacing: Medida.m))
        VStack(alignment: .leading, spacing: 0) {
            VStack(spacing: Medida.m) {
                ForEach(modelo.buzon.recibidas.filter { $0.pendiente && $0.codigo != nil }) { t in CarteraAvisoRecibido(transferencia: t) }
                pila {
                    if let siguiente { PaseProximo(orden: siguiente) }
                    CuadrosComprador(guardados: guardados) { hoja = .codigo }
                }
            }
            .padding(.horizontal, Medida.margen)
            TituloBloque(texto: "Todo lo tuyo").padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.s)
            MosaicoAccesos(accesos: accesos).padding(.horizontal, Medida.m)
        }
    }

    /// Lo del día solo sale si hay a dónde ir.
    private var accesos: [AccesoRapido] {
        let nuevos = modelo.ordenes.filter { $0.pagada && $0.nueva == true }.count + modelo.buzon.recibidas.filter(\.pendiente).count
        var r = [AccesoRapido(titulo: "Boletos", modulo: "boletos", globo: nuevos) { modelo.pestana = .cartera }]
        if let o = siguiente {
            if o.qrListo { r.append(AccesoRapido(titulo: "Enviar boleto", modulo: "enviar") { hoja = .enviar }) }
            if let sede = o.sede, !sede.isEmpty,
               let url = sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap({ URL(string: "maps://?q=\($0)") }) {
                r.append(AccesoRapido(titulo: "Cómo llegar", modulo: "llegar") { abrir(url) })
            }
            if let slug = o.eventoSlug { r.append(AccesoRapido(titulo: "El evento", modulo: "info") { modelo.abrirEvento(host: o.host, slug: slug) }) }
            if !o.recibida { r.append(AccesoRapido(titulo: "Tu compra", modulo: "recibo") { modelo.pestana = .cartera; modelo.detalleAbierto = o.publicId }) }
        }
        r.append(AccesoRapido(titulo: "Avisos", modulo: "avisos") { hoja = .avisos })
        r.append(AccesoRapido(titulo: "Recuperar", modulo: "recuperar") { recuperarBoletos(modelo) })
        r.append(AccesoRapido(titulo: "Ayuda", modulo: "preguntas") { hoja = .ayuda })
        return r
    }

    /// Si todo es en la misma ciudad, se dice.
    private func titulo(_ eventos: [Evento]) -> String {
        let ciudades = Set(eventos.map { $0.venue?.city ?? "" })
        return ciudades.count == 1 && ciudades.first?.isEmpty == false ? "Eventos en \(ciudades.first ?? "")" : "Eventos"
    }

    private func categoria(_ clave: String) -> some View {
        Button { modelo.buscar(clave) } label: {
            VStack(spacing: Medida.xs) {
                Icono3D(modulo: CategoriaEbt.modulo(clave), lado: 60)
                Text(ChipsCategoria.nombre(clave)).font(Tipo.nota()).foregroundStyle(p.texto).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(width: 88).padding(.vertical, Medida.s)
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private var semana: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            EncabezadoCarril(titulo: "Esta semana") { modelo.buscar(nil) }
            Carril(eventos: modelo.semana)
        }
        .padding(.top, Medida.l)
    }

    @ViewBuilder private func proximos(_ eventos: [Evento]) -> some View {
        switch modelo.cartelera {
        case .cargando:
            EsqueletoCartelera().padding(.horizontal, Medida.margen)
        case let .error(mensaje, sinRed):
            VStack(alignment: .leading, spacing: Medida.m) {
                FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle", titulo: sinRed ? "Sin conexión" : "No cargó la cartelera", detalle: mensaje)
                BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
            }
            .padding(.horizontal, Medida.margen)
        case .lista:
            if eventos.isEmpty {
                FranjaInfo(icono: "calendar", titulo: "Aún no hay eventos a la venta",
                           detalle: "Los que se publiquen aparecerán aquí. Desliza hacia abajo para revisar.")
                    .padding(.horizontal, Medida.margen)
            } else {
                EncabezadoCarril(titulo: "Próximos eventos", verTodo: eventos.count > enInicio ? { modelo.buscar(nil) } : nil).padding(.top, Medida.l)
                ListaCartelera(eventos: Array(eventos.prefix(enInicio))).padding(.horizontal, Medida.margen)
            }
        }
    }
}
