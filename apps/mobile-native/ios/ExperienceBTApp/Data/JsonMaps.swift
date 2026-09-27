import Foundation

/// Objeto JSON suelto, tal y como lo devuelven las rutas sin DTO fijo.
typealias JsonObject = [String: AnyJSON]

/// Lectura laxa de respuestas sin forma fija. Espejo de `JsonMaps.kt`.
///
/// La API no envuelve: a veces devuelve un array pelado, a veces `{data: []}`,
/// a veces `{items: []}`. Esto absorbe las cuatro variantes y deja a la pantalla
/// trabajar con objetos.
enum JsonMaps {

    private static let listKeys = ["items", "data", "results", "rows", "events", "orders", "clients"]

    static func toObject(_ data: Data) -> JsonObject {
        guard let value = try? JSONDecoder().decode(AnyJSON.self, from: data) else { return [:] }
        return value.objectValue ?? [:]
    }

    static func toList(_ data: Data) -> [JsonObject] {
        guard let value = try? JSONDecoder().decode(AnyJSON.self, from: data) else { return [] }
        return toList(value)
    }

    static func toList(_ value: AnyJSON) -> [JsonObject] {
        if let array = value.arrayValue {
            return array.compactMap { $0.objectValue }
        }
        if let object = value.objectValue {
            for key in listKeys {
                if let array = object[key]?.arrayValue {
                    return array.compactMap { $0.objectValue }
                }
            }
        }
        return []
    }

    // MARK: Accesores
    //
    // Aceptan varias claves porque el mismo dato llega con nombre distinto
    // segun la ruta (`usersCount` y `users_count`, por ejemplo).

    static func str(_ object: JsonObject, _ keys: String...) -> String {
        for key in keys {
            if let text = object[key]?.stringValue, !text.isEmpty { return text }
        }
        return ""
    }

    static func optionalStr(_ object: JsonObject, _ keys: String...) -> String? {
        for key in keys {
            if let text = object[key]?.stringValue {
                let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
                if !clean.isEmpty { return clean }
            }
        }
        return nil
    }

    static func num(_ object: JsonObject, _ keys: String...) -> Double? {
        for key in keys {
            if let value = object[key]?.doubleValue { return value }
        }
        return nil
    }

    static func int(_ object: JsonObject, _ keys: String...) -> Int? {
        for key in keys {
            if let value = object[key]?.intValue { return value }
        }
        return nil
    }

    static func bool(_ object: JsonObject, _ keys: String...) -> Bool? {
        for key in keys {
            if let value = object[key]?.boolValue { return value }
        }
        return nil
    }

    static func object(_ object: JsonObject, _ key: String) -> JsonObject {
        object[key]?.objectValue ?? [:]
    }

    static func list(_ object: JsonObject, _ key: String) -> [JsonObject] {
        object[key]?.arrayValue?.compactMap { $0.objectValue } ?? []
    }

    static func stringList(_ object: JsonObject, _ key: String) -> [String] {
        object[key]?.arrayValue?.compactMap { $0.stringValue } ?? []
    }
}
