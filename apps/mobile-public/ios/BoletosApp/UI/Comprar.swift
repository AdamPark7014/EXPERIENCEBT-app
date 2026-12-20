import SwiftUI

/// Comprar: título grande → franja de venta cerrada (sin botón propio) → el boleto (el producto, en cromo sutil) →
/// garantías en lista agrupada. La barra fija de abajo lleva el total en mono y el único primario de la pantalla:
/// «Pagar $N» con la venta abierta, «Avisarme» (calendario) con la venta cerrada.
struct Comprar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    @State private var cantidad = 1
    @State private var hojaDatos = false
    @State private var agendar = false
    @State private var pago: URL?

    var body: some View {
        let c = modelo.catalogo
        let abierta = modelo.carga.ventaAbierta
        let oferta = modelo.carga.evento?.ofertas.first(where: \.disponible)
        let total = (oferta?.precio ?? 50) * Double(cantidad)

        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Comprar", subtitulo: "\(c.nombre) \(c.edicion) · \(c.fechas)")

                switch modelo.carga {
                case .cargando:
                    RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous).fill(p.superficie2)
                        .frame(height: 320)
                        .accessibilityLabel("Cargando boletos")
                case let .error(mensaje, sinRed):
                    VStack(alignment: .leading, spacing: Medida.m) {
                        FranjaInfo(icono: sinRed ? "wifi.slash" : "exclamationmark.triangle",
                                   titulo: sinRed ? "Sin conexión" : "No pudimos cargar los boletos",
                                   detalle: mensaje)
                        BotonTonal(texto: "Reintentar", icono: "arrow.clockwise") { Task { await modelo.recargar() } }
                    }
                case let .listo(evento, _):
                    if !abierta {
                        // La fecha real de apertura que manda la API; el texto del catálogo solo si no viene.
                        FranjaInfo(icono: "clock", titulo: evento.salesStartAt.map(Formato.aperturaVenta) ?? c.aperturaTexto,
                                   detalle: c.ventaCerradaTexto)
                    }
                    if let oferta {
                        TarjetaBoleto(oferta: oferta, cantidad: $cantidad, abierta: abierta, beneficios: c.beneficios)
                    } else {
                        FranjaInfo(icono: "ticket", titulo: "Sin accesos disponibles por ahora",
                                   detalle: "Vuelve en un rato: se liberan accesos de compras que no se pagaron.")
                    }
                }

                Grupo {
                    FilaGrupo(icono: "checkmark.shield", titulo: "Boletos oficiales", detalle: c.avisoExclusividad)
                    DivisorFila()
                    FilaGrupo(icono: "lock", titulo: "Pago seguro", detalle: "En la página de cobro del evento: tarjeta, SPEI u OXXO.")
                }
                .padding(.top, Medida.s)
            }
            .padding(.horizontal, Medida.margen)
            .padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            barra(abierta: abierta, oferta: oferta, total: total)
        }
        .sheet(isPresented: $hojaDatos) {
            if let oferta {
                HojaDatos(cantidad: cantidad, oferta: oferta)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
                    .environment(\.paleta, p)
            }
        }
        .sheet(isPresented: $agendar) {
            AgendarEvento(titulo: "Abre la venta: \(c.nombre) \(c.edicion)", inicio: modelo.carga.evento?.salesStartAt ?? c.aperturaPorOmision,
                          enlace: c.web.appendingPathComponent("boletos")).ignoresSafeArea()
        }
        .sheet(item: Binding(get: { pago.map(UrlId.init) }, set: { pago = $0?.url }), onDismiss: {
            if case let .enPago(id, _) = modelo.compra { Task { await modelo.revisar(id) } }
        }) { item in
            SafariVista(url: item.url).ignoresSafeArea()
        }
        .onChange(of: modelo.compra) { _, nueva in
            if case let .enPago(_, url) = nueva {
                hojaDatos = false
                // Deja cerrar la hoja de datos antes de presentar Safari.
                Task {
                    try? await Task.sleep(for: .milliseconds(450))
                    pago = url
                }
            }
        }
        .sheet(isPresented: Binding(get: { modelo.compra.muestraResultado }, set: { if !$0 { modelo.terminarCompraSiSePuede() } })) {
            ResultadoCompra()
                .presentationDetents([.medium])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }

    /// Barra fija: total en mono a la izquierda, primario a la derecha.
    private func barra(abierta: Bool, oferta: Oferta?, total: Double) -> some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        return pila {
            VStack(alignment: .leading, spacing: 0) {
                Text("Total").font(Tipo.nota()).foregroundStyle(p.apagado)
                Text(Formato.pesos(total)).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                    .contentTransition(.numericText())
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
            .accessibilityElement(children: .combine)
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            if abierta, oferta != nil {
                BotonPrimario(texto: "Pagar \(Formato.pesos(total))", completo: letra.isAccessibilitySize) { hojaDatos = true }
            } else {
                BotonPrimario(texto: "Avisarme", icono: "calendar.badge.plus", completo: letra.isAccessibilitySize) { agendar = true }
                    .accessibilityHint("Agrega a tu calendario el día que abre la venta")
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity)
        // Barra fija del mismo fondo que la pantalla y la franja de la barra de pestañas: una sola pieza de abajo,
        // separada del contenido por un filo (antes material gris + fondo negro: dos bandas encimadas en oscuro).
        .background(p.fondo)
        .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 0.5) }
        // Es una barra: con letra 2.0 se comía un tercio de la pantalla. Crece hasta accessibility1.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

