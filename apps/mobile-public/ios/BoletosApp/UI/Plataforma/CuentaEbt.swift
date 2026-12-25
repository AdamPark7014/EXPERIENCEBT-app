import SwiftUI
import UIKit

/// Cuenta de la app ExperienceBT. Cada tipo de cuenta ve lo suyo: el comprador, sus boletos; una cuenta de trabajo, su
/// puesto, sus eventos y las secciones del panel que su puesto abre. Igual que `PantallaCuentaEbt.kt`.
struct Cuenta: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
    @Environment(\.paleta) private var p
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    @State private var privacidad = false
    @State private var codigo = false

    var body: some View {
        let s = modelo.cuenta
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                TituloPantalla("Cuenta").padding(.bottom, Medida.m)
                // Quién es y su trabajo a la izquierda; lo personal y los ajustes a la derecha.
                EnColumnas {
                    if let s {
                        if s.puesto.trabaja { CuentaTrabajo(sesion: s) } else { CuentaComprador(sesion: s) { codigo = true } }
                    } else {
                        CuentaSinSesion()
                    }
                } lateral: {
                    if ancho.doble, let s {
                        TituloBloque(texto: "Lo personal").padding(.bottom, Medida.m)
                        Personales(sesion: s, conBoletos: s.puesto.trabaja)
                    }
                    if ancho.doble, s == nil {
                        TituloBloque(texto: "Apariencia").padding(.bottom, Medida.m)
                    } else {
                        TituloCuenta("Apariencia")
                    }
                    SelectorApariencia(seleccion: $apariencia)

                    TituloCuenta("Ayuda y datos")
                    VStack(spacing: 0) {
                        FilasContacto(folio: nil)
                        DivisorFila()
                        Button { privacidad = true } label: {
                            FilaGrupo(icono: "lock", titulo: s == nil ? "Privacidad y términos" : "Privacidad y datos", accesorio: .flecha)
                        }
                        .buttonStyle(PresionFila())
                    }
                    .tarjeta(radio: Medida.radioPase)

                    if s != nil {
                        BotonTexto(texto: "Cerrar sesión") {
                            modelo.salirCuenta()
                            modelo.aviso = "Sesión cerrada. Tus boletos se quedan en este equipo."
                        }
                        .frame(maxWidth: .infinity).padding(.top, Medida.m)
                    }
                    Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                        .font(Tipo.nota()).foregroundStyle(p.apagado).frame(maxWidth: .infinity).padding(.top, Medida.m)
                }
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .refreshable { await modelo.sincronizarCuenta() }
        .sheet(isPresented: $codigo) {
            HojaCodigo().presentationDetents([.medium, .large]).presentationDragIndicator(.visible).environment(\.paleta, p)
        }
        .sheet(isPresented: $privacidad) {
            HojaPrivacidad().presentationDetents([.medium, .large]).presentationDragIndicator(.visible).environment(\.paleta, p)
        }
    }
}

private struct TituloCuenta: View {
    let texto: String
    init(_ texto: String) { self.texto = texto }
    var body: some View { TituloBloque(texto: texto).padding(.top, Medida.xl).padding(.bottom, Medida.m) }
}

private struct CuentaSinSesion: View {
    @Environment(Modelo.self) private var modelo

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 110)
            Text("Tus boletos, en cualquier teléfono").font(Tipo.heroe(27)).tracking(Tipo.apretado(27)).foregroundStyle(Color.white)
            Text("Entra con la cuenta de siempre. Si trabajas en un evento, aquí ves también lo de tu puesto.")
                .font(Tipo.secundario()).foregroundStyle(Color(hex: 0xDDE1E6)).padding(.top, Medida.xs).padding(.bottom, Medida.l)
            BotonPrimario(texto: "Entrar o crear cuenta") { modelo.cuentaAbierta = true }
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(18)
        .frame(maxWidth: .infinity, minHeight: 300, alignment: .bottomLeading)
        .background {
            Color(hex: 0x14171C)
                .overlay(alignment: .top) { Image("foto_ebt").resizable().scaledToFill() }
                .overlay {
                    LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black.opacity(0.45), location: 0.4),
                                           .init(color: .black.opacity(0.92), location: 0.8)], startPoint: .top, endPoint: .bottom)
                }
                .accessibilityHidden(true)
        }
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)

        VStack(spacing: 0) {
            Button { recuperarBoletos(modelo) } label: {
                CarteraFilaCompra(modulo: "recuperar", titulo: "Recuperar mis boletos", detalle: "Te mandamos el enlace a tu correo") { FlechaFila() }
            }
            .buttonStyle(PresionFila())
            DivisorFila(sangria: carteraSangriaFila)
            Button { modelo.buscar(Modelo.guardados) } label: {
                CarteraFilaCompra(modulo: "corazon", titulo: "Eventos guardados") { FlechaFila() }
            }
            .buttonStyle(PresionFila())
        }
        .tarjeta(radio: Medida.radioPase)
        .padding(.top, Medida.l)
    }
}

