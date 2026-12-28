import CoreLocation
import Foundation

/// Lo que enseña «Tu día»: el evento que toca, con su sede, sus horas y lo que la ficha publicó para llegar y entrar.
/// Todo sale de la API o del editorial de la build; lo que no existe se queda en `nil` o vacío y no se pinta.
struct DiaEvento {
    /// Un momento del día: «19:30 · Puertas · Coctel de bienvenida».
    struct Momento: Equatable {
        let hora: String
        let titulo: String
        let detalle: String?
    }

    /// Un dato con su explicación (transporte, servicio o pregunta).
    struct Punto: Equatable {
        let titulo: String
        let detalle: String?
    }

    var pr: Presentacion
    var inicia: Date?
    var termina: Date?
    var puertas: Date?
    var zona: String? = nil
    var cancelado = false
    var punto: CLLocationCoordinate2D?
    var info: PaginaIA.Info?

    /// Feria o festival de varios días: no hay un solo horario, se enseñan las fechas.
    var variosDias: Bool {
        guard let inicia, let termina, termina > inicia else { return false }
        return Falta.variosDias(inicia, termina, en: zona)
    }

    /// «Noche de Rock · sáb 20 mar» o, si dura varios días, su rango.
    var subtitulo: String {
        var cuando = pr.fechas
        if !variosDias, let inicia { cuando = Formato.diaCorto(inicia, en: zona) }
        return [pr.titulo, cuando].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var cuenta: String? { cancelado ? "Cancelado" : CarteraTiempo.etiqueta(inicio: inicia, fin: termina, en: zona) }

    // MARK: Las horas

    /// El programa de la ficha, completado con las puertas y el cierre reales si no los menciona. Sin ficha: puertas,
    /// inicio y cierre. En eventos de varios días solo cuenta el programa.
    var momentos: [Momento] {
        var r = (info?.program ?? []).map { Momento(hora: $0.time ?? "", titulo: $0.title, detalle: Self.limpio($0.detail)) }
        guard !variosDias else { return r }
        if r.isEmpty, let inicia {
            r.append(Momento(hora: Formato.horaSede(inicia, en: zona), titulo: "Empieza", detalle: Self.limpio(pr.sede)))
        }
        guard !r.isEmpty else { return r }
        if let puertas, let inicia, puertas < inicia, !r.contains(where: { Self.habla($0.titulo, ["puerta", "acceso"]) }) {
            r.insert(Momento(hora: Formato.horaSede(puertas, en: zona), titulo: "Abren puertas", detalle: nil), at: 0)
        }
        if let termina, let inicia, termina > inicia, !r.contains(where: { Self.habla($0.titulo, ["cierre", "fin de", "termina", "salida"]) }) {
            r.append(Momento(hora: Formato.horaSede(termina, en: zona), titulo: "Cierre", detalle: nil))
        }
        return r
    }

    /// El momento que sigue: el día del evento, el primero que aún no pasa; antes, el primero.
    func siguiente(_ lista: [Momento], ahora: Date = .now) -> Int {
        guard let inicia, Falta.dias(inicia, desde: ahora, en: zona) == 0, let ya = Self.minutos(Formato.horaSede(ahora, en: zona)) else { return 0 }
        return lista.firstIndex { m in Self.minutos(m.hora).map { $0 > ya } ?? false } ?? max(0, lista.count - 1)
    }

    /// Minutos de «19:30»; antes de las 6 cuenta como la madrugada de esa misma noche.
    private static func minutos(_ hora: String) -> Int? {
        let partes = hora.split(separator: ":").compactMap { Int($0) }
        guard partes.count == 2, (0..<24).contains(partes[0]), (0..<60).contains(partes[1]) else { return nil }
        return (partes[0] < 6 ? partes[0] + 24 : partes[0]) * 60 + partes[1]
    }

    // MARK: Llegar, estacionar, comer y acceso

    private static let deEstacionar = ["estaciona", "parking", "valet"]
    private static let deComer = ["comida", "comer", "aliment", "bebida", "gastron", "restaurant", "cocina", "cociner", "antoj", "coctel"]
    private static let deAcceso = ["accesib", "silla de ruedas", "discapaci", "rampa", "movilidad reducida"]

    private var transporte: [Punto] { (info?.transport ?? []).map { Punto(titulo: $0.title, detalle: Self.limpio($0.detail)) } }
    private var servicios: [Punto] { (info?.services ?? []).map { Punto(titulo: $0.title, detalle: Self.limpio($0.detail)) } }
    private var preguntas: [Punto] { pr.preguntas.map { Punto(titulo: $0.q, detalle: $0.a) } }

    var llegar: [Punto] { transporte.filter { !Self.trata($0, Self.deEstacionar) } }
    var estacionar: [Punto] { juntar(transporte + servicios, Self.deEstacionar) }
    var acceso: [Punto] { juntar(servicios, Self.deAcceso) }
    var comer: [Punto] {
        let puestos = pr.atracciones.filter { ["food", "drink"].contains($0.icono) }.map { Punto(titulo: $0.nombre, detalle: Self.limpio($0.texto)) }
        let r = puestos + juntar(servicios, Self.deComer)
        return r
    }
    /// Los demás servicios de la sede (guardarropa, baños…).
    var otros: [Punto] { servicios.filter { !Self.trata($0, Self.deEstacionar + Self.deComer + Self.deAcceso) } }

    /// Lo publicado sobre un tema; si solo se contesta en las preguntas, la pregunta (por su título, no por una mención).
    private func juntar(_ de: [Punto], _ claves: [String]) -> [Punto] {
        let directos = de.filter { Self.trata($0, claves) }
        return directos.isEmpty ? preguntas.filter { Self.habla($0.titulo, claves) } : directos
    }

    private static func trata(_ p: Punto, _ claves: [String]) -> Bool { habla(p.titulo + " " + (p.detalle ?? ""), claves) }

    private static func habla(_ texto: String, _ claves: [String]) -> Bool {
        let t = texto.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_MX"))
        return claves.contains { t.contains($0) }
    }

    private static func limpio(_ s: String?) -> String? {
        let t = (s ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? nil : t
    }
}

extension Modelo {
    /// En modo cartelera, el próximo evento con boleto; si no hay, o en una app de un solo evento, el principal.
    /// En la app ExperienceBT, siempre el evento abierto: se entra a «Tu día» desde él.
    var dia: DiaEvento {
        if plataforma {
            let e = carga.evento
            let suyo = e == nil || esElPrincipal(e?.slug, host: hostCompra)
            return DiaEvento(pr: presentar(e, esPrincipal: suyo), inicia: e?.startsAt, termina: e?.endsAt, puertas: e?.doorsAt, zona: e?.timezone,
                             cancelado: e?.cancelado ?? false, punto: Self.punto(e), info: suyo ? cliente.pagina?.info : nil)
        }
        let principal = cliente.slugPrincipal
        let propia = modoInicio == .cartelera ? proximaPagada : nil
        if let o = propia {
            let deCasa = o.host.caseInsensitiveCompare(cliente.host) == .orderedSame
            if !deCasa || o.eventoSlug != principal {
                let e = deCasa ? eventoConocido(o.eventoSlug) : nil
                var pr = presentar(e, esPrincipal: false)
                pr.nombre = o.titulo
                if pr.sede == nil { pr.sede = o.sede }
                if pr.portada == nil { pr.portada = imagenPase(o) }
                pr.fechas = fechas(de: o)
                return DiaEvento(pr: pr, inicia: o.iniciaEvento, termina: o.terminaEvento ?? e?.endsAt, puertas: e?.doorsAt, zona: o.zonaEvento ?? e?.timezone,
                                 cancelado: e?.cancelado ?? false, punto: Self.punto(e), info: nil)
            }
        }
        let e = eventoConocido(principal) ?? (principal == nil ? cartelera.eventos.first : nil)
        let esPrincipal = principal != nil || e == nil
        return DiaEvento(pr: presentar(e, esPrincipal: esPrincipal), inicia: e?.startsAt ?? cliente.hechos?.inicia,
                         termina: e?.endsAt ?? cliente.hechos?.termina, puertas: e?.doorsAt, zona: e?.timezone ?? cliente.hechos?.timezone,
                         cancelado: e?.cancelado ?? false,
                         punto: Self.punto(e), info: esPrincipal ? cliente.pagina?.info : nil)
    }

    private var proximaPagada: OrdenGuardada? {
        ordenes.filter { $0.pagada && !$0.pasada() && $0.iniciaEvento != nil }
            .min { ($0.iniciaEvento ?? .distantFuture) < ($1.iniciaEvento ?? .distantFuture) }
    }

    /// Un evento que ya está cargado: el de la compra o uno de la cartelera. Sin `host`, del cliente de la app.
    func eventoConocido(_ slug: String?, host: String? = nil) -> Evento? {
        guard let slug else { return nil }
        let h = (host ?? cliente.host).lowercased()
        if let e = carga.evento, e.slug == slug, hostCompra.lowercased() == h { return e }
        return (cartelera.eventos + semana).first { $0.slug == slug && hostDe($0).lowercased() == h }
    }

    private static func punto(_ e: Evento?) -> CLLocationCoordinate2D? {
        guard let v = e?.venue, let la = v.latitude?.valor, let lo = v.longitude?.valor, la != 0 || lo != 0 else { return nil }
        return CLLocationCoordinate2D(latitude: la, longitude: lo)
    }
}
