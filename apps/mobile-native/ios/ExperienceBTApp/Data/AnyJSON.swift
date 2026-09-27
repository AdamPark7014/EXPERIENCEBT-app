import Foundation

/// Valor JSON sin forma fija.
///
/// La API no envuelve sus respuestas ni tipa la mitad de sus DTO: hay rutas que
/// devuelven un array pelado, otras `{data: []}` y otras un objeto ad hoc. En
/// Kotlin eso se lee como `Map<String, Any?>`; aqui hace falta un tipo `Codable`
/// de verdad, y este es el equivalente. Es `Hashable` para poder usarlo en
/// `ForEach` y `Sendable` para cruzarlo entre tareas sin avisos.
enum AnyJSON: Codable, Hashable, Sendable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case object([String: AnyJSON])
    case array([AnyJSON])
    case null

    // MARK: Decodificacion

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else if let value = try? container.decode(Bool.self) {
            self = .bool(value)
        } else if let value = try? container.decode(Double.self) {
            self = .number(value)
        } else if let value = try? container.decode(String.self) {
            self = .string(value)
        } else if let value = try? container.decode([AnyJSON].self) {
            self = .array(value)
        } else if let value = try? container.decode([String: AnyJSON].self) {
            self = .object(value)
        } else {
            throw DecodingError.dataCorruptedError(
                in: container,
                debugDescription: "Valor JSON no reconocido"
            )
        }
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .object(let value): try container.encode(value)
        case .array(let value): try container.encode(value)
        case .null: try container.encodeNil()
        }
    }

    // MARK: Accesores tolerantes
    //
    // El mismo campo llega unas veces como numero y otras como cadena; estos
    // accesores absorben las dos formas en vez de dejar la pantalla en blanco.

    var stringValue: String? {
        switch self {
        case .string(let value):
            return value
        case .number(let value):
            guard value.isFinite else { return nil }
            if let exact = Int64(exactly: value.rounded()), value == value.rounded() {
                return String(exact)
            }
            return String(value)
        case .bool(let value):
            return value ? "true" : "false"
        case .object, .array, .null:
            return nil
        }
    }

    var doubleValue: Double? {
        switch self {
        case .number(let value): return value
        case .string(let value): return Double(value.replacingOccurrences(of: ",", with: ""))
        case .bool(let value): return value ? 1 : 0
        case .object, .array, .null: return nil
        }
    }

    var intValue: Int? {
        guard let value = doubleValue, value.isFinite else { return nil }
        return Int(exactly: value.rounded())
    }

    var boolValue: Bool? {
        switch self {
        case .bool(let value): return value
        case .string(let value):
            if value == "true" { return true }
            if value == "false" { return false }
            return nil
        case .number(let value): return value != 0
        case .object, .array, .null: return nil
        }
    }

    var objectValue: [String: AnyJSON]? {
        if case .object(let value) = self { return value }
        return nil
    }

    var arrayValue: [AnyJSON]? {
        if case .array(let value) = self { return value }
        return nil
    }

    var isNull: Bool {
        if case .null = self { return true }
        return false
    }

    subscript(key: String) -> AnyJSON? {
        objectValue?[key]
    }
}
