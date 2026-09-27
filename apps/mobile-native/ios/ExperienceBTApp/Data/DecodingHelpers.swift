import Foundation

/// Lectura con valor por omision.
///
/// `Codable` lanza si falta una clave o si el tipo no cuadra, y eso en esta app
/// significa que un campo nuevo del servidor deja la pantalla en blanco. Los
/// modelos de Kotlin llevan `= null` o `= emptyList()` en casi todo por el mismo
/// motivo; estos dos ayudantes son su equivalente.
extension KeyedDecodingContainer {

    /// Valor o el de reserva si falta, viene nulo o no cuadra el tipo.
    func value<T: Decodable>(_ key: Key, or fallback: T) -> T {
        ((try? decodeIfPresent(T.self, forKey: key)) ?? nil) ?? fallback
    }

    /// Valor opcional; nunca lanza.
    func value<T: Decodable>(_ type: T.Type, _ key: Key) -> T? {
        (try? decodeIfPresent(T.self, forKey: key)) ?? nil
    }

    /// Cadena que ademas descarta los blancos: la API manda `""` donde deberia
    /// mandar ausencia, y una fila con subtitulo vacio se ve rota.
    func trimmed(_ key: Key) -> String? {
        guard let raw = value(String.self, key) else { return nil }
        let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        return clean.isEmpty ? nil : clean
    }
}

extension Array where Element == String? {
    /// Une lo que exista con un separador; nil si no queda nada.
    func joinedNonEmpty(separator: String = " · ") -> String? {
        let parts = compactMap { $0 }.filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
        return parts.isEmpty ? nil : parts.joined(separator: separator)
    }
}