/// La hoja de recuperar vive en Mis boletos.
@MainActor private func recuperarBoletos(_ modelo: Modelo) {
    modelo.pestana = .cartera
    modelo.recuperarAbierto = true
}

/// La credencial: quién es, qué tipo de cuenta tiene y sus cifras. El mismo cromo del logo, en claro y en oscuro.
private struct Credencial: View {
    @Environment(\.paleta) private var p
    let sesion: Sesion
    let cifras: [(String, String)]

    var body: some View {
        let tinta = p.oscuro ? Color.white : tintaCromo
        let segunda = Color(hex: p.oscuro ? 0xC3C9D1 : 0x3F4650)
        let quien = sesion.nombre.isEmpty ? sesion.correo : sesion.nombre
        let forma = RoundedRectangle(cornerRadius: 28, style: .continuous)
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 14) {
                AvatarCromo(nombre: quien, lado: 60)
                VStack(alignment: .leading, spacing: 2) {
                    Text(quien).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(tinta).lineLimit(2).minimumScaleFactor(0.8)
                    Text(sesion.puesto.nombre).font(Tipo.fila()).foregroundStyle(segunda)
                }
                Spacer(minLength: 0)
                Image("ebt_marca").resizable().scaledToFit().frame(width: 28, height: 28).frame(maxHeight: .infinity, alignment: .top)
                    .accessibilityHidden(true)
            }
            .fixedSize(horizontal: false, vertical: true)
            if !cifras.isEmpty {
                HStack(alignment: .top, spacing: Medida.l) {
                    ForEach(Array(cifras.enumerated()), id: \.offset) { _, c in
                        VStack(alignment: .leading, spacing: 0) {
                            Text(c.0).font(c.0.allSatisfy(\.isNumber) ? Tipo.dato(20, relativeTo: .title3) : Tipo.renglon()).foregroundStyle(tinta).lineLimit(2).minimumScaleFactor(0.8)
                            Text(c.1).font(Tipo.nota()).foregroundStyle(segunda)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
        .padding(20)
        .background(forma.fill(p.oscuro ? Cromo.grafito : Cromo.sutil))
        .overlay { BordeCromo(forma: forma) }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

private struct CuentaComprador: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
    let sesion: Sesion
    let conCodigo: () -> Void

    var body: some View {
        let pagadas = modelo.ordenes.filter(\.pagada)
        let proximas = pagadas.filter { !$0.pasada() }.count
        VStack(alignment: .leading, spacing: Medida.l) {
            Credencial(sesion: sesion, cifras: [("\(proximas)", proximas == 1 ? "compra próxima" : "compras próximas"),
                                                ("\(pagadas.count - proximas)", "ya vividas")])
            ForEach(modelo.buzon.recibidas.filter { $0.pendiente && $0.codigo != nil }) { t in CarteraAvisoRecibido(transferencia: t) }
            MosaicoAccesos(accesos: [
                AccesoRapido(titulo: "Mis boletos", modulo: "boletos") { modelo.pestana = .cartera },
                AccesoRapido(titulo: "Guardados", modulo: "corazon") { modelo.buscar(Modelo.guardados) },
                AccesoRapido(titulo: "Tengo un código", modulo: "regalo", accion: conCodigo),
                AccesoRapido(titulo: "Recuperar", modulo: "recuperar") { recuperarBoletos(modelo) },
            ])
            if !ancho.doble { Personales(sesion: sesion, conBoletos: false) }
        }
        .task { await modelo.cargarBuzon() }
    }
}

/// Lo de comprador: juntar compras, confirmar el correo y los avisos del día.
private struct Personales: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.openURL) private var abrir
    @Environment(\.scenePhase) private var fase
    let sesion: Sesion
    let conBoletos: Bool
    @State private var correoEnviado = false
    @State private var avisos = false
    @State private var sinPermiso = false

    var body: some View {
        VStack(spacing: 0) {
            if conBoletos {
                Button { modelo.pestana = .cartera } label: {
                    CarteraFilaCompra(modulo: "boletos", titulo: "Mis boletos", detalle: "Los que compraste para ti") { FlechaFila() }
                }
                .buttonStyle(PresionFila())
                DivisorFila(sangria: carteraSangriaFila)
            }
            if !sesion.verificada {
                Button(action: confirmar) {
                    CarteraFilaCompra(modulo: "chat", titulo: correoEnviado ? "Revisa tu correo" : "Confirmar mi correo",
                                      detalle: correoEnviado ? "Abre el enlace y elige tu contraseña" : "Para ver lo que compraste sin cuenta") {
                        if !correoEnviado { FlechaFila() }
                    }
                }
                .buttonStyle(PresionFila())
                .disabled(correoEnviado)
                DivisorFila(sangria: carteraSangriaFila)
            }
            Button {
                Task {
                    await modelo.sincronizarCuenta()
                    modelo.aviso = "Tus compras están al día"
                }
            } label: {
                CarteraFilaCompra(modulo: "recibo", titulo: modelo.sincronizandoCuenta ? "Actualizando…" : "Traer mis compras", detalle: "De la web u otro equipo") {
                    if modelo.sincronizandoCuenta { ProgressView() } else { FlechaFila() }
                }
            }
            .buttonStyle(PresionFila())
            .disabled(modelo.sincronizandoCuenta)
            DivisorFila(sangria: carteraSangriaFila)
            CarteraFilaCompra(modulo: "avisos", titulo: "Avisos de mis eventos", detalle: modelo.detalleAvisos) {
                Toggle("Avisos de mis eventos", isOn: Binding(get: { avisos }, set: { cambiar($0) })).labelsHidden().tint(Color(hex: 0x1F9D5B))
            }
        }
        .tarjeta(radio: Medida.radioPase)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .task { avisos = await modelo.avisosEventoActivos() }
        .onChange(of: fase) { _, nueva in
            if nueva == .active { Task { avisos = await modelo.avisosEventoActivos() } }
        }
        .alert("Activa las notificaciones", isPresented: $sinPermiso) {
            Button("Abrir Ajustes") { if let url = URL(string: UIApplication.openNotificationSettingsURLString) { abrir(url) } }
            Button("Ahora no", role: .cancel) {}
        } message: {
            Text("Están apagadas para esta app. Enciéndelas en Ajustes y te avisamos antes de tu evento.")
        }
    }

    private func confirmar() {
        Task {
            do {
                try await modelo.olvideContrasena(sesion.correo)
                correoEnviado = true
            } catch {
                modelo.aviso = "No pudimos enviar el enlace. Inténtalo en unos minutos."
            }
        }
    }

    private func cambiar(_ encender: Bool) {
        avisos = encender
        Task {
            let quedo = await modelo.cambiarAvisosEvento(encender)
            avisos = quedo
            if encender && !quedo { sinPermiso = true }
        }
    }
}

/// Una cuenta de trabajo: su puesto, sus eventos y las secciones del panel que su puesto abre.
private struct CuentaTrabajo: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.ancho) private var ancho
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let sesion: Sesion

