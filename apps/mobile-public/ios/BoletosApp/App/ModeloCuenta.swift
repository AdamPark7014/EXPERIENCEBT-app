import EquipoKit
import Foundation

/// Cuenta entre teléfonos (ola 3 §3.1). Las cuentas son de toda la plataforma: se habla con el host de la app.
extension Modelo {
    private var apiCuenta: Api { apiDe(hostCasa) }

    /// Abre sesión con lo que devolvió `/auth/login` o `/auth/register` y trae las compras de la cuenta.
    func abrirSesion(_ r: [String: Any]) async throws {
        guard let s = Sesion.deApi(r) else { throw ApiError(status: -1, mensaje: "La respuesta del servidor no se pudo leer.") }
        if let a = r["accessToken"] as? String, !a.isEmpty { accesoCuenta = (a, Self.vence(r)) }
        BovedaSesion.guardar(s)
        verComoPublico = false
        cuenta = s
        await sincronizarCuenta()
    }

    func entrar(correo: String, contrasena: String, codigo: String? = nil) async throws {
        try await abrirSesion(try await apiCuenta.entrar(correo: correo, contrasena: contrasena, codigo: codigo))
    }

    /// Accesos que el servidor puede atender; los demás no se dibujan.
    func accesosExternos() async -> Set<String> {
        if demoCliente || ProcessInfo.processInfo.arguments.contains("-demo") { return ["google", "apple"] }
        return (try? await apiCuenta.accesos()) ?? []
    }

    func urlAcceso(_ proveedor: String, verificador: String) -> URL? {
        var c = URLComponents()
        c.scheme = "https"
        c.host = hostCasa
        c.path = "/api/v1/auth/oauth/\(proveedor)/start"
        c.queryItems = [
            URLQueryItem(name: "return_to", value: "\(AccesoExterno.esquema)://cuenta"),
            URLQueryItem(name: "code_challenge", value: AccesoExterno.reto(verificador)),
        ]
        return c.url
    }

    func terminarAcceso(ticket: String, verificador: String) async throws {
        try await abrirSesion(try await apiCuenta.canjearAcceso(ticket: ticket, verificador: verificador))
    }

    func entrarConApple(token: String, nonce: String, nombre: String?, apellido: String?) async throws {
        try await abrirSesion(try await apiCuenta.entrarConApple(token: token, nonce: nonce, nombre: nombre, apellido: apellido))
    }

    func registrarCuenta(nombre: String, apellido: String, correo: String, contrasena: String) async throws {
        try await abrirSesion(try await apiCuenta.registrar(nombre: nombre, apellido: apellido, correo: correo, contrasena: contrasena))
    }

    func olvideContrasena(_ correo: String) async throws {
        try await apiCuenta.olvideContrasena(correo: correo)
    }

    /// Cierra la sesión en el servidor y en el teléfono. Los boletos guardados se quedan.
    func salirCuenta() {
        guard let s = cuenta else { return }
        cerrarSesionLocal()
        let api = apiCuenta
        Task { try? await api.salirSesion(s.refresh) }
    }

    /// Baja de la cuenta (pide la contraseña si la cuenta tiene una). Los boletos de este teléfono siguen abriendo.
    func borrarCuenta(contrasena: String?) async throws {
        guard let a = await accesoVigente() else { throw ApiError(status: 401, mensaje: "Tu sesión venció. Entra otra vez.") }
        try await apiCuenta.borrarCuenta(acceso: a, contrasena: contrasena)
        cerrarSesionLocal()
    }

    func cerrarSesionLocal() {
        BovedaSesion.borrar()
        accesoCuenta = nil
        cuenta = nil
        trabajo = nil
        verComoPublico = false
        EquipoSesion.olvidar()
        buzon = BuzonTransferencias()
    }

