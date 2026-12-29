import Foundation

/// Fallo de una llamada a la API.
///
/// `transport` guarda codigo y descripcion en vez del `Error` original a
/// proposito: un `any Error` dentro de un tipo `Sendable` obliga a excepciones
/// de concurrencia en cada punto donde el error cruza una tarea, y lo unico que
/// esta app necesita del fallo de red es distinguir "sin conexion" de
/// "el servidor tardo demasiado".
enum ApiError: Error, Sendable {
    case invalidURL
    case http(Int, String?)
    case transport(code: Int, description: String)
    case decoding(String)

    static func transport(_ error: Error) -> ApiError {
        let nsError = error as NSError
        return .transport(code: nsError.code, description: nsError.localizedDescription)
    }
}

extension ApiError: LocalizedError {
    var errorDescription: String? { toUserMessage() }
}

extension ApiError {

    /// Traduce cualquier fallo a una frase para el usuario.
    ///
    /// La API responde `{statusCode, message, correlationId}` con el mensaje ya
    /// en espanol para 400/403/404/409; ahi el servidor sabe mejor que nosotros
    /// que paso. Espejo de `ApiErrors.kt`.
    func toUserMessage(fallback: String = "No se pudo completar la operación") -> String {
        switch self {
        case .invalidURL:
            return "La dirección de la API no es válida."
        case .transport(let code, _):
            if code == NSURLErrorTimedOut {
                return "El servidor tardó demasiado en responder. Intenta de nuevo."
            }
            if code == NSURLErrorCancelled {
                return "Operación cancelada."
            }
            return "Sin conexión. Revisa tu red e intenta de nuevo."
        case .decoding:
            return "La respuesta del servidor no tiene el formato esperado."
        case .http(let code, let body):
            let server = ApiError.parseServerErrorBody(body).flatMap(ApiError.legible)
            switch code {
            case 401:
                return "Tu sesión expiró. Inicia sesión de nuevo."
            case 403:
                return server ?? "No tienes permiso para esta acción."
            case 404:
                return server ?? "No se encontró el recurso."
            case 429:
                return server ?? "Demasiados intentos. Espera un momento."
            case 400:
                return server ?? "Datos inválidos. Revisa el formulario."
            case 409:
                return server ?? "El registro cambió mientras lo editabas. Vuelve a intentarlo."
            case 500...599:
                return "Error del servidor. Intenta más tarde."
            default:
                return server ?? fallback
            }
        }
    }

    /// `code` del cuerpo de error (`TWO_FACTOR_REQUIRED`…), si la API lo manda.
    var codigo: String? {
        guard case .http(_, let body) = self, let datos = body?.data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: datos) as? [String: Any] else { return nil }
        return o["code"] as? String
    }

    /// Mensaje que mandó la API, tal cual.
    var mensajeServidor: String? {
        guard case .http(_, let body) = self else { return nil }
        return ApiError.parseServerErrorBody(body)
    }

    var httpCode: Int? {
        if case .http(let code, _) = self { return code }
        return nil
    }

    var isSessionExpired: Bool { httpCode == 401 }
    var isForbidden: Bool { httpCode == 403 }
    var isNotFound: Bool { httpCode == 404 }

    var isOffline: Bool {
        if case .transport = self { return true }
        return false
    }

    /// Mensaje de negocio del cuerpo, si lo hay.
    ///
    /// Se lee a mano y no con `Codable` porque esto corre en la ruta de error de
    /// toda la app: un decodificador que lance cambiaria un mensaje malo por un
    /// fallo. Un proxy caido devuelve HTML; ensenarselo al usuario es peor que
    /// no decir nada.
    /// Un aviso escrito para programadores («organizationId es requerido…») no se le enseña a nadie.
    static func legible(_ mensaje: String) -> String? {
        let tecnico = #"organizationId|\b[a-z]{2,}(Id|Ids|At)\b|should not|must (be|not)|is required|not found|denied|cross-tenant|Bad Request|Internal server"#
        return mensaje.range(of: tecnico, options: .regularExpression) == nil ? mensaje : nil
    }

    static func parseServerErrorBody(_ body: String?) -> String? {
        guard let body else { return nil }
        let trimmed = body.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return nil }
        if trimmed.hasPrefix("<") { return nil }
        if !trimmed.hasPrefix("{") {
            return (1...300).contains(trimmed.count) ? trimmed : nil
        }
        guard let object = try? JSONDecoder().decode(JsonObject.self, from: Data(trimmed.utf8)) else {
            return nil
        }
        for key in ["message", "error"] {
            guard let value = object[key] else { continue }
            if let text = value.stringValue, !text.isEmpty { return text }
            // class-validator manda `message` como lista de frases.
            if let list = value.arrayValue {
                let joined = list.compactMap { $0.stringValue }
                    .filter { !$0.isEmpty }
                    .joined(separator: ". ")
                if !joined.isEmpty { return joined }
            }
        }
        return nil
    }
}

extension Error {
    /// Punto unico para pintar cualquier error en una pantalla.
    func toUserMessage(fallback: String = "No se pudo completar la operación") -> String {
        if let api = self as? ApiError { return api.toUserMessage(fallback: fallback) }
        let nsError = self as NSError
        if nsError.domain == NSURLErrorDomain {
            return "Sin conexión. Revisa tu red e intenta de nuevo."
        }
        if self is CancellationError { return "Operación cancelada." }
        let message = localizedDescription.trimmingCharacters(in: .whitespacesAndNewlines)
        return message.isEmpty ? fallback : message
    }

    var isForbidden: Bool { (self as? ApiError)?.isForbidden ?? false }
    var isOffline: Bool {
        if let api = self as? ApiError { return api.isOffline }
        return (self as NSError).domain == NSURLErrorDomain
    }
    var isSessionExpired: Bool { (self as? ApiError)?.isSessionExpired ?? false }
}