    private var puesto: Puesto { sesion.puesto }
    private var eventos: [EventoTrabajo] { modelo.trabajo?.vigentes() ?? [] }
    private var herramientas: [Herramienta] { puesto.herramientas.filter { modelo.trabajo?.puede($0) ?? true } }

    private var cifras: [(String, String)] {
        var r: [(String, String)] = []
        if puesto != .plataforma, let c = modelo.trabajo?.cliente { r.append((c, "Cliente")) }
        if modelo.trabajo != nil { r.append(("\(eventos.count)", eventos.count == 1 ? "evento próximo" : "eventos próximos")) }
        return r
    }

    private var vacio: String? {
        if modelo.trabajo == nil { return modelo.sincronizandoCuenta ? "Buscando tus eventos…" : "Conéctate para ver tus eventos asignados." }
        guard eventos.isEmpty else { return nil }
        return puesto == .acceso || puesto == .taquilla ? "No tienes eventos asignados. Pide a tu encargado que te asigne uno." : "No hay eventos próximos."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Credencial(sesion: sesion, cifras: cifras)
            TituloCuenta("Tu trabajo")
            VStack(alignment: .leading, spacing: Medida.l) {
                if let vacio { Text(vacio).font(Tipo.cuerpo()).foregroundStyle(p.apagado) }
                if !eventos.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(Array(eventos.prefix(3).enumerated()), id: \.offset) { i, e in
                            if i > 0 { DivisorFila(sangria: carteraSangriaFila) }
                            CarteraFilaCompra(modulo: "calendario", titulo: e.titulo, detalle: renglon(e)) { EmptyView() }
                        }
                    }
                    .tarjeta(radio: Medida.radioPase)
                }
                // Un puesto con una sola sección no necesita mosaico: su botón ya es esa sección.
                if herramientas.count > 1 {
                    MosaicoAccesos(accesos: herramientas.map { h in AccesoRapido(titulo: h.titulo, modulo: h.modulo) { abrir(h.url) } })
                }
                principal
            }
            if !ancho.doble {
                TituloCuenta("Lo personal")
                Personales(sesion: sesion, conBoletos: true)
            }
        }
    }

    @ViewBuilder private var principal: some View {
        if puesto == .taquilla, let taquilla = modelo.trabajo?.taquilla {
            VStack(spacing: Medida.s) {
                BotonPrimario(texto: "Empezar a vender") { abrir(taquilla) }
                if herramientas.contains(.escanear) { BotonTonal(texto: "Escanear boletos") { abrir(Herramienta.escanear.url) } }
            }
        } else if herramientas == [.escanear] {
            BotonPrimario(texto: "Escanear boletos") { abrir(Herramienta.escanear.url) }
        } else if !herramientas.isEmpty {
            BotonPrimario(texto: "Abrir el panel") { abrir(Herramienta.panel) }
        } else {
            Text("Tu puesto no tiene secciones abiertas. Pídelas a quien administra tu equipo.").font(Tipo.cuerpo()).foregroundStyle(p.apagado)
        }
    }

    private func renglon(_ e: EventoTrabajo) -> String {
        let cuando = e.inicia.map { Formato.rangoFechas($0, e.termina).replacingOccurrences(of: " · ", with: ", ") }
        // Quien administra ExperienceBT ve eventos de varios clientes: hace falta saber de cuál.
        return [cuando, e.estacion, puesto == .plataforma ? e.cliente : nil].compactMap { $0 }.joined(separator: ", ")
    }
}

