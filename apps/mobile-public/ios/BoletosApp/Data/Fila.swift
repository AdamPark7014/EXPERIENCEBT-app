import Foundation

/// Turno de la fila virtual guardado por evento: sobrevive a cerrar la app (el `ticket` conserva el lugar y el
/// `pase` sirve para apartar hasta `venceEn`). Un pase vale para 8 apartados.
struct TurnoGuardado: Codable, Equatable {
    var ticket: String?
    var pase: String?
    var venceEn: Date?

    /// El pase, solo si todavía no vence (con 5 s de margen para el viaje a la API).
    func paseVigente(_ ahora: Date = .now) -> String? {
        guard let pase, !pase.isEmpty, let venceEn, venceEn.timeIntervalSince(ahora) > 5 else { return nil }
        return pase
    }
}

enum AlmacenFila {
    private static func clave(_ eventId: String) -> String { "fila.\(eventId)" }

    static func leer(_ eventId: String) -> TurnoGuardado? {
        guard let datos = UserDefaults.standard.data(forKey: clave(eventId)) else { return nil }
        return try? JSONDecoder().decode(TurnoGuardado.self, from: datos)
    }

    static func escribir(_ turno: TurnoGuardado?, _ eventId: String) {
        if let turno, let datos = try? JSONEncoder().encode(turno) {
            UserDefaults.standard.set(datos, forKey: clave(eventId))
        } else {
            UserDefaults.standard.removeObject(forKey: clave(eventId))
        }
    }
}

/// Lo que la pantalla de la fila enseña.
enum EstadoEnFila: Equatable {
    case fuera
    /// Formándose o consultando el lugar por primera vez.
    case entrando
    case esperando(turno: Int, delante: Int, segundos: Double?)
    /// Admitido: tiene pase para apartar hasta `vence`.
    case turno(vence: Date)
    /// El turno o el pase vencieron (o el pase ya se usó).
    case vencida
    case error(String, sinRed: Bool)

    /// «~4 min» / «menos de un minuto» desde `etaSeconds`.
    static func tiempoEstimado(_ segundos: Double?) -> String? {
        guard let segundos, segundos.isFinite, segundos >= 0 else { return nil }
        if segundos < 60 { return "menos de un minuto" }
        let minutos = Int((segundos / 60).rounded())
        if minutos >= 120 { return "~\(Int((Double(minutos) / 60).rounded())) h" }
        return "~\(minutos) min"
    }
}