    /// Liga a la cuenta lo que tiene el teléfono y baja lo que la cuenta tiene en otros teléfonos; las compras nuevas
    /// bajan sus pases como si se abriera el enlace del correo.
    func sincronizarCuenta() async {
        guard !demoCliente, !cuentaDemo, cuenta != nil, !sincronizandoCuenta else { return }
        sincronizandoCuenta = true
        defer { sincronizandoCuenta = false }
        guard let a = await accesoVigente() else { return }
        await ligarPendientes(a)
        if let u = try? await apiCuenta.miCuenta(acceso: a), var s = cuenta {
            s.verificada = (u["emailVerified"] as? Bool) ?? s.verificada
            s.conClave = (u["hasPassword"] as? Bool) ?? s.conClave
            s.rol = (u["role"] as? String) ?? s.rol
            if s != cuenta {
                BovedaSesion.guardar(s)
                cuenta = s
            }
        }
        if plataforma, cuenta?.puesto.trabaja == true, let o = try? await apiCuenta.trabajo(acceso: a) { trabajo = Trabajo.leer(o, host: hostCasa) }
        await sincronizarRecibidos(a)
        guard let arr = try? await apiCuenta.comprasDeCuenta(acceso: a) else { return }
        var nuevas: [String] = []
        for o in ComprasCuenta.leer(arr, permitido: { Build.permitido($0) }) {
            if let ya = ordenes.first(where: { $0.publicId == o.publicId }) {
                if ya.enlaceVencido == true || ya.token.isEmpty {
                    actualizar(o.publicId) { $0.token = o.token; $0.enlaceVencido = nil }
                }
            } else {
                guardar(o)
                nuevas.append(o.publicId)
            }
        }
        if !nuevas.isEmpty { BovedaSesion.ligadas.formUnion(nuevas) }
        ultimaSincroniaCuenta = .now
        for id in nuevas { await sincronizar(id, forzar: true) }
    }

    /// Compras nuevas del teléfono (recién pagadas o pegadas) se ligan solas si hay sesión.
    func ligarCompras() async {
        guard cuenta != nil, let a = await accesoVigente() else { return }
        await ligarPendientes(a)
    }

    private func ligarPendientes(_ a: String) async {
        let ya = BovedaSesion.ligadas
        let pendientes = ordenes.filter { !$0.token.isEmpty && !ya.contains($0.publicId) }
        guard !pendientes.isEmpty else { return }
        do {
            try await apiCuenta.ligarCompras(acceso: a, ordenes: pendientes.map { ($0.publicId, $0.token) })
            BovedaSesion.ligadas = ya.union(pendientes.map(\.publicId))
        } catch {
            // Sin red: se intenta en la siguiente apertura.
        }
    }

    /// El permiso que usan los módulos de trabajo. El refresh se queda aquí: dos dueños lo quemarían.
    func accesoEquipo() async -> EquipoAcceso? {
        guard let token = await accesoVigente() else { return nil }
        return EquipoAcceso(token: token, vence: accesoCuenta?.vence ?? .now.addingTimeInterval(600))
    }

    /// Access vigente; si venció se renueva con el refresh (que rota: una sola renovación a la vez). Refresh
    /// inválido: se cierra la sesión.
    func accesoVigente() async -> String? {
        if let a = accesoCuenta, a.vence.timeIntervalSinceNow > 60 { return a.token }
        if let enCurso = renovandoSesion { return await enCurso.value }
        guard let s = cuenta else { return nil }
        let api = apiCuenta
        let tarea = Task<String?, Never> { [weak self] in
            do {
                let r = try await api.renovarSesion(s.refresh)
                guard let self, let nueva = Sesion.deApi(r, anterior: s) else { return nil }
                BovedaSesion.guardar(nueva)
                self.cuenta = nueva
                guard let a = r["accessToken"] as? String, !a.isEmpty else { return nil }
                self.accesoCuenta = (a, Self.vence(r))
                return a
            } catch let e as ApiError where e.status == 401 || e.status == 403 {
                self?.cerrarSesionLocal()
                self?.aviso = "Tu sesión venció. Entra otra vez para ver tus compras en otros teléfonos."
                return nil
            } catch {
                return nil
            }
        }
        renovandoSesion = tarea
        let a = await tarea.value
        renovandoSesion = nil
        return a
    }

    private static func vence(_ r: [String: Any]) -> Date {
        let s = (r["expiresIn"] as? Double) ?? Double((r["expiresIn"] as? Int) ?? 900)
        return Date.now.addingTimeInterval(min(max(s, 60), 3600))
    }

    static func mensajeCuenta(_ error: Error) -> String {
        guard let e = error as? ApiError else { return "No pudimos completar la operación." }
        switch e.status {
        case 0: return e.mensaje
        case 401: return e.codigo == "TWO_FACTOR_BROKEN" ? e.mensaje : "Correo o contraseña incorrectos."
        case 403: return "Demasiados intentos. Espera unos minutos o elige una contraseña nueva."
        case 409: return "Ya hay una cuenta con ese correo. Entra con tu contraseña."
        case 429: return "Demasiados intentos. Espera un minuto."
        case 400: return "Revisa tu correo y que la contraseña tenga al menos 8 caracteres."
        default: return e.mensaje
        }
    }
}