private struct HojaPrivacidad: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @State private var borrar = false
    @State private var clave = ""
    @State private var borrando = false
    @State private var error: String?

    var body: some View {
        let s = modelo.cuenta
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloBloque(texto: "Privacidad y datos")
                Text(s == nil ? "Puedes ver eventos y comprar sin cuenta. Tus boletos quedan guardados en este equipo."
                              : "Tu cuenta guarda tu nombre, tu correo y tus compras para mostrarte tus boletos en cualquier teléfono.")
                    .font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                VStack(spacing: 0) {
                    Link(destination: modelo.webCasa.appendingPathComponent("privacidad")) {
                        FilaGrupo(icono: "lock", titulo: "Aviso de privacidad", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                    DivisorFila()
                    Link(destination: modelo.webCasa.appendingPathComponent("terminos")) {
                        FilaGrupo(icono: "doc.text", titulo: "Términos y condiciones", accesorio: .externo)
                    }
                    .buttonStyle(PresionFila())
                }
                .tarjeta(radio: Medida.radioPase)
                if let s {
                    // Una cuenta de trabajo la da de baja quien administra el equipo: aquí el servidor la rechazaría.
                    if s.puesto.trabaja {
                        Text("Tu cuenta de trabajo la administra tu equipo. Para darla de baja, pídelo a quien te dio el acceso.")
                            .font(Tipo.secundario()).foregroundStyle(p.apagado)
                    } else {
                        Button { borrar = true } label: {
                            Group { if borrando { ProgressView() } else { Text("Eliminar mi cuenta") } }
                                .font(Tipo.boton()).foregroundStyle(p.error)
                                .frame(maxWidth: .infinity, minHeight: Medida.toque).contentShape(Rectangle())
                        }
                        .buttonStyle(Presionable())
                        .disabled(borrando)
                    }
                }
                if let error {
                    Label(error, systemImage: "exclamationmark.circle").font(Tipo.secundario()).foregroundStyle(p.error)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .alert("¿Eliminar tu cuenta?", isPresented: $borrar) {
            if s?.conClave != false { SecureField("Tu contraseña", text: $clave).textContentType(.password) }
            Button("Eliminar", role: .destructive) { eliminar(pideClave: s?.conClave != false) }
            Button("Cancelar", role: .cancel) { clave = "" }
        } message: {
            Text("Se borran tu cuenta y tus datos. Tus compras siguen siendo válidas y los boletos de este equipo siguen abriendo.")
        }
    }

    private func eliminar(pideClave: Bool) {
        let c = clave
        clave = ""
        guard !pideClave || c.count >= 8 else { error = "Escribe tu contraseña para eliminar la cuenta."; return }
        borrando = true
        error = nil
        Task {
            defer { borrando = false }
            do {
                try await modelo.borrarCuenta(contrasena: pideClave ? c : nil)
                modelo.aviso = "Cuenta eliminada. Tus boletos siguen en este equipo."
                cerrar()
            } catch let e as ApiError where e.status == 401 || e.status == 403 {
                error = "La contraseña no coincide."
            } catch let e {
                error = Modelo.mensajeCuenta(e)
            }
        }
    }
}
