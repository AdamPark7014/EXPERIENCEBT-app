import Foundation

/// Campo que nunca tumba la decodificación: ausente, `null` o de otro tipo → `nil`.
///
/// La API de cada cliente crece sin avisar (columnas nuevas, `Decimal` que llega como texto o número). Lo que la
/// app necesita para funcionar (`id`, `slug`, `title`) se decodifica estricto; todo lo demás va con `@Suave`.
@propertyWrapper
struct Suave<T: Decodable>: Decodable {
    var wrappedValue: T?
    init(wrappedValue: T?) { self.wrappedValue = wrappedValue }
    init(from decoder: Decoder) throws {
        // Por el contenedor (no `T(from:)`) para respetar la estrategia de fechas del decodificador.
        let c = try decoder.singleValueContainer()
        if c.decodeNil() {
            wrappedValue = nil
        } else {
            wrappedValue = try? c.decode(T.self)
        }
    }
}

extension Suave: Equatable where T: Equatable {}

extension KeyedDecodingContainer {
    /// Sin esto, una llave ausente haría fallar al `@Suave` (la síntesis llama `decode`, no `decodeIfPresent`).
    func decode<T>(_ tipo: Suave<T>.Type, forKey llave: Key) throws -> Suave<T> {
        (try? decodeIfPresent(tipo, forKey: llave)) ?? Suave(wrappedValue: nil)
    }
}

/// JSON libre (`theme.featureFlags`, `metadata`): solo se lee, nunca se interpreta de más.
enum JsonLibre: Decodable, Equatable {
    case texto(String)
    case numero(Double)
    case booleano(Bool)
    case objeto([String: JsonLibre])
    case lista([JsonLibre])
    case nulo

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .nulo }
        else if let b = try? c.decode(Bool.self) { self = .booleano(b) }
        else if let n = try? c.decode(Double.self) { self = .numero(n) }
        else if let s = try? c.decode(String.self) { self = .texto(s) }
        else if let o = try? c.decode([String: JsonLibre].self) { self = .objeto(o) }
        else if let l = try? c.decode([JsonLibre].self) { self = .lista(l) }
        else { self = .nulo }
    }

    subscript(_ llave: String) -> JsonLibre? {
        if case let .objeto(o) = self { return o[llave] }
        return nil
    }

    var texto: String? { if case let .texto(s) = self { return s }; return nil }
    var booleano: Bool? { if case let .booleano(b) = self { return b }; return nil }
    var lista: [JsonLibre]? { if case let .lista(l) = self { return l }; return nil }
}

/// Decodificador común de la API: fechas ISO con y sin milisegundos.
enum JsonApi {
    static let decodificador: JSONDecoder = {
        let d = JSONDecoder()
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let simple = ISO8601DateFormatter()
        d.dateDecodingStrategy = .custom { dec in
            let s = try dec.singleValueContainer().decode(String.self)
            if let f = iso.date(from: s) ?? simple.date(from: s) { return f }
            throw DecodingError.dataCorrupted(.init(codingPath: dec.codingPath, debugDescription: "fecha"))
        }
        return d
    }()

    /// Fecha ISO suelta (`facts.startsAt` llega como texto).
    static func fecha(_ s: String?) -> Date? {
        guard let s, !s.isEmpty else { return nil }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return iso.date(from: s) ?? ISO8601DateFormatter().date(from: s)
    }
}
