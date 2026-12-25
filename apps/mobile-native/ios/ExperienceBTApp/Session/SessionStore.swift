import Foundation
import Security

/// Lo que hace falta para seguir autenticado. Espejo de `Session` de Android.
struct EbtSession: Codable, Equatable, Sendable {
    var accessToken: String
    var refreshToken: String?
    /// Milisegundos desde epoch, igual que en Android, para que los dos
    /// clientes hablen del mismo numero cuando se comparan trazas.
    var expiresAtEpochMs: Double
    var userId: String
    var email: String
    var role: String
    var organizationId: String?

    func expiresWithin(_ milliseconds: Double) -> Bool {
        expiresAtEpochMs - Date().timeIntervalSince1970 * 1000 <= milliseconds
    }
}

/// Sesion cifrada en el llavero, mas el bootstrap en disco.
///
/// No es `ObservableObject` a proposito: lo leen el cliente HTTP y el renovador
/// de tokens desde hilos que no son el principal, y publicar cambios desde ahi
/// es exactamente lo que rompe SwiftUI. Quien observa el estado de sesion es
/// `AuthRepository`, que si vive en el hilo principal.
///
/// El acceso al llavero es `kSecAttrAccessibleAfterFirstUnlock`: la taquilla
/// arranca el dispositivo y lo deja bloqueado sobre el mostrador, y la app tiene
/// que poder renovar el token sin que nadie lo desbloquee.
final class SessionStore: @unchecked Sendable {

    static let shared = SessionStore()

    private let service = "mx.experiencebt.mobile.ExperienceBTApp.session"
    private let account = "session"
    private let recentEmailsKey = "ebt_recent_emails"

    private let lock = NSLock()
    private var cached: EbtSession?
    private let bootstrapFile: URL

    /// Se usa si la respuesta de la API no trae `expiresIn`. Debe seguir a
    /// `ACCESS_TOKEN_TTL_SECONDS` del servidor.
    private static let defaultTtlSeconds: Double = 15 * 60

    private init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        let directory = base.appendingPathComponent("experiencebt", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        bootstrapFile = directory.appendingPathComponent("bootstrap.json")
        cached = readKeychain()
    }

    // MARK: Sesion

    var session: EbtSession? {
        lock.lock()
        defer { lock.unlock() }
        return cached
    }

    var accessToken: String? {
        let token = session?.accessToken
        return (token?.isEmpty ?? true) ? nil : token
    }

    var isSignedIn: Bool { accessToken != nil }

    func save(_ newSession: EbtSession) {
        lock.lock()
        cached = newSession
        lock.unlock()
        if let data = try? JSONEncoder().encode(newSession) {
            writeKeychain(data)
        }
    }

    /// Guarda lo que devolvio `auth/login` o `auth/refresh`.
    ///
    /// Si la respuesta no trae `refreshToken` —la API lo omite cuando no
    /// reconoce al cliente como nativo— se conserva el que ya habia: perderlo
    /// significaria echar al cajero en cuanto caduque el access token.
    func persist(_ auth: AuthResponse) {
        let ttl = Double(auth.expiresIn ?? Int(Self.defaultTtlSeconds))
        let previousRefresh = session?.refreshToken
        save(
            EbtSession(
                accessToken: auth.accessToken,
                refreshToken: auth.refreshToken ?? previousRefresh,
                expiresAtEpochMs: Date().timeIntervalSince1970 * 1000 + ttl * 1000,
                userId: auth.user.id,
                email: auth.user.email,
                role: auth.user.role,
                organizationId: auth.user.organizationId
            )
        )
    }

    /// Token nuevo de la app de boletos: cambia el acceso y conserva de quién es.
    func renovarPrestado(_ acceso: EquipoAcceso) {
        guard var actual = session else { return }
        actual.accessToken = acceso.token
        actual.expiresAtEpochMs = acceso.vence.timeIntervalSince1970 * 1000
        save(actual)
    }

    func clear() {
        lock.lock()
        cached = nil
        lock.unlock()
        deleteKeychain()
        try? FileManager.default.removeItem(at: bootstrapFile)
    }

    // MARK: Bootstrap en disco
    //
    // Para que el segundo arranque pinte la pantalla sin esperar a la red. No es
    // un secreto (son nombres de eventos y permisos), pero se protege hasta el
    // primer desbloqueo por si el telefono se pierde.

    func loadBootstrap() -> BootstrapResponse? {
        guard let data = try? Data(contentsOf: bootstrapFile) else { return nil }
        return try? JSONDecoder().decode(BootstrapResponse.self, from: data)
    }

    func saveBootstrap(_ bootstrap: BootstrapResponse) {
        guard let data = try? JSONEncoder().encode(bootstrap) else { return }
        try? data.write(to: bootstrapFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    // MARK: Correos recientes
    //
    // En una tablet de taquilla se turnan varias personas: un toque rellena el
    // correo y solo queda escribir la contrasena. Sobreviven al cierre de sesion.

    func recentEmails() -> [String] {
        UserDefaults.standard.stringArray(forKey: recentEmailsKey) ?? []
    }

    func rememberEmail(_ email: String) {
        let clean = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !clean.isEmpty else { return }
        let updated = ([clean] + recentEmails().filter { $0 != clean }).prefix(5)
        UserDefaults.standard.set(Array(updated), forKey: recentEmailsKey)
    }

    // MARK: Llavero

    private var baseQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
    }

    private func writeKeychain(_ data: Data) {
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock
        ]
        let status = SecItemUpdate(baseQuery as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var insert = baseQuery
            insert[kSecValueData as String] = data
            insert[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(insert as CFDictionary, nil)
        }
    }

    private func readKeychain() -> EbtSession? {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return try? JSONDecoder().decode(EbtSession.self, from: data)
    }

    private func deleteKeychain() {
        SecItemDelete(baseQuery as CFDictionary)
    }
}
