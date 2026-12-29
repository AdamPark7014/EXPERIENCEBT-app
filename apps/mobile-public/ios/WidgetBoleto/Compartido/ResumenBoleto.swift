import Foundation
import Security

/// Lo que el widget enseña de una compra. Sin llaves ni códigos: el QR solo se abre dentro de la app.
struct ResumenBoleto: Codable, Equatable {
    var orden: String
    var titulo: String
    /// «vie 16 may, 21:00» o «22 abr – 9 may 2027», ya en la hora del evento.
    var cuando: String
    /// «VIP · Fila 3 · Asiento 12» o «2 boletos».
    var lugar: String
    var inicia: Date?
    var termina: Date?
    var zona: String?
    /// Colores del cliente (`#rrggbb`).
    var profundo: String
    var vivo: String
    /// Foto chica del evento (JPEG) y el punto que siempre queda a la vista, de 0 a 1.
    var foto: Data?
    var x: Double = 0.5
    var y: Double = 0.5

    private var calendario: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = zona.flatMap { TimeZone(identifier: $0) } ?? TimeZone(identifier: "America/Mexico_City") ?? .current
        return c
    }

    /// Hasta cuándo se enseña: el fin del evento o seis horas después de empezar.
    var vence: Date? { termina ?? inicia?.addingTimeInterval(6 * 3600) }

    /// «Faltan 53 días», «Es mañana», «Es hoy», «En curso».
    func cuenta(_ ahora: Date) -> String {
        guard let inicia else { return "Tu boleto" }
        let c = calendario
        let hoy = c.startOfDay(for: ahora)
        let dias = c.dateComponents([.day], from: hoy, to: c.startOfDay(for: inicia)).day ?? 0
        if dias > 1 { return "Faltan \(dias) días" }
        if dias == 1 { return "Es mañana" }
        // Un evento que cierra de madrugada sigue siendo del mismo día.
        let ultimo = c.startOfDay(for: max(inicia, termina?.addingTimeInterval(-6 * 3600) ?? inicia))
        return dias == 0 && ultimo == hoy ? "Es hoy" : "En curso"
    }

    /// Cuándo hay que volver a pintar: cada medianoche de la sede y al terminar cada evento.
    static func cambios(_ lista: [ResumenBoleto], desde ahora: Date) -> [Date] {
        var fechas: Set<Date> = [ahora]
        let c = lista.first?.calendario ?? Calendar.current
        for d in 1...7 {
            if let dia = c.date(byAdding: .day, value: d, to: c.startOfDay(for: ahora)) { fechas.insert(dia) }
        }
        for v in lista.compactMap(\.vence) where v > ahora { fechas.insert(v) }
        return fechas.sorted()
    }

    static func siguiente(_ lista: [ResumenBoleto], _ ahora: Date) -> ResumenBoleto? {
        lista.first { $0.vence.map { $0 > ahora } ?? true }
    }
}

/// Lo que la app le deja al widget: va en el Llavero, en un grupo que solo comparten los dos y que no sale del teléfono.
enum BuzonWidget {
    private static let servicio = "mx.experiencebt.boletos.widget"
    private static let grupo = "mx.experiencebt.boletos.compartido"

    private static var base: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servicio, kSecAttrAccount as String: "boletos"]
    }

    /// Sin decir el grupo se busca en todos los que tenga quien pregunta: el widget solo tiene el compartido.
    static func leer() -> [ResumenBoleto] {
        var q = base
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let datos = item as? Data else { return [] }
        return (try? JSONDecoder().decode([ResumenBoleto].self, from: datos)) ?? []
    }

    @discardableResult
    static func guardar(_ lista: [ResumenBoleto]) -> Bool {
        guard let equipo = prefijo, let datos = try? JSONEncoder().encode(lista) else { return false }
        var q = base
        q[kSecAttrAccessGroup as String] = "\(equipo).\(grupo)"
        let cambio: [String: Any] = [
            kSecValueData as String: datos,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        var estado = SecItemUpdate(q as CFDictionary, cambio as CFDictionary)
        if estado == errSecItemNotFound {
            cambio.forEach { q[$0.key] = $0.value }
            estado = SecItemAdd(q as CFDictionary, nil)
        }
        return estado == errSecSuccess
    }

    /// El identificador del equipo de Apple con el que se firmó: es el inicio del grupo propio de la app.
    private static let prefijo: String? = {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servicio, kSecAttrAccount as String: "equipo"]
        q[kSecReturnAttributes as String] = true
        var item: CFTypeRef?
        var estado = SecItemCopyMatching(q as CFDictionary, &item)
        if estado == errSecItemNotFound {
            q[kSecValueData as String] = Data("1".utf8)
            q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            estado = SecItemAdd(q as CFDictionary, &item)
        }
        guard estado == errSecSuccess, let propio = (item as? [String: Any])?[kSecAttrAccessGroup as String] as? String else { return nil }
        return propio.split(separator: ".").first.map(String.init)
    }()
}
