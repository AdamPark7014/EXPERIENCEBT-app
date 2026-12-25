import Foundation

/// Las cuatro experiencias de la app. Un mismo login abre una u otra segun el
/// perfil; el operador de plataforma las tiene todas. Espejo de `Surface.kt`.
enum Surface: String, CaseIterable, Identifiable, Sendable {
    /// Consola de plataforma: todos los clientes, todos los eventos.
    case platform
    /// Hub de organizador: mis eventos, cada uno con su consola.
    case events
    /// Control de acceso en puerta.
    case access
    /// Taquilla.
    case pos

    var id: String { rawValue }
    var key: String { rawValue }

    var title: String {
        switch self {
        case .platform: return "Plataforma"
        case .events: return "Mis eventos"
        case .access: return "Control de acceso"
        case .pos: return "Taquilla"
        }
    }

    var tagline: String {
        switch self {
        case .platform: return "Clientes, eventos y operación de ExperienceBT"
        case .events: return "Ventas, fechas, canales, accesos y equipo"
        case .access: return "Escanear, validar y ver aforo en vivo"
        case .pos: return "Vender, entrega de boletos, corte de caja e impresora"
        }
    }

    /// Simbolo del sistema con el que se pinta en el hub.
    var icon: String {
        switch self {
        case .platform: return "square.grid.2x2"
        case .events: return "ticket"
        case .access: return "qrcode.viewfinder"
        case .pos: return "creditcard"
        }
    }
}

/// Donde aterriza el usuario nada mas entrar.
enum Landing: Equatable, Sendable {
    case platform
    case eventsHub
    /// Un solo evento y un solo oficio: directo a la operacion.
    case access(eventId: String)
    case pos(eventId: String)
    /// Un solo evento con varios módulos: directo a sus módulos.
    case event(eventId: String)
    /// Varios eventos pero un solo oficio: elige evento y entra a ese oficio.
    case pickEvent(surface: Surface)
    case nothing
}

/// Orden de decision (el primero que aplica, manda):
///   0. Comprador o artista → nada: su sitio es la app ExperienceBT, no esta.
///   1. Equipo de ExperienceBT → consola de plataforma.
///   2. SCANNER → acceso; TAQUILLA → taquilla. Con un evento, directo; con
///      varios, primero elige.
///   3. Cualquier otro rol: con un evento, sus módulos; con varios, hub de eventos.
///   4. Sin eventos → pantalla "sin asignaciones" (nunca una pantalla en blanco).
///
/// Los permisos DENTRO de cada evento no se deciden aqui: los trae cada
/// `EventCard.permissions` y los filtra `ModuleCatalog`.
enum SurfaceResolver {

    /// Cuentas sin puesto de trabajo: el comprador y el artista.
    static func isPublic(_ bootstrap: BootstrapResponse) -> Bool { ["CUSTOMER", "ARTIST"].contains(bootstrap.user.role) }

    static func surfaces(_ bootstrap: BootstrapResponse) -> [Surface] {
        if isPublic(bootstrap) { return [] }
        if bootstrap.isPlatformOperator { return Surface.allCases }
        var result: [Surface] = []
        func add(_ surface: Surface) {
            if !result.contains(surface) { result.append(surface) }
        }
        let events = bootstrap.events
        switch bootstrap.user.role {
        case "SCANNER":
            if events.contains(where: { $0.can("ticket:scan") }) { add(.access) }
        case "TAQUILLA":
            if events.contains(where: { $0.can("order:write") }) { add(.pos) }
            if events.contains(where: { $0.can("ticket:scan") }) { add(.access) }
        default:
            if !events.isEmpty { add(.events) }
            if events.contains(where: { $0.can("order:write") }) { add(.pos) }
            if events.contains(where: { $0.can("ticket:scan") }) { add(.access) }
        }
        return result
    }

    static func landing(_ bootstrap: BootstrapResponse) -> Landing {
        if bootstrap.isPlatformOperator { return .platform }
        let events = bootstrap.events
        if events.isEmpty || isPublic(bootstrap) { return .nothing }
        switch bootstrap.user.role {
        case "SCANNER":
            return single(events.filter { $0.can("ticket:scan") }, surface: .access)
        case "TAQUILLA":
            return single(events.filter { $0.can("order:write") }, surface: .pos)
        default:
            return events.count == 1 ? .event(eventId: events[0].id) : .eventsHub
        }
    }

    private static func single(_ candidates: [EventCard], surface: Surface) -> Landing {
        guard let first = candidates.first else { return .nothing }
        guard candidates.count == 1 else { return .pickEvent(surface: surface) }
        switch surface {
        case .access: return .access(eventId: first.id)
        case .pos: return .pos(eventId: first.id)
        case .events, .platform: return .eventsHub
        }
    }

    /// Eventos en los que este usuario puede operar la superficie dada.
    static func events(_ bootstrap: BootstrapResponse, for surface: Surface) -> [EventCard] {
        switch surface {
        case .access: return bootstrap.events.filter { $0.can("ticket:scan") }
        case .pos: return bootstrap.events.filter { $0.can("order:write") }
        case .events, .platform: return bootstrap.events
        }
    }
}
