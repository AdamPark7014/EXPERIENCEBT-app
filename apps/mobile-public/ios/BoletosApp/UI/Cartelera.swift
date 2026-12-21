import SwiftUI

/// Cartelera del cliente (modo cartelera, ronda 9 §1.3), de arriba abajo: marca del cliente y título grande →
/// «Tu acceso» si hay boleto vigente → Destacado (el evento principal) → chips de categoría → «Esta semana» →
/// «Próximos» paginada. Se compra desde el detalle de cada evento.
struct Cartelera: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var busca = ""
    @State private var hallados: [Evento]?
    @State private var falloBusqueda = false

    private var texto: String { busca.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        let host = modelo.cliente.host
        let todos = modelo.cartelera.eventos
        let eventos = modelo.soloGuardados ? todos.filter { modelo.esFavorito(host: host, slug: $0.slug) } : todos
        let destacado = eventos.first { $0.slug == modelo.cliente.slugPrincipal } ?? eventos.first
        let resto = eventos.filter { $0.id != destacado?.id }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                EncabezadoCliente()
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xs)
                TituloPantalla("Eventos")
                    .padding(.horizontal, Medida.margen)
                CampoBuscar(texto: $busca)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.m)

                if case let .lista(_, sinRed, actualizada) = modelo.cartelera, sinRed {
                    FranjaInfo(icono: "wifi.slash", titulo: "Sin conexión",
                               detalle: actualizada.map { "Actualizado \(Formato.hace($0)). Tus boletos siguen abriendo." }
                                ?? "Tus boletos siguen abriendo.")
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.m)
                }

                if texto.isEmpty, let acceso = modelo.pagadas.first {
                    TuAcceso(orden: acceso, otras: modelo.pagadas.count - 1)
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
                }

                if texto.isEmpty {
                    contenido(destacado: destacado, resto: resto)
                    SelloEbt()
                } else {
                    resultados.padding(.horizontal, Medida.margen).padding(.top, Medida.l)
                }
            }
            .padding(.bottom, Medida.l)
        }
        .scrollDismissesKeyboard(.immediately)
        .background(p.fondo)
        #if DEBUG
        .onAppear { if let b = UserDefaults.standard.string(forKey: "busca") { busca = b } }
        #endif
        // Espera a que deje de escribir; al teclear otra letra la búsqueda anterior se cancela.
        .task(id: texto) {
            hallados = nil
            falloBusqueda = false
            guard !texto.isEmpty else { return }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            do {
                let r = try await modelo.buscarEventos(texto)
                if !Task.isCancelled { hallados = r }
            } catch {
                if !Task.isCancelled { falloBusqueda = true }
            }
        }
        .refreshable { await modelo.recargar() }
    }

    @ViewBuilder private var resultados: some View {
        if falloBusqueda {
            FranjaInfo(icono: "wifi.slash", titulo: "No pudimos buscar", detalle: "Revisa tu conexión y escribe de nuevo.")
        } else if let hallados {
            if hallados.isEmpty {
                VStack(alignment: .leading, spacing: Medida.xs) {
                    Text("Nada con «\(texto)»").font(Tipo.renglon()).foregroundStyle(p.texto)
                    Text("Prueba con el nombre del evento, el lugar o la ciudad.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                }
                .padding(.top, Medida.m)
            } else {
                ForEach(hallados) { e in
                    BotonEvento(evento: e) { TarjetaEvento(evento: e) }.padding(.bottom, Medida.m)
                }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity).padding(.top, Medida.xl)
        }
    }

    @ViewBuilder
    private func contenido(destacado: Evento?, resto: [Evento]) -> some View {
        switch modelo.cartelera {
        case .cargando:
            Esqueleto().padding(.horizontal, Medida.margen).padding(.top, Medida.l)
        case let .error(mensaje, sinRed):
            VStack(alignment: .leading, spacing: Medida.m) {
                FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle",
                           titulo: sinRed ? "Sin conexión" : "No cargó la cartelera", detalle: mensaje)
                BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
        case .lista:
            if let destacado {
                TarjetaDestacado(evento: destacado)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.l)
            }
            if !modelo.categorias.isEmpty || !modelo.favoritos.isEmpty {
                ChipsCategoria()
                    .padding(.top, Medida.xl)
            }
            if !modelo.semana.isEmpty, modelo.categoria == "ALL", !modelo.soloGuardados {
                TituloBloque(texto: "Esta semana")
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.m)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: Medida.m) {
                        ForEach(modelo.semana) { e in
                            BotonEvento(evento: e) { TarjetaSemana(evento: e) }
                        }
                    }
                    .scrollTargetLayout()
                    .padding(.vertical, Medida.s)
                }
                .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
                .scrollTargetBehavior(.viewAligned)
            }
            let paraTi = ParaTi.ordenar(
                modelo.cartelera.eventos, host: modelo.cliente.host, guardados: modelo.favoritos,
                comprados: Set(modelo.ordenes.compactMap { o in
                    o.eventoSlug.map { Favoritos.clave(host: o.host, slug: $0) }
                })
            ).filter { $0.id != destacado?.id }
            if paraTi.count >= 2, modelo.categoria == "ALL", !modelo.soloGuardados {
                TituloBloque(texto: "Para ti")
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.m)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: Medida.m) {
                        ForEach(paraTi) { e in
                            BotonEvento(evento: e) { TarjetaSemana(evento: e) }
                        }
                    }
                    .scrollTargetLayout()
                    .padding(.vertical, Medida.s)
                }
                .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
                .scrollTargetBehavior(.viewAligned)
            }
            if destacado == nil && resto.isEmpty {
                VacioCartelera().padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
            } else if !resto.isEmpty {
                TituloBloque(texto: "Próximos")
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.m)
                ForEach(resto) { e in
                    BotonEvento(evento: e) { TarjetaEvento(evento: e) }
                        .padding(.horizontal, Medida.margen).padding(.bottom, Medida.m)
                        .onAppear {
                            if e.id == resto.last?.id { Task { await modelo.cargarMasEventos() } }
                        }
                }
                if modelo.cargandoMas {
                    ProgressView().frame(maxWidth: .infinity).padding(.vertical, Medida.l)
                }
            }
        }
    }
}

