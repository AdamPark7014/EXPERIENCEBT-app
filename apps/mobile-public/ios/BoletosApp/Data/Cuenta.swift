import Foundation
import Security

/// Cuenta del comprador (ola 3 §3.1): con ella sus compras aparecen en cualquier teléfono. Solo se guarda el refresh
/// (30 días, rota en cada uso) en el Llavero; el access de 15 min vive en memoria.
struct Sesion: Codable, Equatable {
    var correo: String
    var nombre: String
    var refresh: String
    var verificada = false
    /// `false`: entró con Google o Apple y no tiene contraseña. Las sesiones guardadas antes no lo traen.
    var conClave: Bool?
    /// Rol de la API (`CUSTOMER`, `SCANNER`…): decide qué enseña Cuenta. Las sesiones de antes no lo traen; llega con `/auth/me`.
    var rol: String?

    var puesto: Puesto { Puesto(clave: rol) }

    /// Respuesta de `/auth/login|register|refresh` en modo nativo. `/auth/refresh` puede no traer el usuario: se
    /// queda el de la sesión anterior con el refresh nuevo.
    static func deApi(_ o: [String: Any], anterior: Sesion? = nil) -> Sesion? {
        guard let refresh = o["refreshToken"] as? String, !refresh.isEmpty else { return nil }
        let u = o["user"] as? [String: Any]
        let correo = (u?["email"] as? String) ?? anterior?.correo ?? ""
        let apellido = (u?["lastName"] as? String).flatMap { $0 == "-" ? nil : $0 }
        let nombre = [u?["firstName"] as? String, apellido].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
        let verificada = (u?["emailVerified"] as? Bool) ?? anterior?.verificada ?? false
        return Sesion(correo: correo, nombre: nombre.isEmpty ? (anterior?.nombre ?? "") : nombre, refresh: refresh, verificada: verificada,
                      conClave: anterior?.conClave, rol: (u?["role"] as? String) ?? anterior?.rol)
    }
}

/// La sesión en el Llavero (solo este teléfono, disponible tras el primer desbloqueo para la tarea en segundo plano).
/// No viaja en respaldos a otro teléfono: allá se entra otra vez.
enum BovedaSesion {
    private static let servicio = "mx.experiencebt.boletos.cuenta"
    private static let cuentaLlavero = "sesion"
    private static let claveLigadas = "cuenta.ligadas"

    static func leer() -> Sesion? {
        var q = base
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let datos = item as? Data else { return nil }
        return try? JSONDecoder().decode(Sesion.self, from: datos)
    }

    static func guardar(_ s: Sesion) {
        guard let datos = try? JSONEncoder().encode(s) else { return }
        let cambio: [String: Any] = [
            kSecValueData as String: datos,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        if SecItemUpdate(base as CFDictionary, cambio as CFDictionary) == errSecItemNotFound {
            var q = base
            cambio.forEach { q[$0.key] = $0.value }
            SecItemAdd(q as CFDictionary, nil)
        }
    }

    static func borrar() {
        SecItemDelete(base as CFDictionary)
        UserDefaults.standard.removeObject(forKey: claveLigadas)
    }

    /// Compras que ya se ligaron a la cuenta: no se vuelven a mandar.
    static var ligadas: Set<String> {
        get { Set(UserDefaults.standard.stringArray(forKey: claveLigadas) ?? []) }
        set { UserDefaults.standard.set(Array(newValue), forKey: claveLigadas) }
    }

    private static var base: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servicio, kSecAttrAccount as String: cuentaLlavero]
    }
}

enum ComprasCuenta {
    /// Lee `GET /orders/mine` como órdenes de la cartera. Se saltan las que no traen host o llave, y las de hosts
    /// que esta build no abre.
    static func leer(_ arr: [[String: Any]], ahora: Date = .now, permitido: (String) -> Bool) -> [OrdenGuardada] {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let isoSimple = ISO8601DateFormatter()
        func fecha(_ v: Any?) -> Date? { (v as? String).flatMap { iso.date(from: $0) ?? isoSimple.date(from: $0) } }
        return arr.compactMap { o in
            guard let host = (o["host"] as? String)?.lowercased(), permitido(host),
                  let id = o["publicId"] as? String, !id.isEmpty,
                  let token = o["capabilityToken"] as? String, !token.isEmpty else { return nil }
            let ev = o["event"] as? [String: Any]
            var g = OrdenGuardada(host: host, publicId: id, token: token,
                                  titulo: (ev?["title"] as? String) ?? "Tu compra",
                                  estado: (o["status"] as? String) ?? "PENDING", codigos: [], guardadaEn: ahora)
            g.eventoSlug = ev?["slug"] as? String
            g.inicia = fecha(ev?["startsAt"])
            g.termina = fecha(ev?["endsAt"])
            g.zona = ev?["timezone"] as? String
            if let v = ev?["venue"] as? [String: Any] { g.sede = v["name"] as? String }
            return g
        }
    }
}
