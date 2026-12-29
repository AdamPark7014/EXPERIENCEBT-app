import Foundation
import SwiftUI

/// Cartelera del cliente (`GET /discovery/events`), con copia sin red.
enum EstadoCartelera {
    case cargando
    /// `sinRed`: es la copia guardada (franja «Sin conexión · Actualizado hace 2 h»).
    case lista([Evento], sinRed: Bool, actualizada: Date?)
    case error(String, sinRed: Bool)

    var eventos: [Evento] { if case let .lista(e, _, _) = self { return e }; return [] }
}

/// Cómo se presenta un evento en Inicio, Comprar, Info y la cartera: el editorial de la build (la Feria) o, para
/// cualquier otro cliente, sus datos reales (discovery + `facts`) y su ficha IA.
struct Presentacion {
    var nombre: String
    var edicion: String?
    var lema: String?
    var fechas: String?
    var lugarCorto: String?
    var sede: String?
    var direccion: String?
    var mapsQuery: String?
    /// Imagen del héroe y del pase: nombre del catálogo de la app o URL.
    var portada: String?
    var apertura: Date?
    var aperturaTexto: String?
    var ventaCerradaTexto: String
    var avisoExclusividad: String
    var beneficios: [String]
    var etiquetaOferta: String
    var preguntas: [PaginaIA.Pregunta]
    var filasHorario: [Editorial.FilaDato]
    var diaTitulo: String
    var vivenciasTitulo: String?
    var vivencias: [Editorial.Vivencia]
    var atraccionesTitulo: String?
    var atracciones: [Editorial.Atraccion]

    /// «Feria de Puebla 2027»: nombre y edición en un solo bloque.
    var titulo: String { [nombre, edicion].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ") }

    /// Apple Mapas con la búsqueda de la sede.
    var mapa: URL? {
        let q = mapsQuery ?? [sede, direccion].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        guard !q.isEmpty, let c = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        return URL(string: "maps://?q=\(c)")
    }
}

extension Modelo {
    // MARK: Marca

    /// Tokens de la marca para la paleta (`nil` = canon tal cual: la Feria con su rosa mexicano).
    func tokens(oscuro: Bool) -> MarcaCliente.Tokens? { tokens(de: cliente, oscuro: oscuro) }

    private func tokens(de cliente: ConfigCliente, oscuro: Bool) -> MarcaCliente.Tokens? {
        let build = cliente.build
        if build?.acento == "canon" { return nil }
        if let f = build?.marcaFija { return MarcaCliente.fijo(oscuro ? f.oscuro : f.claro, oscuro: oscuro) }
        if let m = cliente.marca {
            return MarcaCliente.tokens(primario: m.primario, secundario: m.secundario, acento: m.acento, oscuro: oscuro)
        }
        return MarcaCliente.neutro(oscuro: oscuro)
    }

    /// La paleta del casco: la de ExperienceBT o la del cliente de la app.
    func paleta(oscuro: Bool) -> Paleta {
        let base = oscuro ? Paleta.oscura : Paleta.clara
        return plataforma ? base.dePlataforma() : base.conMarca(tokens(oscuro: oscuro))
    }

    /// Dentro de un evento manda el color de su cliente. Si aún no tiene marca, el de ExperienceBT.
    func paleta(de host: String?, oscuro: Bool) -> Paleta {
        guard plataforma, let host else { return paleta(oscuro: oscuro) }
        let c = clienteDe(host)
        if esPlataforma(c) || (c.marca == nil && c.build?.acento == nil && c.build?.marcaFija == nil) { return paleta(oscuro: oscuro) }
        return (oscuro ? Paleta.oscura : Paleta.clara).conMarca(tokens(de: c, oscuro: oscuro))
    }

    /// La paleta de «negro de sala» de un boleto, con el acento de su cliente.
    func paletaBoleto(_ orden: OrdenGuardada?) -> Paleta { paleta(de: orden?.host, oscuro: true) }

