import Foundation

/// Un solo cliente HTTP para toda la app. Espejo de `ApiClient.kt`.
///
/// El token se lee de `SessionStore` en cada peticion y no se guarda aqui, asi
/// que el token renovado surte efecto sin reconstruir nada. El 401 se
/// intercepta en un unico sitio y se traduce en un intento de renovacion; solo
/// si la renovacion tambien falla se avisa a la interfaz de que la sesion murio.
final class ApiClient: @unchecked Sendable {

    static let shared = ApiClient()

    /// Cabecera que le dice a la API que somos un cliente nativo. Sin ella el
    /// login no devuelve `refreshToken` ni `expiresIn`.
    static let clientPlatformHeader = "X-Client-Platform"
    static let clientPlatform = "ios"

    let baseURL: URL
    private let session: URLSession

    private init() {
        baseURL = ApiUrls.baseURL
        let configuration = URLSessionConfiguration.default
        configuration.timeoutIntervalForRequest = 25
        configuration.timeoutIntervalForResource = 120
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        session = URLSession(configuration: configuration)
    }

    // MARK: Identidad del cliente

    private static let deviceModel: String = {
        var systemInfo = utsname()
        uname(&systemInfo)
        let model = withUnsafeBytes(of: &systemInfo.machine) { buffer -> String in
            String(decoding: buffer.prefix { $0 != 0 }, as: UTF8.self)
        }
        let clean = model.trimmingCharacters(in: .whitespacesAndNewlines)
        return clean.isEmpty ? "iOS" : clean
    }()

    private static let userAgent: String = {
        let version = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0"
        let os = ProcessInfo.processInfo.operatingSystemVersion
        return "ExperienceBT/\(version) (iOS \(os.majorVersion).\(os.minorVersion); \(deviceModel)) URLSession"
    }()

    // MARK: Verbos

    func get(
        _ path: String,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        let request = try buildRequest(path, method: "GET", query: query, headers: headers, authenticated: true)
        return try await perform(request, authenticated: true, allowRefresh: true)
    }

    func post<Body: Encodable>(
        _ path: String,
        body: Body,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        try await send(path, method: "POST", body: body, query: query, headers: headers, authenticated: true)
    }

    /// POST sin cuerpo (logout, revocar sesiones).
    func post(
        _ path: String,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        let request = try buildRequest(path, method: "POST", query: query, headers: headers, authenticated: true)
        return try await perform(request, authenticated: true, allowRefresh: true)
    }

    func put<Body: Encodable>(
        _ path: String,
        body: Body,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        try await send(path, method: "PUT", body: body, query: query, headers: headers, authenticated: true)
    }

    func patch<Body: Encodable>(
        _ path: String,
        body: Body,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        try await send(path, method: "PATCH", body: body, query: query, headers: headers, authenticated: true)
    }

    func delete(
        _ path: String,
        query: [String: String?] = [:],
        headers: [String: String] = [:]
    ) async throws -> Data {
        let request = try buildRequest(path, method: "DELETE", query: query, headers: headers, authenticated: true)
        return try await perform(request, authenticated: true, allowRefresh: true)
    }

    /// Sin token: login y refresh. Nunca dispara la renovacion.
    func postPublic<Body: Encodable>(_ path: String, body: Body) async throws -> Data {
        try await send(path, method: "POST", body: body, query: [:], headers: [:], authenticated: false)
    }

    /// GET sin token: lo que ve cualquiera.
    func getPublic(_ path: String, query: [String: String?] = [:]) async throws -> Data {
        let request = try buildRequest(path, method: "GET", query: query, headers: [:], authenticated: false)
        return try await perform(request, authenticated: false, allowRefresh: false)
    }

    // MARK: Renovacion

    /// La llama `TokenRefresher`, que es quien la serializa. No la llames desde
    /// otro sitio: dos renovaciones simultaneas con el mismo refresh token
    /// disparan la deteccion de reuso del servidor, que revoca TODAS las
    /// sesiones del usuario.
    func refreshSession(refreshToken: String) async throws -> AuthResponse {
        let data = try await postPublic("auth/refresh", body: RefreshRequest(refreshToken: refreshToken))
        return try Self.decode(data)
    }

    // MARK: Construccion y envio

