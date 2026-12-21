import AuthenticationServices
import SwiftUI

/// Cuenta del comprador (ola 3 §3.1): con sesión, las compras de este teléfono quedan en la cuenta y las de otros
/// teléfonos llegan solas a «Mis boletos». Es opcional: comprar sigue sin registrarse.
struct HojaCuenta: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let s = modelo.cuenta { ConSesion(sesion: s) } else { SinSesion() }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }
}

private enum Estado: Equatable { case nada, enviando, correoEnviado, error(String) }

private struct SinSesion: View {
    enum Modo { case entrar, crear, olvide }
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var modo: Modo = .entrar
    @State private var correo = ""
    @State private var contrasena = ""
    @State private var nombre = ""
    @State private var apellido = ""
    @State private var intento = false
    @State private var estado: Estado = .nada
    @State private var accesos: Set<String> = []
    /// El verificador de este intento con Google o el nonce de Apple.
    @State private var secreto = ""
    @Environment(\.webAuthenticationSession) private var ventana

    private var correoOk: Bool { correo.trimmingCharacters(in: .whitespaces).range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }
    private var claveOk: Bool { (8...128).contains(contrasena.count) }
    private var nombreOk: Bool { !nombre.trimmingCharacters(in: .whitespaces).isEmpty }

    var body: some View {
        Text(titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .accessibilityAddTraits(.isHeader)
            .task { accesos = await modelo.accesosExternos() }
        Text(subtitulo).font(Tipo.secundario()).foregroundStyle(p.apagado)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Medida.xs)

        if modo != .olvide, !accesos.isEmpty { externos }

        VStack(spacing: Medida.m) {
            if modo == .crear {
                Campo(titulo: "Nombre", texto: $nombre, error: intento && !nombreOk ? "Escribe tu nombre" : nil)
                    .textContentType(.givenName).textInputAutocapitalization(.words)
                Campo(titulo: "Apellido (opcional)", texto: $apellido, error: nil)
                    .textContentType(.familyName).textInputAutocapitalization(.words)
            }
            Campo(titulo: "Correo", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                .submitLabel(modo == .olvide ? .send : .next)
                .onSubmit { if modo == .olvide { enviar() } }
            if modo != .olvide {
                CampoClave(titulo: modo == .crear ? "Contraseña (mínimo 8)" : "Contraseña", texto: $contrasena,
                           error: intento && !claveOk ? "Al menos 8 caracteres" : nil, nueva: modo == .crear)
                    .onSubmit(enviar)
            }
        }
        .padding(.top, Medida.xl)
        .onChange(of: correo) { _, _ in if estado != .enviando { estado = .nada } }

        BotonPrimario(texto: boton, cargando: estado == .enviando, accion: enviar)
            .padding(.top, Medida.xl)

        switch estado {
        case .correoEnviado:
            FranjaInfo(icono: "envelope.badge", titulo: "Revisa tu correo",
                       detalle: "Si hay una cuenta con ese correo, te llegó el enlace. Búscalo también en Spam y Promociones.")
                .padding(.top, Medida.l)
        case let .error(m):
            Label(m, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error).padding(.top, Medida.m)
        default:
            EmptyView()
        }

        VStack(alignment: .leading, spacing: 0) {
            switch modo {
            case .entrar:
                BotonTexto(texto: "Crear cuenta") { cambiar(.crear) }
                BotonTexto(texto: "Olvidé mi contraseña") { cambiar(.olvide) }
            default:
                BotonTexto(texto: "Ya tengo cuenta") { cambiar(.entrar) }
            }
        }
        .padding(.leading, -Medida.m)
        .padding(.top, Medida.l)

        Grupo(pie: "Comprar no necesita cuenta. Tus boletos guardados abren sin señal con o sin sesión.") {
            FilaGrupo(icono: "iphone.radiowaves.left.and.right", titulo: "Tus compras te siguen",
                      detalle: "Las de este teléfono se guardan en tu cuenta al entrar")
        }
        .padding(.top, Medida.xl)
    }

    /// Apple y Google con el mismo peso (App Store 4.8) y sus propias reglas de marca; debajo, el correo.
    private var externos: some View {
        VStack(spacing: Medida.m) {
            if accesos.contains("apple") {
                SignInWithAppleButton(.continue) { pedido in
                    secreto = AccesoExterno.verificador()
                    pedido.requestedScopes = [.fullName, .email]
                    pedido.nonce = AccesoExterno.sha256Hex(secreto)
                } onCompletion: { apple($0) }
                    .signInWithAppleButtonStyle(p.oscuro ? .white : .black)
                    .frame(height: Medida.boton)
                    .clipShape(Capsule())
            }
            if accesos.contains("google") {
                Button(action: google) {
                    HStack(spacing: Medida.m) {
                        Image("google").resizable().frame(width: 20, height: 20).accessibilityHidden(true)
                        Text("Continuar con Google").lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .font(Tipo.boton()).foregroundStyle(p.texto)
                    .frame(maxWidth: .infinity, minHeight: Medida.boton)
                    .background(Capsule().fill(p.superficie))
                    .overlay(Capsule().strokeBorder(p.linea, lineWidth: 1))
                    .contentShape(Capsule())
                }
                .buttonStyle(Presionable())
            }
            HStack(spacing: Medida.m) {
                Rectangle().fill(p.linea).frame(height: 1)
                Text("o con tu correo").font(Tipo.secundario()).foregroundStyle(p.apagado).fixedSize()
                Rectangle().fill(p.linea).frame(height: 1)
            }
            .padding(.top, Medida.xs)
        }
        .disabled(estado == .enviando)
        .padding(.top, Medida.xl)
    }

    private func google() {
        let v = AccesoExterno.verificador()
        guard let url = modelo.urlAcceso("google", verificador: v) else { return }
        estado = .nada
        Task {
            do {
                let regreso = try await ventana.authenticate(using: url, callbackURLScheme: AccesoExterno.esquema)
                switch AccesoExterno.leer(regreso) {
                case let .boleto(t):
                    estado = .enviando
                    try await modelo.terminarAcceso(ticket: t, verificador: v)
                    estado = .nada
                case let .fallo(motivo):
                    if let m = AccesoExterno.mensaje(motivo) { estado = .error(m) }
                }
            } catch let e as ASWebAuthenticationSessionError where e.code == .canceledLogin {
                estado = .nada
            } catch {
                fallo(error)
            }
        }
    }

    private func apple(_ r: Result<ASAuthorization, Error>) {
        switch r {
        case let .success(a):
            guard let c = a.credential as? ASAuthorizationAppleIDCredential, let d = c.identityToken,
                  let token = String(data: d, encoding: .utf8) else { estado = .error(AccesoExterno.mensaje("") ?? ""); return }
            estado = .enviando
            Task {
                do {
                    try await modelo.entrarConApple(token: token, nonce: secreto, nombre: c.fullName?.givenName, apellido: c.fullName?.familyName)
                    estado = .nada
                } catch {
                    fallo(error)
                }
            }
        case let .failure(e):
            // Cerrar la hoja de Apple no es un error.
            if (e as? ASAuthorizationError)?.code != .canceled { estado = .error(AccesoExterno.mensaje("") ?? "") }
        }
    }

    /// El 401 de estos accesos trae su propio motivo; el del correo dice «contraseña incorrecta».
    private func fallo(_ e: Error) {
        if let a = e as? ApiError, a.status == 401 { estado = .error(a.mensaje) }
        else if e is ApiError { estado = .error(Modelo.mensajeCuenta(e)) }
        else { estado = .error(AccesoExterno.mensaje("") ?? "") }
    }

    private var titulo: String {
        switch modo { case .entrar: "Tu cuenta"; case .crear: "Crear cuenta"; case .olvide: "Elegir contraseña" }
    }

    private var subtitulo: String {
        modo == .olvide
            ? "Te mandamos un enlace para elegir una contraseña nueva. Al abrirlo, tu correo queda confirmado y aparecen todas las compras hechas con él."
            : "Tus boletos en cualquier teléfono. Si cambias o pierdes el tuyo, entras con tu correo y ahí están."
    }

    private var boton: String {
        switch modo { case .entrar: "Entrar"; case .crear: "Crear cuenta"; case .olvide: "Enviar enlace" }
    }

    private func cambiar(_ m: Modo) { modo = m; intento = false; estado = .nada }

    private func enviar() {
        intento = true
        guard estado != .enviando, correoOk else { return }
        if modo != .olvide && !claveOk { return }
        if modo == .crear && !nombreOk { return }
        estado = .enviando
        Task {
            do {
                switch modo {
                case .entrar: try await modelo.entrar(correo: correo, contrasena: contrasena)
                case .crear: try await modelo.registrarCuenta(nombre: nombre, apellido: apellido, correo: correo, contrasena: contrasena)
                case .olvide:
                    try await modelo.olvideContrasena(correo)
                    estado = .correoEnviado
                    return
                }
                estado = .nada
            } catch let e as ApiError where modo == .olvide && e.status == 429 {
                estado = .error("Ya te lo enviamos. Espera unos minutos y revisa Spam.")
            } catch {
                estado = .error(Modelo.mensajeCuenta(error))
            }
        }
    }
}

private struct ConSesion: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    let sesion: Sesion
    @State private var correoEnviado = false
    @State private var borrar = false
    @State private var clave = ""
    @State private var borrando = false
    @State private var errorBorrar: String?

    var body: some View {
        Text(sesion.nombre.isEmpty ? "Tu cuenta" : sesion.nombre).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
            .accessibilityAddTraits(.isHeader)
        Text(sesion.correo).font(Tipo.secundario()).foregroundStyle(p.apagado).padding(.top, Medida.xs)

        Grupo(pie: "Lo que compres con la app queda en tu cuenta. Entra con este correo en otro teléfono y tus boletos aparecen ahí.") {
            Button { Task { await modelo.sincronizarCuenta() } } label: {
                FilaGrupo(icono: "arrow.triangle.2.circlepath", titulo: modelo.sincronizandoCuenta ? "Actualizando…" : "Traer mis compras",
                          detalle: "De otros teléfonos y de la web", accesorio: modelo.sincronizandoCuenta ? .ninguno : .flecha)
            }
            .buttonStyle(PresionFila())
            .disabled(modelo.sincronizandoCuenta)
        }
        .padding(.top, Medida.xl)

        if !sesion.verificada {
            Grupo(titulo: "¿Compraste antes sin cuenta?",
                  pie: "Te mandamos un enlace a \(sesion.correo). Al abrirlo eliges contraseña, tu correo queda confirmado y aparecen las compras hechas con él.") {
                Button {
                    Task {
                        try? await modelo.olvideContrasena(sesion.correo)
                        correoEnviado = true
                    }
                } label: {
                    FilaGrupo(icono: correoEnviado ? "envelope.badge" : "checkmark.seal",
                              titulo: correoEnviado ? "Enlace enviado. Revisa tu correo" : "Confirmar mi correo",
                              accesorio: correoEnviado ? .ninguno : .flecha)
                }
                .buttonStyle(PresionFila())
                .disabled(correoEnviado)
            }
            .padding(.top, Medida.l)
        }

        BoletosRecibidos().padding(.top, Medida.xl)

        Grupo {
            Button {
                modelo.salirCuenta()
                modelo.aviso = "Sesión cerrada"
            } label: {
                FilaGrupo(icono: "rectangle.portrait.and.arrow.right", titulo: "Cerrar sesión", detalle: "Tus boletos se quedan en este teléfono")
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            Button { borrar = true } label: {
                FilaGrupo(icono: "trash", titulo: "Eliminar mi cuenta")
            }
            .buttonStyle(PresionFila())
        }
        .padding(.top, Medida.l)
        .alert("¿Eliminar tu cuenta?", isPresented: $borrar) {
            if sesion.conClave != false { SecureField("Tu contraseña", text: $clave).textContentType(.password) }
            Button("Eliminar", role: .destructive) { eliminar() }
            Button("Cancelar", role: .cancel) { clave = "" }
        } message: {
            Text("Se borran tu cuenta y tus datos. Tus compras siguen siendo válidas y los boletos de este teléfono siguen abriendo.")
        }
        if borrando {
            ProgressView().frame(maxWidth: .infinity).padding(.top, Medida.l)
        }
        if let errorBorrar {
            Label(errorBorrar, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error).padding(.top, Medida.m)
        }
    }

    private func eliminar() {
        let c = clave
        clave = ""
        let pideClave = sesion.conClave != false
        guard !pideClave || c.count >= 8 else { errorBorrar = "Escribe tu contraseña para eliminar la cuenta."; return }
        borrando = true
        errorBorrar = nil
        Task {
            defer { borrando = false }
            do {
                try await modelo.borrarCuenta(contrasena: pideClave ? c : nil)
                modelo.aviso = "Cuenta eliminada. Tus boletos siguen en este teléfono."
                cerrar()
            } catch let e as ApiError where e.status == 401 || e.status == 403 {
                errorBorrar = "La contraseña no coincide."
            } catch {
                errorBorrar = Modelo.mensajeCuenta(error)
            }
        }
    }
}

/// Contraseña con «mostrar», del mismo estilo que `Campo`.
private struct CampoClave: View {
    @Environment(\.paleta) private var p
    let titulo: String
    @Binding var texto: String
    let error: String?
    var nueva = false
    @State private var ver = false

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            HStack(spacing: Medida.s) {
                Group {
                    if ver { TextField(titulo, text: $texto) } else { SecureField(titulo, text: $texto) }
                }
                .textContentType(nueva ? .newPassword : .password)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
                .font(Tipo.cuerpo()).foregroundStyle(p.texto)
                Button { ver.toggle() } label: {
                    Image(systemName: ver ? "eye.slash" : "eye").foregroundStyle(p.apagado).frame(width: Medida.toque, height: Medida.toque)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(ver ? "Ocultar contraseña" : "Mostrar contraseña")
            }
            .padding(.leading, Medida.l).padding(.trailing, Medida.xs).frame(minHeight: Medida.boton)
            .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
            .overlay {
                if error != nil {
                    RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.error, lineWidth: 1.5)
                }
            }
            if let error { Text(error).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }
}