private struct CampoBuscar: View {
    @Environment(\.paleta) private var p
    @Binding var texto: String
    @FocusState private var enfocado: Bool

    var body: some View {
        HStack(spacing: Medida.s) {
            Image(systemName: "magnifyingglass").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.apagado)
                .accessibilityHidden(true)
            TextField("", text: $texto, prompt: Text("Evento, lugar o ciudad").foregroundStyle(p.apagado))
                .font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .autocorrectionDisabled().submitLabel(.search).focused($enfocado)
                .accessibilityLabel("Buscar eventos")
            if !texto.isEmpty {
                Button { texto = "" } label: {
                    Image(systemName: "xmark.circle.fill").font(.system(size: 17)).foregroundStyle(p.apagado)
                        .frame(width: 44, height: Medida.toque).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Borrar búsqueda")
            }
        }
        .padding(.leading, Medida.l).padding(.trailing, texto.isEmpty ? Medida.l : Medida.xs)
        .frame(minHeight: Medida.toque)
        .background(p.superficie, in: RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.linea, lineWidth: 1))
        .contentShape(Rectangle())
        .onTapGesture { enfocado = true }
    }
}

/// Toque en una tarjeta → detalle del evento en la pila del Inicio. Toque largo: compartir.
private struct BotonEvento<Contenido: View>: View {
    @Environment(Modelo.self) private var modelo
    let evento: Evento
    @ViewBuilder let contenido: Contenido
    @State private var calendario = false

