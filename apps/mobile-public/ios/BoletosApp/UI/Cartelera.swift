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
                    FranjaBoleto(orden: acceso)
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
                ListaCartelera(eventos: hallados)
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
                Destacados(eventos: [destacado]).padding(.top, Medida.l)
            }
            if !modelo.categorias.isEmpty || !modelo.favoritos.isEmpty {
                ChipsCategoria()
                    .padding(.top, Medida.xl)
            }
            if !modelo.semana.isEmpty, modelo.categoria == "ALL", !modelo.soloGuardados {
                EncabezadoCarril(titulo: "Esta semana").padding(.top, Medida.l)
                Carril(eventos: modelo.semana)
            }
            let paraTi = ParaTi.ordenar(
                modelo.cartelera.eventos, host: modelo.cliente.host, guardados: modelo.favoritos,
                comprados: Set(modelo.ordenes.compactMap { o in
                    o.eventoSlug.map { Favoritos.clave(host: o.host, slug: $0) }
                })
            ).filter { $0.id != destacado?.id }
            if paraTi.count >= 2, modelo.categoria == "ALL", !modelo.soloGuardados {
                EncabezadoCarril(titulo: "Para ti").padding(.top, Medida.l)
                Carril(eventos: paraTi)
            }
            if destacado == nil && resto.isEmpty {
                VacioCartelera().padding(.horizontal, Medida.margen).padding(.top, Medida.xl)
            } else if !resto.isEmpty {
                EncabezadoCarril(titulo: "Próximos").padding(.top, Medida.l)
                ListaCartelera(eventos: resto).padding(.horizontal, Medida.margen)
                // La página siguiente se pide al llegar al final.
                if modelo.hayMasEventos {
                    ProgressView().frame(maxWidth: .infinity).padding(.vertical, Medida.l)
                        .task(id: modelo.cartelera.eventos.count) { await modelo.cargarMasEventos() }
                }
            }
        }
    }
}

struct CampoBuscar: View {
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

/// «{título}, {fecha}, {sede}, desde {precio}, {estado}» para el lector de pantalla.
enum LecturaEvento {
    static func texto(_ e: Evento) -> String {
        var partes = [e.title]
        if let d = e.startsAt { partes.append(Formato.rangoFechas(d, e.endsAt, en: e.timezone)) }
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
                // Un logo oscuro en modo oscuro va sobre una placa a su medida para no perderse.
                ImagenCliente(ref: logo, alt: c.nombre, ajuste: .fit, logo: true)
                    .frame(height: p.oscuro ? 36 : 28)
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
        case "ANNOUNCED"?: self.init(mensaje ?? e.apertura.map { "Venta el \(Formato.diaMes($0, en: e.timezone))" } ?? "Muy pronto", .neutro, "clock")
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

/// Chips de categoría desde `/discovery/facets` (solo las que tienen eventos, «Todo» primero).
struct ChipsCategoria: View {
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
                            .foregroundStyle(activa ? p.fondo : p.texto)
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
                .foregroundStyle(activa ? p.fondo : p.texto)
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
