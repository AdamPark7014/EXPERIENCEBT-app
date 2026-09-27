import Foundation

/// Destinos de `experiencebt://`. Espejo de `PendingDeepLink.kt`.
///
///     experiencebt://plataforma
///     experiencebt://eventos
///     experiencebt://evento/{id}                 → consola del evento
///     experiencebt://evento/{id}/{modulo}        → modulo de la consola
///     experiencebt://evento/{id}/acceso          → control de acceso
///     experiencebt://evento/{id}/taquilla        → taquilla
enum DeepLink: Equatable, Sendable {
    case platform
    case eventsHub
    case event(eventId: String, module: String?)
    case access(eventId: String)
    case pos(eventId: String)

    static func parse(_ url: URL) -> DeepLink? {
        guard url.scheme?.lowercased() == "experiencebt" else { return nil }
        // En `experiencebt://evento/123/acceso` el host es "evento" y el resto
        // va en la ruta; `pathComponents` incluye la barra inicial.
        var segments: [String] = []
        if let host = url.host, !host.isEmpty { segments.append(host) }
        segments.append(contentsOf: url.pathComponents.filter { $0 != "/" && !$0.isEmpty })
        guard let head = segments.first?.lowercased() else { return nil }

        switch head {
        case "plataforma", "platform":
            return .platform
        case "eventos", "events":
            return .eventsHub
        case "evento", "event":
            guard segments.count > 1 else { return .eventsHub }
            let eventId = segments[1]
            guard segments.count > 2 else { return .event(eventId: eventId, module: nil) }
            let third = segments[2].lowercased()
            switch third {
            case "acceso", "access", "scan":
                return .access(eventId: eventId)
            case "taquilla", "pos", "boxoffice":
                return .pos(eventId: eventId)
            default:
                return .event(eventId: eventId, module: third)
            }
        default:
            return nil
        }
    }
}

/// Guarda el destino hasta que haya sesion y la raiz este montada.
///
/// Se consume una sola vez; si el usuario no tiene permiso para ese evento, lo
/// dira la consola (403 de la API), no la app a ciegas.
final class PendingDeepLink: ObservableObject {

    static let shared = PendingDeepLink()

    @Published private(set) var pending: DeepLink?

    private init() {}

    func ingest(_ url: URL) {
        guard let link = DeepLink.parse(url) else { return }
        pending = link
    }

    func consume() -> DeepLink? {
        let current = pending
        pending = nil
        return current
    }

    func clear() {
        pending = nil
    }
}