private struct UrlId: Identifiable { let url: URL; var id: String { url.absoluteString } }

extension Compra {
    var muestraResultado: Bool {
        switch self {
        case .revisando, .pendiente, .lista, .fallo: true
        default: false
        }
    }
}

extension Modelo {
    func terminarCompraSiSePuede() {
        if case .revisando = compra { return }
        compra = .quieta
    }
}

/// El producto: boleto en cromo sutil con texto en tinta, beneficios con palomitas y el selector de cantidad.
/// Las muescas van en la misma fila que la perforación, así siempre coinciden aunque crezca la letra.
private struct TarjetaBoleto: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let oferta: Oferta
    @Binding var cantidad: Int
    let abierta: Bool
    let beneficios: [String]
    private let relleno: CGFloat = 20
    /// En claro, cromo sutil con tinta; en oscuro, grafito con texto claro: una losa plateada en «negro de sala»
    /// deslumbraba y se veía como de otra app.
    private var tinta: Color { p.oscuro ? Color(hex: 0xF4F6F8) : Color(hex: 0x07080A) }
    private var tinta2: Color { p.oscuro ? Color(hex: 0xA3AAB4) : Color(hex: 0x3A4048) }
    private let forma = RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Etiqueta(texto: "Acceso general", color: tinta2)
            HStack(alignment: .firstTextBaseline, spacing: Medida.s) {
                Text(oferta.name).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(tinta)
                Spacer(minLength: Medida.s)
                Text(Formato.pesos(oferta.precio)).font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(tinta)
            }
            .padding(.top, Medida.xs)
            VStack(alignment: .leading, spacing: Medida.s) {
                ForEach(beneficios, id: \.self) { b in
                    HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                        Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(tinta)
                            .accessibilityHidden(true)
                        Text(b).font(Tipo.cuerpo()).foregroundStyle(tinta)
                    }
                }
            }
            .padding(.top, Medida.l)

            ZStack {
                Perforacion(color: tinta.opacity(0.3))
                HStack {
                    Circle().fill(p.fondo).frame(width: 24, height: 24)
                    Spacer()
                    Circle().fill(p.fondo).frame(width: 24, height: 24)
                }
                .padding(.horizontal, -(relleno + 12))
                .accessibilityHidden(true)
            }
            .padding(.vertical, Medida.l)

            HStack(spacing: Medida.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Cantidad").font(Tipo.fila()).foregroundStyle(tinta)
                    Text("Máximo \(oferta.maximo) por compra").font(Tipo.nota()).foregroundStyle(tinta2)
                }
                Spacer(minLength: 0)
                paso("minus", activo: cantidad > 1, etiqueta: "Quitar un acceso") { cantidad -= 1 }
                Text("\(cantidad)").font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(tinta)
                    .frame(minWidth: 32)
                    .contentTransition(.numericText())
                    .accessibilityLabel("\(cantidad) accesos")
                paso("plus", activo: cantidad < oferta.maximo, etiqueta: "Agregar un acceso") { cantidad += 1 }
            }
            if !abierta {
                Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.")
                    .font(Tipo.nota()).foregroundStyle(tinta2).padding(.top, Medida.m)
            }
        }
        .padding(relleno)
        .background {
            ZStack {
                forma.fill(p.oscuro ? Cromo.grafito : Cromo.sutil)
                forma.strokeBorder(p.oscuro ? Color.white.opacity(0.12) : Color(hex: 0x8F97A2, alpha: 0.35), lineWidth: 1)
            }
        }
        .sensoryFeedback(.selection, trigger: cantidad)
    }

    private func paso(_ sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button {
            withAnimation(Movimiento.corto(quieto)) { accion() }
        } label: {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? (p.oscuro ? Color(hex: 0x07080A) : Color.white) : tinta.opacity(0.35))
                .frame(width: Medida.toque, height: Medida.toque)
                .background(Circle().fill(activo ? tinta : tinta.opacity(0.1)))
                .contentShape(Circle())
        }
        .buttonStyle(Presionable())
        .disabled(!activo)
        .accessibilityLabel(etiqueta)
    }
}