    /// Colores que viajan con una orden para pintar su pase sin red (solo clientes con marca propia).
    func marcaGuardada(_ host: String) -> MarcaGuardada? {
        guard plataforma || host.caseInsensitiveCompare(cliente.host) == .orderedSame else { return nil }
        let c = clienteDe(host)
        guard c.build?.acento != "canon", let m = c.marca else { return nil }
        return MarcaGuardada(primario: m.primario, secundario: m.secundario, acento: m.acento)
    }

    /// Superficie fuerte del cliente (héroe sin foto, cabecera del pase sin imagen).
    var profundo: Color { profundo(de: cliente) }

    func profundo(de cliente: ConfigCliente) -> Color {
        if let m = cliente.marca, cliente.build?.acento != "canon" {
            return Color(hexTexto: MarcaCliente.tokens(primario: m.primario, secundario: m.secundario, acento: m.acento, oscuro: false).profundo)
        }
        return Color(hex: 0x15181D)
    }

    // MARK: Presentación

    /// El evento principal del cliente (Inicio en modo evento, Info, cartera).
    var presentacion: Presentacion {
        let principal = carga.evento.flatMap { esElPrincipal($0.slug, host: hostCompra) ? $0 : nil }
        return presentar(principal, esPrincipal: true)
    }

    /// El evento que está en compra (puede ser otro que el principal, desde la cartelera).
    var presentacionCompra: Presentacion {
        guard let e = carga.evento else { return presentacion }
        let esPrincipal = esElPrincipal(e.slug, host: hostCompra)
        return presentar(e, esPrincipal: esPrincipal)
    }

    /// La portada es una fotografía (de la ficha o de la app): aguanta recorte y texto encima. Un cartel con letras, no.
    func esFoto(_ ref: String?) -> Bool {
        guard let ref, !ref.isEmpty else { return false }
        let e = EncuadreImagen.leer(ref)
        if e.conocido { return e.tipo == .foto }
        if !ref.hasPrefix("https://") { return true }
        return cliente.fotos.contains(e.src)
    }

    var nombreEventoEnCompra: String { presentacionCompra.titulo }