    private func send<Body: Encodable>(
        _ path: String,
        method: String,
        body: Body,
        query: [String: String?],
        headers: [String: String],
        authenticated: Bool
    ) async throws -> Data {
        var request = try buildRequest(path, method: method, query: query, headers: headers, authenticated: authenticated)
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        do {
            request.httpBody = try JSONEncoder().encode(body)
        } catch {
            throw ApiError.decoding("No se pudo preparar la petición: \(error.localizedDescription)")
        }
        return try await perform(request, authenticated: authenticated, allowRefresh: authenticated)
    }

    private func buildRequest(
        _ path: String,
        method: String,
        query: [String: String?],
        headers: [String: String],
        authenticated: Bool
    ) throws -> URLRequest {
        let cleanPath = path.hasPrefix("/") ? String(path.dropFirst()) : path
        guard var components = URLComponents(
            url: baseURL.appendingPathComponent(cleanPath),
            resolvingAgainstBaseURL: false
        ) else {
            throw ApiError.invalidURL
        }
        // Los nulos y los vacios no se mandan: la API trata `?eventId=` como
        // filtro vacio y devuelve cero filas.
        let items = query
            .compactMap { key, value -> URLQueryItem? in
                guard let value, !value.isEmpty else { return nil }
                return URLQueryItem(name: key, value: value)
            }
            .sorted { $0.name < $1.name }
        if !items.isEmpty { components.queryItems = items }
        guard let url = components.url else { throw ApiError.invalidURL }

        var request = URLRequest(url: url)
        request.httpMethod = method
        // La IA que lee el arte tarda más que cualquier otra llamada.
        if cleanPath.hasSuffix("arte/interpretar") { request.timeoutInterval = 90 }
        // En la puerta hay fila: si a los 8 s no contesta, la lectura se guarda y se reenvía con la misma clave.
        if cleanPath == "access/scan" { request.timeoutInterval = 8 }
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Self.clientPlatform, forHTTPHeaderField: Self.clientPlatformHeader)
        request.setValue(Self.userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue(Self.deviceModel, forHTTPHeaderField: "X-Device-Model")
        request.setValue(UUID().uuidString, forHTTPHeaderField: "X-Correlation-Id")
        for (name, value) in headers {
            request.setValue(value, forHTTPHeaderField: name)
        }
        if authenticated, let token = SessionStore.shared.accessToken {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return request
    }

    /// Manda la peticion y, ante un 401, renueva UNA vez y reintenta.
    ///
    /// El reintento no vuelve a entrar aqui con `allowRefresh`: si el segundo
    /// intento tambien da 401, la sesion esta muerta y hay que ir al login.
    private func perform(_ request: URLRequest, authenticated: Bool, allowRefresh: Bool) async throws -> Data {
        let staleToken = request.value(forHTTPHeaderField: "Authorization")
            .flatMap { $0.hasPrefix("Bearer ") ? String($0.dropFirst("Bearer ".count)) : nil }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw ApiError.transport(error)
        }

        guard let http = response as? HTTPURLResponse else {
            throw ApiError.http(-1, "Respuesta inválida del servidor")
        }
        let bodyText = String(data: data, encoding: .utf8)

        if http.statusCode == 401, authenticated, let staleToken, !staleToken.isEmpty {
            if allowRefresh, let fresh = await TokenRefresher.shared.refresh(staleToken: staleToken) {
                var retry = request
                retry.setValue("Bearer \(fresh)", forHTTPHeaderField: "Authorization")
                return try await perform(retry, authenticated: true, allowRefresh: false)
            }
            SessionEvents.notifyExpired()
            throw ApiError.http(401, bodyText)
        }

        guard (200..<300).contains(http.statusCode) else {
            throw ApiError.http(http.statusCode, bodyText)
        }
        return data
    }

    // MARK: Decodificacion

    static func decode<T: Decodable>(_ data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw ApiError.decoding("\(T.self): \(error.localizedDescription)")
        }
    }

    /// Decodifica `[T]` de una respuesta que puede venir como array pelado o
    /// envuelta (`{items|data|results|rows: [...]}`).
    static func decodeList<T: Decodable>(_ data: Data) throws -> [T] {
        if let array = try? JSONDecoder().decode([T].self, from: data) { return array }
        guard let root = try? JSONDecoder().decode(AnyJSON.self, from: data),
              let object = root.objectValue else {
            throw ApiError.decoding("[\(T.self)]")
        }
        for key in ["items", "data", "results", "rows"] {
            guard let nested = object[key], nested.arrayValue != nil else { continue }
            guard let nestedData = try? JSONEncoder().encode(nested),
                  let array = try? JSONDecoder().decode([T].self, from: nestedData) else { continue }
            return array
        }
        return []
    }
}