    var body: some View {
        let host = modelo.cliente.host
        let guardado = modelo.esFavorito(host: host, slug: evento.slug)
        let textoGuardar: String = guardado ? "Quitar de Guardados" : "Guardar"
        let iconoGuardar: String = guardado ? "heart.slash" : "heart"
        let lectura: String = LecturaEvento.texto(evento) + (guardado ? ", guardado" : "")
        Button { modelo.rutas.append(.evento(host: host, slug: evento.slug)) } label: { contenido }
            .buttonStyle(Presionable())
            .contextMenu {
                if let url = URL(string: "https://\(host)/events/\(evento.slug)") {
                    ShareLink(item: url, message: Text(evento.title)) { Label("Compartir", systemImage: "square.and.arrow.up") }
                }
                Button { modelo.alternarFavorito(evento, host: host) } label: {
                    Label(textoGuardar, systemImage: iconoGuardar)
                }
                if evento.startsAt != nil {
                    Button { calendario = true } label: { Label("Agregar al calendario", systemImage: "calendar.badge.plus") }
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(lectura)
            .accessibilityAddTraits(.isButton)
            .accessibilityHint("Abre el detalle del evento")
            .accessibilityAction(named: textoGuardar) { modelo.alternarFavorito(evento, host: host) }
            .overlay(alignment: .topTrailing) {
                BotonCorazon(guardado: guardado, sobreImagen: true) { modelo.alternarFavorito(evento, host: host) }
                    .padding(Medida.xs)
                    .accessibilityHidden(true)
            }
            .sheet(isPresented: $calendario) {
                if let inicio = evento.startsAt, let url = URL(string: "https://\(host)/events/\(evento.slug)") {
                    AgendarEvento(titulo: evento.title, inicio: inicio, enlace: url).ignoresSafeArea()
                }
            }
    }
}

/// «{título}, {fecha}, {sede}, desde {precio}, {estado}» para el lector de pantalla.
enum LecturaEvento {
    static func texto(_ e: Evento) -> String {
        var partes = [e.title]
        if let d = e.startsAt { partes.append(Formato.rangoFechas(d, e.endsAt)) }
        if let v = e.venue?.name { partes.append(v) }
        if let m = e.precioMin { partes.append("desde \(Formato.pesos(m))") }
        if let estado = EstadoPastilla(evento: e) { partes.append(estado.texto) }
        return partes.joined(separator: ", ")
    }
}

/// Marca del cliente en la cartelera: logo (`wordmarkLogoUrl` > `logoUrl`), si no `wordmark`, si no el nombre.
struct EncabezadoCliente: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        let c = modelo.cliente
        HStack(spacing: Medida.s) {
            if let logo = c.logoUrl {
                ImagenCliente(ref: logo, alt: c.nombre, ajuste: .fit)
                    .frame(height: 28).frame(maxWidth: 140, alignment: .leading)
                    // Un logo oscuro en modo oscuro va sobre una placa para no perderse.
                    .padding(p.oscuro ? Medida.xs : 0)
                    .background {
                        if p.oscuro { RoundedRectangle(cornerRadius: 8, style: .continuous).fill(p.superficie2) }
                    }
            } else {
                Text(c.wordmark ?? c.nombre).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .frame(minHeight: 44)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(c.nombre)
        .accessibilityAddTraits(.isHeader)
    }
}

/// Pastilla de venta desde `sale` (el aviso del promotor manda sobre el texto).
struct EstadoPastilla {
    let texto: String
    let tono: Chip.Tono
    let icono: String?

    init?(evento e: Evento) {
        if e.cancelado { self.init("Cancelado", .error, "xmark.circle"); return }
        if e.agotado { self.init("Agotado", .neutro, nil); return }
        let mensaje = e.sale?.message.flatMap { $0.isEmpty ? nil : $0 }
        switch e.sale?.state {
        case "ON_SALE"?:
            if e.ultimos { self.init(mensaje ?? "Últimos boletos", .aviso, "flame") } else { self.init(mensaje ?? "A la venta", .exito, nil) }
        case "PRESALE"?: self.init(mensaje ?? "Preventa", .neutro, "sparkles")
        case "ANNOUNCED"?: self.init(mensaje ?? "Muy pronto", .neutro, "clock")
        case "PAUSED"?: self.init(mensaje ?? "Venta en pausa", .aviso, "pause.circle")
        case "CLOSED"?: self.init(mensaje ?? "Venta cerrada", .neutro, nil)
        case "CANCELLED"?: self.init(mensaje ?? "Cancelado", .error, "xmark.circle")
        default: return nil
        }
    }

    private init(_ texto: String, _ tono: Chip.Tono, _ icono: String?) {
        self.texto = texto
        self.tono = tono
        self.icono = icono
    }

    var chip: Chip { Chip(texto: texto, icono: icono, tono: tono) }
}

/// Destacado: cartel grande del evento principal con fecha mono, precio «Desde» y la pastilla de venta.
private struct TarjetaDestacado: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento

    var body: some View {
        BotonEvento(evento: evento) {
            VStack(alignment: .leading, spacing: 0) {
                PortadaCliente(ref: evento.imagenRef(host: modelo.cliente.host), alto: 200, velo: false)
                HStack(alignment: .bottom, spacing: Medida.m) {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text(evento.title).font(Tipo.heroe(26)).tracking(Tipo.apretado(26)).foregroundStyle(p.texto)
                            .lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.leading)
                        if let d = evento.startsAt {
                            Text(Formato.rangoFechas(d, evento.endsAt)).font(Tipo.dato(14, relativeTo: .subheadline)).foregroundStyle(p.texto)
                        }
                        if let m = evento.precioMin {
                            Text("Desde \(Formato.pesos(m))").font(Tipo.secundario()).foregroundStyle(p.apagado)
                        }
                    }
                    Spacer(minLength: Medida.s)
                    EstadoPastilla(evento: evento)?.chip
                }
                .padding(Medida.l)
                .background(p.superficie)
            }
            .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
            .shadow(color: .black.opacity(p.oscuro ? 0 : 0.12), radius: 16, y: 8)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        }
    }
}