    func presentar(_ evento: Evento?, esPrincipal: Bool) -> Presentacion {
        let pagina = esPrincipal ? cliente.pagina : nil
        let hechos = esPrincipal ? cliente.hechos : nil
        let preguntasPagina = pagina?.preguntas ?? []
        let beneficiosPagina = pagina?.beneficios ?? []
        let sale = evento?.sale

        if esPrincipal, let ed = cliente.editorial {
            return Presentacion(
                nombre: ed.nombre, edicion: ed.edicion, lema: ed.lema, fechas: ed.fechas, lugarCorto: ed.lugarCorto,
                sede: ed.sede, direccion: ed.direccion, mapsQuery: ed.mapsQuery, portada: ed.portada,
                apertura: JsonApi.fecha(ed.aperturaPorOmision), aperturaTexto: ed.aperturaTexto,
                ventaCerradaTexto: sale?.message ?? ed.ventaCerradaTexto ?? Self.textoVentaCerrada,
                avisoExclusividad: ed.avisoExclusividad ?? avisoExclusividad,
                beneficios: beneficiosPagina.isEmpty ? (ed.beneficios ?? []) : beneficiosPagina,
                etiquetaOferta: ed.etiquetaOferta ?? "Acceso general",
                preguntas: preguntasPagina.isEmpty ? (ed.preguntas ?? []) : preguntasPagina,
                filasHorario: ed.filasHorario ?? [], diaTitulo: ed.diaTitulo ?? "Para el día del evento",
                vivenciasTitulo: ed.vivenciasTitulo, vivencias: ed.vivencias ?? [],
                atraccionesTitulo: ed.atraccionesTitulo, atracciones: ed.atracciones ?? []
            )
        }

        let inicia = evento?.startsAt ?? hechos?.inicia
        let termina = evento?.endsAt ?? hechos?.termina
        let sedeNombre = evento?.venue?.name ?? hechos?.venue?.name
        let ciudad = evento?.venue?.city ?? hechos?.venue?.city
        let direccion = evento?.venue?.address ?? hechos?.venue?.address
        let zona = evento?.timezone ?? hechos?.timezone
        let fechas = inicia.map { Formato.rangoFechas($0, termina, en: zona) }
        var filas: [Editorial.FilaDato] = []
        if let inicia {
            filas.append(.init(icono: "calendar", titulo: "Fecha", valor: Formato.rangoFechas(inicia, termina, en: zona)))
            filas.append(.init(icono: "clock", titulo: "Hora", valor: Formato.horaSede(inicia, en: zona)))
        }
        if let puertas = evento?.doorsAt { filas.append(.init(icono: "clock", titulo: "Puertas", valor: Formato.horaSede(puertas, en: zona))) }
        return Presentacion(
            nombre: evento?.title ?? hechos?.eventName ?? cliente.nombre, edicion: nil,
            lema: pagina?.hero?.intro, fechas: fechas, lugarCorto: ciudad ?? sedeNombre,
            sede: sedeNombre, direccion: [direccion, ciudad].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "),
            mapsQuery: nil,
            portada: evento?.imagenRef(host: hostCompra) ?? (esPrincipal ? cliente.portadaUrl : nil),
            apertura: evento?.salesStartAt ?? sale?.nextChangeAt ?? sale?.countdownTo,
            aperturaTexto: nil,
            ventaCerradaTexto: sale?.message ?? Self.textoVentaCerrada,
            avisoExclusividad: avisoExclusividad,
            beneficios: beneficiosPagina, etiquetaOferta: "Boleto",
            preguntas: preguntasPagina, filasHorario: filas, diaTitulo: "Para el día del evento",
            vivenciasTitulo: nil, vivencias: [], atraccionesTitulo: nil, atracciones: []
        )
    }

    static let textoVentaCerrada = "Te avisamos en cuanto abra la venta; tu QR llega al instante."
    private var avisoExclusividad: String {
        "Compra solo aquí o en los canales oficiales de \(cliente.nombre). Cada QR entra una sola vez."
    }

    /// Cartel para guardar con la orden: el editorial de la build (catálogo de la app) o la imagen del evento.
    func imagenEvento(_ evento: Evento, host: String) -> String? {
        if let ed = clienteDe(host).editorial, ed.slug == evento.slug {
            return ed.portada
        }
        return evento.imagenRef(host: host)
    }

    /// Cartel del pase de una orden (las órdenes de antes de la ronda 9 no lo guardaban: el del editorial de su host).
    func imagenPase(_ orden: OrdenGuardada) -> String? {
        if let i = orden.imagen { return i }
        let suyo = clienteDe(orden.host)
        if orden.marca == nil, orden.eventoSlug == nil || orden.eventoSlug == suyo.slugPrincipal, let i = suyo.editorial?.portada ?? suyo.portadaUrl {
            return i
        }
        return eventoConocido(orden.eventoSlug, host: orden.host)?.imagenRef(host: orden.host)
    }

    /// «22 abr – 9 may 2027»: el editorial de la Feria o las fechas reales de la orden.
    func fechas(de orden: OrdenGuardada) -> String? {
        if !orden.cambioDeFecha, let ed = clienteDe(orden.host).editorial,
           orden.eventoSlug == nil || orden.eventoSlug == ed.slug {
            return ed.fechas
        }
        return orden.iniciaEvento.map { Formato.rangoFechas($0, orden.terminaEvento, en: orden.zonaEvento) }
    }

    // MARK: Cliente

    /// Marca y ficha del host (cache → API). `forzar`: aunque la copia esté vigente (jalar para actualizar).
    func refrescarCliente(forzar: Bool) async {
        if demoCliente || refrescandoCliente || plataforma { return }
        guard forzar || RepositorioCliente.vencida(cliente) else { return }
        refrescandoCliente = true
        defer { refrescandoCliente = false }
        guard let nueva = try? await RepositorioCliente.refrescar(cliente) else { return }
        cliente = nueva
        if let forzado = nueva.inicioForzado, let modo = ModoInicio(rawValue: forzado) { cambiarModo(modo) }
    }

