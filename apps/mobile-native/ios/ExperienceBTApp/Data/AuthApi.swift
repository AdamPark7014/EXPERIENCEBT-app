import Foundation

/// Rutas de sesion. Espejo de `AuthApi.kt` y `SessionApi`.
enum AuthApi {

    /// Sin token.
    static func login(email: String, password: String) async throws -> AuthResponse {
        let data = try await ApiClient.shared.postPublic(
            "auth/login",
            body: LoginRequest(email: email, password: password)
        )
        return try ApiClient.decode(data)
    }

    /// Con token.
    static func bootstrap() async throws -> BootstrapResponse {
        let data = try await ApiClient.shared.get("mobile/bootstrap")
        return try ApiClient.decode(data)
    }

    static func logout() async throws {
        _ = try await ApiClient.shared.post("auth/logout")
    }

    /// Cierra la sesion en todos los dispositivos del usuario.
    static func revokeAllSessions() async throws {
        _ = try await ApiClient.shared.post("auth/sessions/revoke-all")
    }
}