private struct HojaDatos: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let cantidad: Int
    let oferta: Oferta
    @State private var nombre = ""
    @State private var correo = ""
    @State private var intento = false

    private var nombreOk: Bool { nombre.trimmingCharacters(in: .whitespaces).count >= 3 }
    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    var body: some View {
        let total = oferta.precio * Double(cantidad)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("¿A nombre de quién?").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("Te mandamos los QR a tu correo y quedan en Mis boletos.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .padding(.top, Medida.xs)
                Campo(titulo: "Nombre completo", texto: $nombre, error: intento && !nombreOk ? "Escribe tu nombre" : nil)
                    .textContentType(.name).textInputAutocapitalization(.words).padding(.top, Medida.xl)
                Campo(titulo: "Correo electrónico", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                    .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .padding(.top, Medida.m)
                HStack {
                    Text("\(cantidad) × \(oferta.name)").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                    Spacer()
                    Text(Formato.pesos(total)).font(Tipo.dato(17, relativeTo: .headline)).foregroundStyle(p.texto)
                }
                .padding(Medida.l)
                .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
                .padding(.top, Medida.l)
                Button { abrir(modelo.catalogo.web.appendingPathComponent("terminos")) } label: {
                    Text("Al pagar aceptas los términos y el aviso de privacidad").font(Tipo.nota()).underline().foregroundStyle(p.apagado)
                        .multilineTextAlignment(.leading)
                        .frame(minHeight: Medida.toque)
                }
                .padding(.top, Medida.xs)
                BotonPrimario(texto: "Pagar \(Formato.pesos(total))", cargando: modelo.compra == .apartando) {
                    intento = true
                    guard nombreOk && correoOk else { return }
                    Task { await modelo.comprar(cantidad: cantidad, nombre: nombre, correo: correo) }
                }
                .padding(.top, Medida.s)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }
}

private struct Campo: View {
    @Environment(\.paleta) private var p
    let titulo: String
    @Binding var texto: String
    let error: String?
    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            TextField(titulo, text: $texto)
                .font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .padding(.horizontal, Medida.l).frame(minHeight: Medida.boton)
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

private struct ResultadoCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    private var datos: (icono: String, color: Color, titulo: String, texto: String) {
        switch modelo.compra {
        case .revisando: return ("hourglass", p.texto, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
        case .pendiente: return ("clock", p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
        case .lista: return ("checkmark.circle.fill", p.exito, "¡Listo, ya tienes tus boletos!", "Tu QR dinámico quedó guardado y funciona sin señal.")
        case let .fallo(m): return ("exclamationmark.circle", p.error, "No se completó la compra", m)
        default: return ("ticket", p.texto, "", "")
        }
    }

    private var lista: Bool { if case .lista = modelo.compra { return true }; return false }

    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: datos.icono).font(.system(size: 30, weight: .semibold)).foregroundStyle(datos.color)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text(datos.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.l)
            Text(datos.texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
            if case .revisando = modelo.compra {
                ProgressView().padding(.top, Medida.xl)
            } else {
                BotonPrimario(texto: {
                    switch modelo.compra {
                    case .lista: "Ver mis boletos"
                    case .pendiente: "Revisar de nuevo"
                    default: "Entendido"
                    }
                }()) {
                    switch modelo.compra {
                    case let .lista(id):
                        modelo.compra = .quieta
                        modelo.pestana = .cartera
                        modelo.boletoAbierto = id
                    case let .pendiente(id):
                        Task { await modelo.revisar(id) }
                    default:
                        modelo.compra = .quieta
                    }
                }
                .padding(.top, Medida.xl)
            }
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xl)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(p.superficie)
        .sensoryFeedback(.success, trigger: lista)
    }
}
