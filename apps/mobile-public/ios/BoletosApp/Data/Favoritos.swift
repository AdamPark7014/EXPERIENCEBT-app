import Foundation
import UserNotifications

/// Eventos guardados (ronda 9, Ola 2 §2.6): solo en este teléfono, por `host|slug`, sin API.
/// Al guardar un evento anunciado o en preventa se programa un aviso local para cuando salga a la venta.
enum Favoritos {
    private static let llave = "favoritos"
    static let prefijoAviso = "guardado-"

    static func clave(host: String, slug: String) -> String { "\(host.lowercased())|\(slug)" }

    static func leer() -> Set<String> {
        Set(UserDefaults.standard.stringArray(forKey: llave) ?? [])
    }

    static func escribir(_ claves: Set<String>) {
        UserDefaults.standard.set(Array(claves).sorted(), forKey: llave)
    }

    /// Cuándo sale a la venta un evento que aún no se vende (anunciado o preventa), si la API lo dice.
    static func salidaVenta(_ e: Evento) -> Date? {
        guard !e.puedeComprar, ["ANNOUNCED", "PRESALE"].contains(e.sale?.state ?? "") else { return nil }
        guard let d = e.salesStartAt ?? e.sale?.nextChangeAt ?? e.sale?.countdownTo, d > .now else { return nil }
        return d
    }

    /// «{evento} ya está a la venta» a la hora de apertura. No pide permiso: si no lo hay, no se programa.
    static func programarAviso(_ e: Evento, clave: String) async {
        guard let fecha = salidaVenta(e) else { return }
        let centro = UNUserNotificationCenter.current()
        let ajustes = await centro.notificationSettings()
        guard [.authorized, .provisional, .ephemeral].contains(ajustes.authorizationStatus) else { return }
        let contenido = UNMutableNotificationContent()
        contenido.title = "\(e.title) ya está a la venta"
        contenido.body = "Lo guardaste en tus eventos. Compra tus boletos antes de que se agoten."
        contenido.sound = .default
        let partes = clave.split(separator: "|", maxSplits: 1).map(String.init)
        if partes.count == 2 { contenido.userInfo = ["tipo": "venta", "host": partes[0], "slug": partes[1]] }
        let segundos = max(1, fecha.timeIntervalSinceNow)
        let disparo = UNTimeIntervalNotificationTrigger(timeInterval: segundos, repeats: false)
        try? await centro.add(UNNotificationRequest(identifier: prefijoAviso + clave, content: contenido, trigger: disparo))
    }

    static func quitarAviso(clave: String) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [prefijoAviso + clave])
    }
}

extension Modelo {
    func esFavorito(host: String, slug: String) -> Bool {
        favoritos.contains(Favoritos.clave(host: host, slug: slug))
    }

    /// Guarda o quita el evento. Al guardar uno que aún no se vende, deja programado el aviso de apertura.
    func alternarFavorito(_ e: Evento, host: String) {
        let clave = Favoritos.clave(host: host, slug: e.slug)
        if favoritos.contains(clave) {
            favoritos.remove(clave)
            Favoritos.quitarAviso(clave: clave)
            aviso = "Lo quitaste de Guardados"
        } else {
            favoritos.insert(clave)
            aviso = Favoritos.salidaVenta(e) == nil ? "Guardado" : "Guardado · Te avisamos cuando salga a la venta"
            Task { await Favoritos.programarAviso(e, clave: clave) }
        }
        if escribirCartera { Favoritos.escribir(favoritos) }
        if plataforma { revisarAvisoEvento() }
        if favoritos.isEmpty { soloGuardados = false }
    }
}
