import Foundation
import UserNotifications

/// «Avisarme cuando abra»: tres notificaciones locales a la hora de apertura de la venta (no hay push en la API).
///
/// T−24 h «Mañana abre la venta», T−10 min «La venta abre en 10 minutos», T «¡Ya está a la venta!». Tocar una abre
/// la pestaña Comprar. Se programan en la hora de la sede (`America/Mexico_City`) con `UNCalendarNotificationTrigger`.
enum Avisos {
    static let prefijo = "apertura-"
    static let ids = ["\(prefijo)24h", "\(prefijo)10m", "\(prefijo)0"]
    static let zona = TimeZone(identifier: "America/Mexico_City")!

    struct Programado: Equatable {
        let id: String
        let fecha: Date
        let titulo: String
        let cuerpo: String
    }

    /// Los avisos que aún no pasan para una apertura dada. Función pura (se prueba sin el sistema).
    static func calendario(apertura: Date, ahora: Date = .now, evento: String) -> [Programado] {
        let hora = horaSede(apertura)
        let todos = [
            Programado(id: ids[0], fecha: apertura.addingTimeInterval(-24 * 3600), titulo: "Mañana abre la venta",
                       cuerpo: "\(evento) sale a la venta mañana a las \(hora)."),
            Programado(id: ids[1], fecha: apertura.addingTimeInterval(-10 * 60), titulo: "La venta abre en 10 minutos",
                       cuerpo: "Ten listo tu método de pago."),
            Programado(id: ids[2], fecha: apertura, titulo: "¡Ya está a la venta!",
                       cuerpo: "Compra tus boletos de \(evento)."),
        ]
        return todos.filter { $0.fecha > ahora }
    }

    /// «10:00» en la hora de la sede.
    static func horaSede(_ fecha: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.timeZone = zona
        f.dateFormat = "HH:mm"
        return f.string(from: fecha)
    }

    /// «15 ene, 10:00» en la hora de la sede, para el botón «Te avisaremos · …».
    static func fechaCorta(_ fecha: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.timeZone = zona
        f.dateFormat = "d MMM, HH:mm"
        return f.string(from: fecha).replacingOccurrences(of: ".", with: "")
    }

    /// Pide permiso (solo al tocar «Avisarme») y programa los avisos. `false` si el comprador negó el permiso.
    static func activar(apertura: Date, evento: String) async -> Bool {
        let centro = UNUserNotificationCenter.current()
        let ajustes = await centro.notificationSettings()
        switch ajustes.authorizationStatus {
        case .denied:
            return false
        case .notDetermined:
            let si = (try? await centro.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if !si { return false }
        default:
            break
        }
        await programar(apertura: apertura, evento: evento)
        return true
    }

    /// Reprograma con la apertura vigente (si la API la movió). No pide permiso.
    static func programar(apertura: Date, evento: String) async {
        let centro = UNUserNotificationCenter.current()
        centro.removePendingNotificationRequests(withIdentifiers: ids)
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zona
        for aviso in calendario(apertura: apertura, evento: evento) {
            let contenido = UNMutableNotificationContent()
            contenido.title = aviso.titulo
            contenido.body = aviso.cuerpo
            contenido.sound = .default
            contenido.userInfo = ["pestana": "comprar"]
            contenido.threadIdentifier = "apertura"
            var cuando = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: aviso.fecha)
            cuando.timeZone = zona
            let disparo = UNCalendarNotificationTrigger(dateMatching: cuando, repeats: false)
            try? await centro.add(UNNotificationRequest(identifier: aviso.id, content: contenido, trigger: disparo))
        }
    }

    // MARK: Turno en la fila virtual

    private static let turno = "fila-turno"

    /// Avisa antes de lo estimado: la fila puede ir más rápido, y un turno perdido vuelve al final.
    static func programarTurno(segundos: Double) {
        let contenido = UNMutableNotificationContent()
        contenido.title = "Tu turno se acerca"
        contenido.body = "Abre la app para no perder tu lugar en la fila."
        contenido.sound = .default
        let disparo = UNTimeIntervalNotificationTrigger(timeInterval: max(15, segundos * 0.75), repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: turno, content: contenido, trigger: disparo))
    }

    static func cancelarTurno() {
        let centro = UNUserNotificationCenter.current()
        centro.removePendingNotificationRequests(withIdentifiers: [turno])
        centro.removeDeliveredNotifications(withIdentifiers: [turno])
    }

    static func permiso() async -> UNAuthorizationStatus { await UNUserNotificationCenter.current().notificationSettings().authorizationStatus }

    static func pedirPermiso() async { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) }

    static func cancelar() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids)
    }
}

/// Recibe el toque en un aviso (abre Comprar) y deja verlos con la app abierta.
final class DelegadoAvisos: NSObject, UNUserNotificationCenterDelegate {
    static let compartido = DelegadoAvisos()

    /// La app lo conecta al arrancar; si el toque llega antes (arranque en frío), queda pendiente.
    /// Lleva el evento del aviso si se sabe cuál es (host y slug).
    var alAbrir: (((host: String, slug: String)?) -> Void)? {
        didSet { if pendiente, let alAbrir { pendiente = false; alAbrir(pendienteEvento) } }
    }
    private var pendiente = false
    private var pendienteEvento: (host: String, slug: String)?
    /// Aviso push «Hoy es tu evento» (`tipo: boleto`): abre Mis boletos.
    var alAbrirBoletos: (() -> Void)? {
        didSet { if pendienteBoletos, let alAbrirBoletos { pendienteBoletos = false; alAbrirBoletos() } }
    }
    private var pendienteBoletos = false

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let datos = response.notification.request.content.userInfo
        let tipo = datos["tipo"] as? String
        var evento: (host: String, slug: String)?
        if let host = datos["host"] as? String, let slug = datos["slug"] as? String, Build.permitido(host) { evento = (host, slug) }
        let deEvento = evento
        let abreComprar = response.notification.request.identifier.hasPrefix(Avisos.prefijo) || tipo == "venta"
        DispatchQueue.main.async {
            if tipo == "boleto" {
                // Con la app cerrada el toque llega antes de que haya pantalla.
                if let abrir = self.alAbrirBoletos { abrir() } else { self.pendienteBoletos = true }
            } else if abreComprar {
                if let abrir = self.alAbrir {
                    abrir(deEvento)
                } else {
                    self.pendiente = true
                    self.pendienteEvento = deEvento
                }
            }
            completionHandler()
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }
}
