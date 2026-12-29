import AuthenticationServices
import SwiftUI
import UIKit

/// Tu cuenta, a pantalla completa. Sin sesión: la bienvenida con Apple, Google o correo. Con sesión: quién eres, tus
/// boletos en números, lo que te enviaron y lo que se puede ajustar. Es opcional: comprar sigue sin registrarse.
struct HojaCuenta: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        @Bindable var m = modelo
        Group {
            // La app ExperienceBT tiene la cuenta en su pestaña: esta hoja solo es para entrar.
            if let s = modelo.cuenta, !modelo.plataforma { ConSesion(sesion: s) } else { SinSesion() }
        }
        .onChange(of: modelo.cuenta != nil) { _, entro in
            if entro, modelo.plataforma {
                modelo.cuentaAbierta = false
                modelo.pestana = .cuenta
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { p.fondo.ignoresSafeArea() }
        .mensajeFlotante($m.aviso)
    }
}

private enum Estado: Equatable { case nada, enviando, correoEnviado, error(String) }

private struct SinSesion: View {
    @Environment(\.ancho) private var ancho
    enum Modo { case entrar, crear, olvide }
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.accessibilityReduceMotion) private var quieto
    #if DEBUG
    /// Capturas: `-pantalla cuenta-correo` abre el formulario.
    @State private var conCorreo = ["cuenta-correo", "cuenta-codigo"].contains(UserDefaults.standard.string(forKey: "pantalla") ?? "")
    @State private var pideCodigo = UserDefaults.standard.string(forKey: "pantalla") == "cuenta-codigo"
    #else
    @State private var conCorreo = false
    /// La cuenta tiene verificación en dos pasos: falta su código.
    @State private var pideCodigo = false
    #endif
    @State private var codigo = ""
    @State private var errorCodigo: String?
    @FocusState private var enCodigo: Bool
    @State private var modo: Modo = .entrar
    @State private var correo = ""
    @State private var contrasena = ""
    @State private var nombre = ""
    @State private var apellido = ""
    @State private var intento = false
    @State private var estado: Estado = .nada
    /// Accesos que el servidor atiende; `nil` mientras contesta.
    @State private var accesos: Set<String>?
    /// El verificador de este intento con Google o el nonce de Apple.
    @State private var secreto = ""
    @Environment(\.webAuthenticationSession) private var ventana

    private var correoOk: Bool { correo.trimmingCharacters(in: .whitespaces).range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }
    private var claveOk: Bool { (8...128).contains(contrasena.count) }
    private var nombreOk: Bool { !nombre.trimmingCharacters(in: .whitespaces).isEmpty }

    var body: some View {
        Group {
            if conCorreo { formulario } else { bienvenida }
        }
        .task { accesos = await modelo.accesosExternos() }
    }

    // MARK: Bienvenida

    private let alto: CGFloat = 54
    private let gris = Color(hex: 0x22252D)

    /// Foto a sangre y los accesos abajo. Siempre oscura, sin cambiar el esquema de la ventana (como el boleto).
    private var bienvenida: some View {
        GeometryReader { g in
            ScrollView {
                VStack(alignment: .leading, spacing: Medida.m) {
                    Spacer(minLength: Medida.xxl)
                    Text("Tus boletos,\nen cualquier teléfono")
                        .font(Tipo.heroe(40)).tracking(Tipo.apretado(40)).foregroundStyle(Color.white)
                        .minimumScaleFactor(0.7)
                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    Text("Entra una vez y quedan guardados contigo.")
                        .font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xD5D8DF))
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.bottom, Medida.m)
                    externos
                    Button { cambiarVista(true) } label: {
                        capsula(relleno: soloCorreo ? .white : .clear, borde: !soloCorreo) {
                            Text("Usar mi correo").foregroundStyle(soloCorreo ? Color.black : Color.white)
                        }
                    }
                    .buttonStyle(Presionable())
                    if case let .error(m) = estado {
                        Label(m, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(Color(hex: 0xFF8A80))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Button { cerrar() } label: {
                        Text("Seguir sin cuenta").font(Tipo.renglon()).foregroundStyle(Color.white)
                            .frame(maxWidth: .infinity, minHeight: Medida.toque).contentShape(Rectangle())
                    }
                    .buttonStyle(Presionable())
                }
                .padding(.horizontal, 22).padding(.bottom, Medida.s)
                .columna(480)
                .frame(minHeight: g.size.height, alignment: ancho.grande ? .center : .bottom)
            }
            .scrollBounceBehavior(.basedOnSize)
            .disabled(estado == .enviando)
            .overlay { if estado == .enviando { ProgressView().controlSize(.large).tint(.white) } }
        }
        .background { fondoFoto }
        .environment(\.colorScheme, .dark)
        // Con la app en claro, las letras negras de la barra de estado quedarían sobre la foto oscura.
        .statusBarHidden(!p.oscuro)
    }

    private var fondoFoto: some View {
        GeometryReader { g in
            Color.black
                .overlay(alignment: .top) {
                    Color.clear.frame(height: g.size.height * 0.64)
                        .overlay { Image("entrar_gente").resizable().scaledToFill() }
                        .clipped()
                }
                .overlay {
                    LinearGradient(stops: [
                        .init(color: .black.opacity(0.13), location: 0.1),
                        .init(color: .black.opacity(0.8), location: 0.46),
                        .init(color: .black, location: 0.63),
                    ], startPoint: .top, endPoint: .bottom)
                }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    /// El servidor contestó y no atiende ni Apple ni Google: el correo es el acceso principal.
    private var soloCorreo: Bool { accesos?.isEmpty ?? false }

    private func capsula<C: View>(relleno: Color, borde: Bool = false, @ViewBuilder _ contenido: () -> C) -> some View {
        contenido()
            .font(Tipo.boton()).lineLimit(1).minimumScaleFactor(0.7)
            .padding(.horizontal, Medida.l)
            .frame(maxWidth: .infinity, minHeight: alto)
            .background(Capsule().fill(relleno))
            .overlay { if borde { Capsule().strokeBorder(Color.white.opacity(0.4), lineWidth: 1.5) } }
            .contentShape(Capsule())
    }

    /// Apple y Google con el mismo peso (App Store 4.8) y sus propias reglas de marca; debajo, el correo.
    @ViewBuilder private var externos: some View {
        if let accesos {
            if accesos.contains("apple") {
                SignInWithAppleButton(.continue) { pedido in
                    secreto = AccesoExterno.verificador()
                    pedido.requestedScopes = [.fullName, .email]
                    pedido.nonce = AccesoExterno.sha256Hex(secreto)
                } onCompletion: { apple($0) }
                    .signInWithAppleButtonStyle(.white)
                    .frame(height: alto)
                    .clipShape(Capsule())
            }
            if accesos.contains("google") {
                Button(action: google) {
                    capsula(relleno: gris) {
                        HStack(spacing: Medida.m) {
                            Image("google").resizable().frame(width: 20, height: 20).accessibilityHidden(true)
                            Text("Continuar con Google").foregroundStyle(Color.white)
                        }
                    }
                }
                .buttonStyle(Presionable())
            }
        } else {
            // Mientras contesta el servidor, su lugar: los botones no brincan al aparecer.
            ForEach(0..<2, id: \.self) { _ in Capsule().fill(Color.white.opacity(0.1)).frame(height: alto) }
                .accessibilityHidden(true)
        }
    }

    // MARK: Con correo

    private var formulario: some View {
        GeometryReader { g in
            ScrollView {
                VStack(spacing: 0) {
                    cabecera(sobre: g.safeAreaInsets.top)
                    hoja
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .ignoresSafeArea(.container, edges: .top)
        }
        .background { p.superficie.ignoresSafeArea() }
        .statusBarHidden(!p.oscuro)
    }

    /// Título sobre la foto, con el borde redondo de la hoja abajo.
    private func cabecera(sobre: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            CarteraCirculoBoton(icono: "chevron.left", etiqueta: "Atrás", vidrio: true) { cambiarVista(false) }
                .padding(.leading, -2)
            Text(titulo).font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(Color.white)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, 72)
            Text(subtitulo).font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0xD5D8DF))
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, Medida.xs)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Medida.margen).padding(.top, sobre + Medida.s).padding(.bottom, 44)
        .columna(520)
        .background {
            Color.black
                .overlay { Image("entrar_gente").resizable().scaledToFill() }
                .overlay { LinearGradient(colors: [.black.opacity(0.3), .black.opacity(0.82)], startPoint: .top, endPoint: .bottom) }
                .clipped()
                .accessibilityHidden(true)
        }
        .overlay(alignment: .bottom) {
            UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous)
                .fill(p.superficie).frame(height: 26)
        }
    }

    private var hoja: some View {
        VStack(alignment: .leading, spacing: 0) {
            campos
                .onChange(of: correo) { _, _ in if estado != .enviando { estado = .nada; olvidarCodigo() } }
                .onChange(of: contrasena) { _, _ in if estado != .enviando { olvidarCodigo() } }

            BotonPrimario(texto: boton, cargando: estado == .enviando, accion: enviar)
                .padding(.top, Medida.xl)

            switch estado {
            case .correoEnviado:
                FranjaInfo(icono: "envelope.badge", titulo: "Revisa tu correo",
                           detalle: "Si hay una cuenta con ese correo, te llegó el enlace. Búscalo también en Spam y Promociones.")
                    .padding(.top, Medida.l)
            case let .error(m):
                Label(m, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, Medida.m)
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
        }
        .padding(.horizontal, Medida.margen).padding(.top, Medida.xs).padding(.bottom, Medida.xl)
        .columna(520)
    }

    private var campos: some View {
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
            if modo == .entrar, pideCodigo {
                VStack(alignment: .leading, spacing: Medida.xs) {
                    Campo(titulo: "Código de verificación", texto: $codigo,
                          error: errorCodigo ?? (intento && codigo.isEmpty ? "Escribe el código" : nil))
                        .textContentType(.oneTimeCode).textInputAutocapitalization(.characters).autocorrectionDisabled()
                        .submitLabel(.go).focused($enCodigo).onSubmit(enviar)
                        .onChange(of: codigo) { _, nuevo in if !nuevo.isEmpty { errorCodigo = nil } }
                    Text("El de tu app de autenticación o uno de respaldo").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
            }
        }
    }

    private func cambiarVista(_ alCorreo: Bool) {
        cambiar(.entrar)
        withAnimation(Movimiento.corto(quieto)) { conCorreo = alCorreo }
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
        switch modo { case .entrar: "Entra con tu correo"; case .crear: "Crea tu cuenta"; case .olvide: "Elige una contraseña" }
    }

    private var subtitulo: String {
        switch modo {
        case .entrar: "Tus boletos te siguen a cualquier teléfono."
        case .crear: "Comprar no la necesita: sirve para que tus boletos te sigan."
        case .olvide: "Te mandamos un enlace para elegir una nueva. Al abrirlo, tu correo queda confirmado y aparecen tus compras."
        }
    }

    private var boton: String {
        switch modo { case .entrar: "Entrar"; case .crear: "Crear cuenta"; case .olvide: "Enviar enlace" }
    }

    private func cambiar(_ m: Modo) { modo = m; intento = false; estado = .nada; olvidarCodigo() }

    private func olvidarCodigo() { pideCodigo = false; codigo = ""; errorCodigo = nil }

    private func enviar() {
        intento = true
        guard estado != .enviando, correoOk else { return }
        if modo != .olvide && !claveOk { return }
        if modo == .crear && !nombreOk { return }
        if modo == .entrar && pideCodigo && codigo.isEmpty { return }
        estado = .enviando
        Task {
            do {
                switch modo {
                case .entrar: try await modelo.entrar(correo: correo, contrasena: contrasena, codigo: pideCodigo ? codigo : nil)
                case .crear: try await modelo.registrarCuenta(nombre: nombre, apellido: apellido, correo: correo, contrasena: contrasena)
                case .olvide:
                    try await modelo.olvideContrasena(correo)
                    estado = .correoEnviado
                    return
                }
                estado = .nada
            } catch let e as ApiError where e.codigo == "TWO_FACTOR_REQUIRED" || e.codigo == "TWO_FACTOR_INVALID" {
                estado = .nada
                intento = false
                pideCodigo = true
                codigo = ""
                errorCodigo = e.codigo == "TWO_FACTOR_INVALID" ? e.mensaje : nil
                enCodigo = true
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
    @Environment(\.openURL) private var abrir
    @Environment(\.scenePhase) private var fase
    let sesion: Sesion
    @State private var correoEnviado = false
    @State private var borrar = false
    @State private var clave = ""
    @State private var borrando = false
    @State private var errorBorrar: String?
    @State private var avisos = false
    @State private var sinPermiso = false
    @State private var verPrivacidad = false
    @State private var verCodigo = false

    private var porAceptar: [Transferencia] { modelo.buzon.recibidas.filter { $0.pendiente && $0.codigo != nil } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Tu cuenta") {
                    Button { cerrar() } label: {
                        Text("Listo").font(Tipo.renglon()).foregroundStyle(p.texto)
                            .frame(minWidth: Medida.toque, minHeight: Medida.toque, alignment: .trailing).contentShape(Rectangle())
                    }
                    .buttonStyle(Presionable())
                }
                persona
                CuentaNumeros(proximos: eventos(pasados: false), vividos: eventos(pasados: true), porAceptar: porAceptar.count)
                ForEach(porAceptar) { t in CarteraAvisoRecibido(transferencia: t) }
                opciones
                salir
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .task {
            avisos = await modelo.avisosEventoActivos()
            await modelo.cargarBuzon()
        }
        // De vuelta de Ajustes con el permiso ya dado.
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { avisos = await modelo.avisosEventoActivos() } }
        }
        .sheet(isPresented: $verCodigo) {
            HojaCodigo().presentationDetents([.medium, .large]).presentationDragIndicator(.visible).environment(\.paleta, p)
        }
        .sheet(isPresented: $verPrivacidad) {
            SafariVista(url: modelo.webCasa.appendingPathComponent("privacidad")).ignoresSafeArea()
        }
        .alert("Activa las notificaciones", isPresented: $sinPermiso) {
            Button("Abrir Ajustes") {
                if let url = URL(string: UIApplication.openNotificationSettingsURLString) { abrir(url) }
            }
            Button("Ahora no", role: .cancel) {}
        } message: {
            Text("Están apagadas para esta app. Enciéndelas en Ajustes y te avisamos antes de tu evento.")
        }
    }

    private var persona: some View {
        HStack(spacing: Medida.l) {
            AvatarIniciales(nombre: sesion.nombre.isEmpty ? sesion.correo : sesion.nombre, lado: 64)
            VStack(alignment: .leading, spacing: 2) {
                if !sesion.nombre.isEmpty {
                    Text(sesion.nombre).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                        .lineLimit(2).minimumScaleFactor(0.8)
                }
                Text(sesion.correo).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(2)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 0)
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    /// Eventos distintos con boletos pagados (dos compras del mismo evento cuentan una vez).
    private func eventos(pasados: Bool) -> Int {
        Set(modelo.ordenes.filter { $0.pagada && $0.pasada() == pasados }.map(\.claveEvento)).count
    }

    private var opciones: some View {
        VStack(spacing: 0) {
            Button(action: traerCompras) {
                CarteraFilaCompra(icono: "ticket", titulo: modelo.sincronizandoCuenta ? "Actualizando…" : "Traer mis compras",
                                  detalle: "De la web u otro equipo") {
                    if modelo.sincronizandoCuenta { ProgressView() } else { FlechaFila() }
                }
            }
            .buttonStyle(PresionFila())
            .disabled(modelo.sincronizandoCuenta)
            DivisorFila()
            if !sesion.verificada {
                Button(action: confirmarCorreo) {
                    CarteraFilaCompra(icono: "envelope", titulo: correoEnviado ? "Revisa tu correo" : "Confirmar mi correo",
                                      detalle: correoEnviado ? "Abre el enlace que te enviamos" : "Aparecen las compras que hiciste sin cuenta") {
                        if !correoEnviado { FlechaFila() }
                    }
                }
                .buttonStyle(PresionFila())
                .disabled(correoEnviado)
                DivisorFila()
            }
            Button { verCodigo = true } label: {
                CarteraFilaCompra(icono: "gift", titulo: "Recibir un boleto", detalle: "Con el código que te llegó por correo") { FlechaFila() }
            }
            .buttonStyle(PresionFila())
            DivisorFila()
            CarteraFilaCompra(icono: "calendar", titulo: "Avisos", detalle: modelo.detalleAvisos) {
                Toggle("Avisos", isOn: Binding(get: { avisos }, set: { cambiarAvisos($0) }))
                    .labelsHidden().tint(Color(hex: 0x1F9D5B))
            }
            DivisorFila()
            Button { verPrivacidad = true } label: {
                CarteraFilaCompra(icono: "lock", titulo: "Privacidad y datos") { FlechaFila() }
            }
            .buttonStyle(PresionFila())
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    private func traerCompras() {
        Task {
            await modelo.sincronizarCuenta()
            modelo.aviso = "Tus compras están al día"
        }
    }

    private func confirmarCorreo() {
        Task {
            do {
                try await modelo.olvideContrasena(sesion.correo)
                correoEnviado = true
            } catch {
                modelo.aviso = "No pudimos enviar el enlace. Inténtalo en unos minutos."
            }
        }
    }

    private func cambiarAvisos(_ encender: Bool) {
        avisos = encender
        Task {
            let quedo = await modelo.cambiarAvisosEvento(encender)
            avisos = quedo
            if encender && !quedo { sinPermiso = true }
        }
    }

    private var salir: some View {
        VStack(spacing: Medida.xs) {
            Button {
                modelo.salirCuenta()
                modelo.aviso = "Sesión cerrada. Tus boletos siguen en este equipo."
            } label: {
                Text("Cerrar sesión").font(Tipo.renglon()).foregroundStyle(p.texto)
                    .frame(maxWidth: .infinity, minHeight: 52).contentShape(Rectangle())
            }
            .buttonStyle(PresionFila())
            Button { borrar = true } label: {
                Group {
                    if borrando { ProgressView() } else { Text("Eliminar mi cuenta") }
                }
                .font(Tipo.secundario()).fontWeight(.semibold).foregroundStyle(p.apagado)
                .frame(maxWidth: .infinity, minHeight: Medida.toque).contentShape(Rectangle())
            }
            .buttonStyle(Presionable())
            .disabled(borrando)
            if let errorBorrar {
                Label(errorBorrar, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .alert("¿Eliminar tu cuenta?", isPresented: $borrar) {
            if sesion.conClave != false { SecureField("Tu contraseña", text: $clave).textContentType(.password) }
            Button("Eliminar", role: .destructive) { eliminar() }
            Button("Cancelar", role: .cancel) { clave = "" }
        } message: {
            Text("Se borran tu cuenta y tus datos. Tus compras siguen siendo válidas y los boletos de este equipo siguen abriendo.")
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
                modelo.aviso = "Cuenta eliminada. Tus boletos siguen en este equipo."
                cerrar()
            } catch let e as ApiError where e.status == 401 || e.status == 403 {
                errorBorrar = "La contraseña no coincide."
            } catch {
                errorBorrar = Modelo.mensajeCuenta(error)
            }
        }
    }
}

/// Próximos, vividos y por aceptar: la cuenta en tres números.
private struct CuentaNumeros: View {
    @Environment(\.paleta) private var p
    let proximos: Int
    let vividos: Int
    let porAceptar: Int

    var body: some View {
        HStack(spacing: 0) {
            numero(proximos, "Próximos")
            raya
            numero(vividos, "Vividos")
            raya
            numero(porAceptar, "Por aceptar")
        }
        .padding(.vertical, Medida.s)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private var raya: some View { Rectangle().fill(p.linea).frame(width: 1, height: 40).accessibilityHidden(true) }

    private func numero(_ n: Int, _ que: String) -> some View {
        VStack(spacing: 0) {
            Text("\(n)").font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
            Text(que).font(Tipo.secundario()).foregroundStyle(p.apagado).lineLimit(1).minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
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
            .campo(error: error != nil)
            if let error { Text(error).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }
}
