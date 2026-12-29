import Foundation

/// Contrato de `POST auth/login` y `POST auth/refresh`.
///
/// `refreshToken` y `expiresIn` solo vienen cuando la peticion lleva la cabecera
/// `X-Client-Platform: ios`; para el navegador la API los omite. Por eso son
/// opcionales aunque en la app siempre se esperen.
struct LoginRequest: Encodable, Sendable {
    let email: String
    let password: String
    /// Verificación en dos pasos: el código de su app o uno de respaldo. Solo va si la cuenta lo pide.
    var code: String?
}

struct RefreshRequest: Encodable, Sendable {
    let refreshToken: String
}

struct AuthUser: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let email: String
    let firstName: String?
    let lastName: String?
    let role: String
    let organizationId: String?
    let permissions: [String]

    enum CodingKeys: String, CodingKey {
        case id, email, firstName, lastName, role, organizationId, permissions
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        email = container.value(.email, or: "")
        firstName = container.trimmed(.firstName)
        lastName = container.trimmed(.lastName)
        role = container.value(.role, or: "")
        organizationId = container.trimmed(.organizationId)
        permissions = container.value(.permissions, or: [])
    }
}

struct AuthResponse: Codable, Equatable, Sendable {
    let accessToken: String
    let refreshToken: String?
    let expiresIn: Int?
    let user: AuthUser

    enum CodingKeys: String, CodingKey {
        case accessToken, refreshToken, expiresIn, user
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        // Sin `accessToken` no hay sesion: aqui si tiene que lanzar.
        accessToken = try container.decode(String.self, forKey: .accessToken)
        refreshToken = container.trimmed(.refreshToken)
        expiresIn = container.value(Int.self, .expiresIn)
        user = try container.decode(AuthUser.self, forKey: .user)
    }
}
