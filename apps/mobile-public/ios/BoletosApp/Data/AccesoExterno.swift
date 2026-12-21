import CryptoKit
import Foundation
import Security

/// Entrar con Google en la ventana del sistema (nunca en un WKWebView: Google lo bloquea). La API vuelve a la app con
/// un boleto de un solo uso que solo sirve con el verificador que nació aquí (PKCE).
enum AccesoExterno {
    enum Regreso: Equatable { case boleto(String), fallo(String) }

    /// Esquema propio de la app: su bundle, ya registrado en Info.plist.
    static var esquema: String { Bundle.main.bundleIdentifier ?? "mx.experiencebt.boletos" }

    static func verificador() -> String {
        var b = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, b.count, &b) == errSecSuccess else {
            return b64(Data(SymmetricKey(size: .bits256).withUnsafeBytes { Array($0) }))
        }
        return b64(Data(b))
    }

    static func reto(_ verificador: String) -> String { b64(Data(SHA256.hash(data: Data(verificador.utf8)))) }

    static func sha256Hex(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    static func leer(_ url: URL) -> Regreso {
        let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        if let t = q.first(where: { $0.name == "ticket" })?.value, (32...128).contains(t.count) { return .boleto(t) }
        return .fallo(q.first { $0.name == "error" }?.value ?? "")
    }

    /// `nil`: la persona cerró la ventana. Es una decisión, no un error.
    static func mensaje(_ motivo: String) -> String? {
        switch motivo {
        case "cancelado": nil
        case "no_disponible": "Este acceso no está disponible ahora. Entra con tu correo."
        default: "No pudimos confirmar tu cuenta. Inténtalo otra vez o entra con tu correo."
        }
    }

    private static func b64(_ d: Data) -> String {
        d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