    private func cambiarModo(_ modo: ModoInicio) {
        guard modo != modoInicio else { return }
        modoInicio = modo
        UserDefaults.standard.set(modo.rawValue, forKey: "inicio.\(cliente.host)")
        if modo == .cartelera, pestana == .comprar { pestana = .inicio }
    }

    // MARK: Cartelera

    private static let pagina = 40

    private func rutaEventos(cursor: String? = nil) -> String {
        var q = ["limit=\(Self.pagina)"]
        if let cursor { q.append("cursor=\(Api.consulta(cursor))") }
        if categoria != "ALL" { q.append("category=\(Api.consulta(categoria))") }
        return (plataforma ? "/marketplace/events?" : "/discovery/events?") + q.joined(separator: "&")
    }

    /// Filas sueltas: una fila rota no se lleva la cartelera.
    private static func decodificarEventos(_ datos: Data) throws -> [Evento] {
        try JsonApi.decodificador.decode([Suave<Evento>].self, from: datos).compactMap(\.wrappedValue)
    }

    private var archivoCartelera: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("clientes", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("\(hostCasa.lowercased()).eventos.json")
    }

    /// Primera página de la cartelera. Decide «evento único o cartelera»: la bandera `app.inicio` (o la build) manda;
    /// sin bandera, 1 evento → Inicio del evento; 2 o más → cartelera.
    func cargarCartelera() async {
        if demoCliente { return }
        let forzado: ModoInicio? = plataforma ? .cartelera : cliente.inicioForzado.flatMap(ModoInicio.init(rawValue:))
        if forzado == .evento {
            cambiarModo(.evento)
            return
        }
        let api = self.apiDe(hostCasa)
        // La copia de la visita anterior se pinta al instante; la red la cambia por detrás.
        if categoria == "ALL", cartelera.eventos.isEmpty, let copia = copiaCartelera() {
            cambiarModo(forzado ?? (copia.eventos.count >= 2 ? .cartelera : .evento))
            cartelera = .lista(copia.eventos, sinRed: false, actualizada: copia.fecha)
            if plataforma { categorias = Self.facetas(copia.eventos) }
        }
        do {
            let datos = try await api.crudo(rutaEventos())
            let lista = try Self.decodificarEventos(datos)
            if categoria == "ALL" {
                try? datos.write(to: archivoCartelera, options: [.atomic])
                cambiarModo(forzado ?? (lista.count >= 2 ? .cartelera : .evento))
            }
            cartelera = .lista(lista, sinRed: false, actualizada: .now)
            hayMasEventos = lista.count >= Self.pagina
            vigilarCartelera()
            if plataforma {
                categorias = Self.facetas(lista)
                semana = (try? await api.eventos(limite: 12, cuando: "WEEK", general: true)) ?? []
                return
            }
            if modoInicio == .cartelera, categoria == "ALL" {
                async let f = api.facetas()
                async let w = api.eventos(limite: 12, cuando: "WEEK")
                categorias = ((try? await f)?.categories ?? []).filter { ($0.count ?? 1) > 0 && $0.key != "ALL" }
                semana = (try? await w) ?? []
            }
        } catch {
            if categoria == "ALL", let copia = copiaCartelera() {
                cartelera = .lista(copia.eventos, sinRed: true, actualizada: copia.fecha)
                if plataforma { categorias = Self.facetas(copia.eventos) }
            } else if cartelera.eventos.isEmpty {
                cartelera = .error((plataforma ? "No pudimos cargar los eventos." : "No pudimos cargar los eventos de \(cliente.nombre).") + " Revisa tu conexión.", sinRed: Self.esSinRed(error))
            }
        }
    }

