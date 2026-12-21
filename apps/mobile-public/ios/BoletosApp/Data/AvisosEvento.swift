import Foundation
import UserNotifications

/// «Avisos» de Tu cuenta: un día antes del evento y al abrir puertas, para lo ya comprado. Son notificaciones locales
/// (salen sin señal); el aviso del mismo día lo manda la API por push y también obedece este interruptor.
enum AvisosEvento {
    private static let llave = "avisosEvento"
    static let prefijo = "evento-"

    /// Lo que eligió la persona. Encendido por omisión: sin permiso de notificaciones no suena nada.
    static var encendido: Bool {
        get { UserDefaults.standard.object(forKey: llave) as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: llave) }
    }

    struct Comprado {
        let clave: String
        let titulo: String
        let inicia: Date
        let puertas: Date?
    }

    /// Los avisos que aún no pasan. Función pura. Tope de 20 eventos: iOS guarda 64 notificaciones por app.
    static func calendario(_ eventos: [Comprado], ahora: Date = .now) -> [Avisos.Programado] {
        eventos.sorted { $0.inicia < $1.inicia }.prefix(20).flatMap { e -> [Avisos.Programado] in
            var r = [Avisos.Programado(id: "\(prefijo)\(e.clave)-24h", fecha: e.inicia.addingTimeInterval(-24 * 3600),
                                       titulo: "Mañana empieza \(e.titulo)",
                                       cuerpo: "A las \(Avisos.horaSede(e.inicia)). Tu boleto está en Mis boletos y abre sin señal.")]
            if let puertas = e.puertas, puertas <= e.inicia {
                r.append(Avisos.Programado(id: "\(prefijo)\(e.clave)-puertas", fecha: puertas, titulo: "Ya abren las puertas",
                                           cuerpo: "\(e.titulo): ten tu QR a la mano."))
            }
            return r
        }
        .filter { $0.fecha > ahora }
    }

    static func permitido() async -> Bool {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }

    /// Pide el permiso la primera vez. `false` si la persona ya lo negó (hay que ir a Ajustes).
    static func pedirPermiso() async -> Bool {
        let centro = UNUserNotificationCenter.current()
        if await centro.notificationSettings().authorizationStatus == .notDetermined {
            return (try? await centro.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        }
        return await permitido()
    }

    /// Cambia los avisos programados por los de estos eventos (lista vacía = quitarlos).
    static func programar(_ eventos: [Comprado]) async {
        let centro = UNUserNotificationCenter.current()
        let viejos = await centro.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefijo) }
        centro.removePendingNotificationRequests(withIdentifiers: viejos)
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = Avisos.zona
        for aviso in calendario(eventos) {
            let contenido = UNMutableNotificationContent()
            contenido.title = aviso.titulo
            contenido.body = aviso.cuerpo
            contenido.sound = .default
            // El toque abre Mis boletos (`DelegadoAvisos`).
            contenido.userInfo = ["tipo": "boleto"]
            contenido.threadIdentifier = "evento"
            var cuando = cal.dateComponents([.year, .month, .day, .hour, .minute], from: aviso.fecha)
            cuando.timeZone = Avisos.zona
            let disparo = UNCalendarNotificationTrigger(dateMatching: cuando, repeats: false)
            try? await centro.add(UNNotificationRequest(identifier: aviso.id, content: contenido, trigger: disparo))
        }
    }
}

extension Modelo {
    /// Eventos con boletos pagados que aún no empiezan, uno por evento, con la hora de puertas si se conoce.
    private var comprados: [AvisosEvento.Comprado] {
        var vistos = Set<String>()
        return ordenes.compactMap { o -> AvisosEvento.Comprado? in
            guard o.pagada, let inicia = o.iniciaEvento, inicia > .now, vistos.insert(o.claveEvento).inserted else { return nil }
            let deCasa = o.host.caseInsensitiveCompare(cliente.host) == .orderedSame
            return AvisosEvento.Comprado(clave: o.claveEvento, titulo: o.titulo, inicia: inicia,
                                         puertas: deCasa ? eventoConocido(o.eventoSlug)?.doorsAt : nil)
        }
    }

    /// Qué promete el interruptor: «al abrir puertas» solo si algún evento comprado trae esa hora.
    var detalleAvisos: String {
        comprados.contains { $0.puertas != nil } ? "Un día antes y al abrir puertas" : "Un día antes y el día del evento"
    }

    /// Cómo está de verdad: lo elegido y con permiso.
    func avisosEventoActivos() async -> Bool {
        if cuentaDemo { return true }
        guard AvisosEvento.encendido else { return false }
        return await AvisosEvento.permitido()
    }

    /// Enciende o apaga. Devuelve cómo quedó (`false` al encender = falta el permiso en Ajustes).
    func cambiarAvisosEvento(_ encender: Bool) async -> Bool {
        if cuentaDemo { return encender }
        AvisosEvento.encendido = encender
        var quedo = false
        if encender { quedo = await AvisosEvento.pedirPermiso() }
        await programarAvisosEvento()
        await registrarPush()
        return quedo
    }

    /// Al abrir, al comprar y al cambiar el interruptor. No pide permiso.
    func programarAvisosEvento() async {
        guard escribirCartera, !demoCliente else { return }
        let activos = await avisosEventoActivos()
        await AvisosEvento.programar(activos ? comprados : [])
    }
}