/// «Esta semana»: tarjeta vertical 200 de ancho.
private struct TarjetaSemana: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(width: 200, height: 130)
                .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.cliente.host)) }
                .clipped()
            VStack(alignment: .leading, spacing: Medida.xs) {
                if let d = evento.startsAt {
                    Text(Formato.diaCorto(d)).font(Tipo.dato(13, relativeTo: .caption)).foregroundStyle(p.apagado)
                }
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto)
                    .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
            }
            .padding(Medida.m)
        }
        .frame(width: 200, alignment: .leading)
        .tarjeta()
    }
}

/// «Próximos»: cartel 72×96, título en 2 líneas, «vie 16 may · Auditorio», «Desde $450» y la pastilla de venta.
private struct TarjetaEvento: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let evento: Evento

    var body: some View {
        HStack(alignment: .top, spacing: Medida.m) {
            if !letra.isAccessibilitySize {
                Color.clear.frame(width: 72, height: 96)
                    .overlay { ImagenCliente(ref: evento.imagenRef(host: modelo.cliente.host)) }
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
            }
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text(evento.title).font(Tipo.renglon()).foregroundStyle(p.texto).lineLimit(2).multilineTextAlignment(.leading)
                    .padding(.trailing, Medida.toque - Medida.s)
                Text(linea).font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado).lineLimit(2)
                HStack(spacing: Medida.s) {
                    if let m = evento.precioMin {
                        Text("Desde \(Formato.pesos(m))").font(Tipo.secundario()).foregroundStyle(p.texto)
                    }
                    Spacer(minLength: 0)
                    EstadoPastilla(evento: evento)?.chip
                }
                .padding(.top, Medida.xs)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(Medida.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta()
    }

    private var linea: String {
        [evento.startsAt.map(Formato.diaCorto), evento.venue?.name].compactMap { $0 }.joined(separator: " · ")
    }
}