    private func copiaCartelera() -> (eventos: [Evento], fecha: Date?)? {
        guard let datos = try? Data(contentsOf: archivoCartelera), let copia = try? Self.decodificarEventos(datos), !copia.isEmpty else { return nil }
        return (copia, (try? archivoCartelera.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate)
    }

    /// «Próximos» paginada: `cursor = última.id` mientras lleguen páginas llenas.
    func cargarMasEventos() async {
        guard hayMasEventos, !cargandoMas, !demoCliente, let ultimo = cartelera.eventos.last else { return }
        cargandoMas = true
        defer { cargandoMas = false }
        guard let datos = try? await apiDe(hostCasa).crudo(rutaEventos(cursor: ultimo.id)),
              let mas = try? Self.decodificarEventos(datos) else { return }
        let vistos = Set(cartelera.eventos.map(\.id))
        cartelera = .lista(cartelera.eventos + mas.filter { !vistos.contains($0.id) }, sinRed: false, actualizada: .now)
        hayMasEventos = mas.count >= Self.pagina
        if plataforma { categorias = Self.facetas(cartelera.eventos) }
    }

    /// Busca por título, lugar, ciudad o género en toda la cartelera del cliente, no solo en lo ya cargado.
    func buscarEventos(_ texto: String) async throws -> [Evento] {
        #if DEBUG
        if demoCliente {
            return (plataforma ? cartelera.eventos : ClienteDemo.eventos(host: cliente.host)).filter {
                ($0.title + " " + ($0.venue?.name ?? "")).localizedStandardContains(texto)
            }
        }
        #endif
        return try await apiDe(hostCasa).eventos(limite: 40, busca: texto, general: plataforma)
    }

    /// Chip de categoría: vuelve a pedir la cartelera con ese filtro (sin cambiar el modo del Inicio).
    func filtrar(_ categoria: String) async {
        guard categoria != self.categoria else { return }
        self.categoria = categoria
        #if DEBUG
        if demoCliente {
            cartelera = .lista(ClienteDemo.eventos(host: cliente.host).filter { categoria == "ALL" || $0.category == categoria },
                               sinRed: false, actualizada: .now)
            return
        }
        #endif
        cartelera = .cargando
        await cargarCartelera()
    }

    /// Detalle de un evento por su host (o el de muestra en capturas).
    func detalleEvento(host: String, slug: String) async throws -> Evento {
        #if DEBUG
        if demoCliente, plataforma, let e = carga.evento, e.slug == slug, hostCompra == host { return e }
        if demoCliente, plataforma { return PlataformaDemo.evento(host: host, slug: slug) }
        if demoCliente, let e = ClienteDemo.eventos(host: host).first(where: { $0.slug == slug }) { return e }
        #endif
        let clave = Favoritos.clave(host: host, slug: slug)
        // Si ya se pidió al tocar la tarjeta, se espera esa misma respuesta.
        let pedido: Task<Evento, Error>
        if let enCamino = pidiendoDetalle[clave] {
            pedido = enCamino
        } else {
            let api = apiDe(host)
            pedido = Task { try await api.cargarEvento(slug) }
            pidiendoDetalle[clave] = pedido
        }
        defer { pidiendoDetalle[clave] = nil }
        let e = try await pedido.value
        detalles[clave] = e
        return e
    }

    /// App de un solo evento: la pestaña Comprar es de su evento aunque se haya abierto otro por un enlace.
    func volverAlPrincipal() async {
        guard modoInicio == .evento, !plataforma, !demoCliente, let slug = cliente.slugPrincipal, let actual = carga.evento, actual.slug != slug else { return }
        guard let e = try? await detalleEvento(host: cliente.host, slug: slug) else { return }
        await prepararCompra(e, host: cliente.host)
    }

    /// Lo que ya se sabe de un evento, sin red: su detalle de antes o su fila de la cartelera (sin boletos).
    func detalleGuardado(host: String, slug: String) -> Evento? {
        detalles[Favoritos.clave(host: host, slug: slug)] ?? eventoConocido(slug, host: host)
    }

    /// Al poner el dedo en una tarjeta: su detalle y su foto grande salen antes de que la pantalla abra.
    func adelantarDetalle(host: String, slug: String) {
        let clave = Favoritos.clave(host: host, slug: slug)
        guard !demoCliente, detalles[clave] == nil, pidiendoDetalle[clave] == nil else { return }
        let api = apiDe(host)
        let pedido = Task { try await api.cargarEvento(slug) }
        pidiendoDetalle[clave] = pedido
        Task {
            if let e = try? await pedido.value { detalles[clave] = e }
            pidiendoDetalle[clave] = nil
        }
        if let ref = eventoConocido(slug, host: host)?.imagenRef(host: host), let url = URL(string: EncuadreImagen.leer(ref).src), url.scheme == "https" {
            Task { _ = await Imagenes.datos(url) }
        }
    }

    /// Abre un enlace de evento (`/events/{slug}`): el principal en modo evento va al Inicio; otro, a su detalle.
    func abrirEvento(host: String, slug: String) {
        boletoAbierto = nil
        if plataforma {
            // Encima de la pestaña donde se estaba: «Atrás» regresa ahí.
            rutas = [.evento(host: host.lowercased(), slug: slug)]
            return
        }
        pestana = .inicio
        if modoInicio == .evento, host.caseInsensitiveCompare(cliente.host) == .orderedSame, slug == cliente.slugPrincipal {
            rutas = []
            return
        }
        rutas = [.evento(host: host, slug: slug)]
    }

    #if DEBUG
    static var pagoDemo: ConfigPago? {
        try? JsonApi.decodificador.decode(ConfigPago.self, from: Data(#"{"gateway":"CENTUMPAY","onlineSales":true}"#.utf8))
    }

    /// `-cliente demo [-marca amarilla|negra|roja]`, `-inicio cartelera` y `-evento <slug>`: marca, ficha IA y
    /// eventos de muestra, sin red y sin escribir nada al disco.
    func prepararClienteDemo(_ d: UserDefaults) {
        let conCliente = d.string(forKey: "cliente") == "demo"
        let conCartelera = d.string(forKey: "inicio") == "cartelera"
        guard conCliente || conCartelera else { return }
        demoCliente = true
        escribirCartera = false
        if conCliente {
            cliente = ClienteDemo.config(marca: d.string(forKey: "marca"))
            hostCompra = cliente.host
        }
        let eventos = ClienteDemo.eventos(host: cliente.host)
        if conCartelera {
            modoInicio = .cartelera
            cartelera = .lista(eventos, sinRed: false, actualizada: .now)
            semana = Array(eventos.prefix(3))
            categorias = ClienteDemo.categorias
        } else {
            modoInicio = .evento
            cartelera = .lista(Array(eventos.prefix(1)), sinRed: false, actualizada: .now)
        }
        if let principal = eventos.first(where: { $0.slug == cliente.slugPrincipal }) ?? eventos.first {
            carga = .listo(principal, Self.pagoDemo)
        }
        if conCliente { ordenes.insert(ClienteDemo.orden(host: cliente.host, marca: marcaGuardada(cliente.host)), at: 0) }
        if let slug = d.string(forKey: "evento") { rutas = [.evento(host: cliente.host, slug: slug)] }
        let pantalla = d.string(forKey: "pantalla") ?? ""
        if ["comprar-evento", "comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar"].contains(pantalla) {
            // La compra es del evento pedido (como `prepararCompra`), no del principal: si no, la muestra salía sin mapa.
            if let slug = d.string(forKey: "evento"), let e = eventos.first(where: { $0.slug == slug }) {
                carga = .listo(e, Self.pagoDemo)
            }
            // Sin mapa los boletos se eligen en el evento.
            if carga.evento?.porMapa == true { rutas.append(.comprar) }
        }
    }
    #endif
}