/// Chips de categoría desde `/discovery/facets` (solo las que tienen eventos, «Todo» primero).
private struct ChipsCategoria: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Medida.s) {
                chip("ALL", "Todo")
                if !modelo.favoritos.isEmpty {
                    let activa = modelo.soloGuardados
                    Button { modelo.soloGuardados.toggle() } label: {
                        Label("Guardados", systemImage: Self.iconoGuardados(activa))
                            .font(activa ? Tipo.renglon() : Tipo.fila())
                            .foregroundStyle(activa ? p.superficie : p.texto)
                            .padding(.horizontal, Medida.l)
                            .frame(minHeight: 44)
                            .background(Capsule().fill(activa ? p.texto : p.superficie2))
                            .contentShape(Capsule())
                    }
                    .buttonStyle(Presionable())
                    .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
                }
                ForEach(modelo.categorias, id: \.key) { c in chip(c.key, Self.nombre(c.key)) }
            }
        }
        .contentMargins(.horizontal, Medida.margen, for: .scrollContent)
        .sensoryFeedback(.selection, trigger: modelo.categoria)
    }

    private func chip(_ clave: String, _ texto: String) -> some View {
        let activa = modelo.categoria == clave && !modelo.soloGuardados
        return Button {
            modelo.soloGuardados = false
            Task { await modelo.filtrar(clave) }
        } label: {
            Text(texto).font(activa ? Tipo.renglon() : Tipo.fila())
                .foregroundStyle(activa ? p.superficie : p.texto)
                .padding(.horizontal, Medida.l)
                .frame(minHeight: 44)
                .background(Capsule().fill(activa ? p.texto : p.superficie2))
                .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
        .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
    }

    static func iconoGuardados(_ activa: Bool) -> String { activa ? "heart.fill" : "heart" }

    /// Categorías en español de México.
    static func nombre(_ clave: String) -> String {
        switch clave {
        case "MUSIC": "Conciertos"
        case "SPORTS": "Deportes"
        case "THEATER": "Teatro"
        case "COMEDY": "Comedia"
        case "STANDUP": "Stand-up"
        case "CONFERENCE": "Conferencias"
        case "WORKSHOP": "Talleres"
        case "FESTIVAL": "Festivales"
        case "FAMILY": "Familiar"
        case "CINEMA": "Cine"
        default: "Más"
        }
    }
}

/// Esqueleto de 3 tarjetas mientras carga (nunca pantalla en blanco).
private struct Esqueleto: View {
    @Environment(\.paleta) private var p
    var body: some View {
        VStack(spacing: Medida.m) {
            RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(p.superficie2).frame(height: 320)
            ForEach(0..<2, id: \.self) { _ in
                RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).fill(p.superficie2).frame(height: 120)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Cargando eventos")
    }
}

private struct VacioCartelera: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    var body: some View {
        VStack(spacing: Medida.s) {
            Image(systemName: "ticket").font(.system(size: 28, weight: .semibold)).foregroundStyle(p.texto)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text("\(modelo.cliente.nombre) aún no tiene eventos a la venta.").font(Tipo.renglon()).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.s)
            Text("Desliza hacia abajo para revisar de nuevo.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }
}

/// Corazón de «Guardar» (ronda 9, Ola 2 §2.6): sobre el cartel, en un círculo claro para leerse en cualquier foto.
/// El corazón lleno va en tinta, no en el acento (el acento es solo del primario).
struct BotonCorazon: View {
    @Environment(\.paleta) private var p
    let guardado: Bool
    var sobreImagen = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) {
            Image(systemName: guardado ? "heart.fill" : "heart")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(p.texto)
                .frame(width: 34, height: 34)
                .background(Circle().fill(sobreImagen ? p.superficie.opacity(0.92) : p.superficie2))
                .frame(width: Medida.toque, height: Medida.toque)
                .contentShape(Circle())
                .contentTransition(.symbolEffect(.replace))
        }
        .buttonStyle(Presionable())
        .sensoryFeedback(.selection, trigger: guardado)
        .accessibilityLabel(lectura)
    }

    private var lectura: String { guardado ? "Quitar de Guardados" : "Guardar evento" }
}
