import SwiftUI

struct Comprar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @State private var cantidad = 1
    @State private var hojaDatos = false
    @State private var agendar = false
    @State private var pago: URL?

    var body: some View {
        let c = modelo.catalogo
        let abierta = modelo.carga.ventaAbierta
        let oferta = modelo.carga.evento?.ofertas.first(where: \.disponible)

        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Etiqueta(texto: "\(c.nombre) \(c.edicion)").padding(.top, 18)
                Text("Boletos oficiales").font(Tipo.titulo()).foregroundStyle(p.texto).padding(.top, 6)
                    .accessibilityAddTraits(.isHeader)
                Text("\(c.fechas) · \(c.sede)").font(Tipo.cuerpo()).foregroundStyle(p.apagado).padding(.top, 6)

                if !abierta {
                    Tarjeta {
                        VStack(alignment: .leading, spacing: 14) {
                            HStack(spacing: 12) {
                                IconoTinta(sistema: "clock", color: p.foco, lado: 44)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(c.ventaCerradaTitulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                                    Text(c.ventaCerradaTexto).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                                }
                            }
                            BotonVidrio(texto: "Recordármelo en mi calendario", icono: "calendar.badge.plus") { agendar = true }
                        }
                    }
                    .padding(.top, 20)
                }

                Group {
                    switch modelo.carga {
                    case .cargando:
                        RoundedRectangle(cornerRadius: 22).fill(p.superficie2).frame(height: 300).redacted(reason: .placeholder)
                    case let .error(mensaje, _):
                        Tarjeta {
                            VStack(alignment: .leading, spacing: 12) {
                                Text("No pudimos cargar los boletos").font(Tipo.renglon()).foregroundStyle(p.texto)
                                Text(mensaje).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                                BotonCromo(texto: "Reintentar") { Task { await modelo.recargar() } }
                            }
                        }
                    case .listo:
                        if let oferta { BoletoGeneral(oferta: oferta, cantidad: $cantidad, abierta: abierta, beneficios: c.beneficios) }
                    }
                }
                .padding(.top, 16)

                Label(c.avisoExclusividad, systemImage: "checkmark.shield")
                    .font(Tipo.cuerpo()).foregroundStyle(p.apagado).padding(.top, 18)
                Label("Pago protegido por Mercado Pago: tarjeta, SPEI u OXXO.", systemImage: "lock")
                    .font(Tipo.cuerpo()).foregroundStyle(p.apagado).padding(.top, 10)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 24)
        }
        .background(p.fondo)
        .safeAreaInset(edge: .bottom) {
            HStack {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Total").font(Tipo.nota()).foregroundStyle(p.apagado)
                    Text(Formato.pesos((oferta?.precio ?? 50) * Double(cantidad))).font(Tipo.seccion()).monospacedDigit().foregroundStyle(p.texto)
                }
                Spacer()
                BotonCromo(texto: abierta ? "Continuar" : "Abre el 15 ene", habilitado: abierta && oferta != nil) { hojaDatos = true }
                    .frame(width: 190)
            }
            .padding(.horizontal, 20).padding(.vertical, 12)
            .background(p.superficie)
            .overlay(alignment: .top) { Rectangle().fill(p.linea).frame(height: 1) }
        }
        .sheet(isPresented: $hojaDatos) {
            if let oferta { HojaDatos(cantidad: cantidad, oferta: oferta).presentationDetents([.medium, .large]).environment(\.paleta, p) }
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
            ResultadoCompra().presentationDetents([.medium]).environment(\.paleta, p)
        }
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

private struct BoletoGeneral: View {
    @Environment(\.paleta) private var p
    let oferta: Oferta
    @Binding var cantidad: Int
    let abierta: Bool
    let beneficios: [String]
    private let tinta = Color(hex: 0x07080A)
    private let tinta2 = Color(hex: 0x2A2F36)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Etiqueta(texto: "Acceso general", color: tinta2)
            HStack(alignment: .lastTextBaseline) {
                Text(oferta.name).font(Tipo.seccion()).foregroundStyle(tinta)
                Spacer()
                Text(Formato.pesos(oferta.precio)).font(Tipo.titulo()).monospacedDigit().foregroundStyle(tinta)
            }
            .padding(.top, 6)
            VStack(alignment: .leading, spacing: 6) {
                ForEach(beneficios, id: \.self) { b in
                    Label(b, systemImage: "checkmark.circle").font(Tipo.cuerpo()).foregroundStyle(Color(hex: 0x1E2329))
                }
            }
            .padding(.top, 12)
            Perforacion(color: tinta.opacity(0.4)).padding(.top, 22)
            HStack {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Cantidad").font(Tipo.nota()).foregroundStyle(tinta2)
                    Text("Máximo \(oferta.maximo) por compra").font(Tipo.nota()).foregroundStyle(tinta2)
                }
                Spacer()
                Boton(sistema: "minus", activo: cantidad > 1, etiqueta: "Quitar un acceso") { cantidad -= 1 }
                Text("\(cantidad)").font(Tipo.seccion()).monospacedDigit().foregroundStyle(tinta).frame(minWidth: 40)
                    .contentTransition(.numericText())
                Boton(sistema: "plus", activo: cantidad < oferta.maximo, etiqueta: "Agregar un acceso") { cantidad += 1 }
            }
            .padding(.top, 16)
            if !abierta {
                Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.").font(Tipo.nota()).foregroundStyle(tinta2).padding(.top, 10)
            }
        }
        .padding(22)
        .background(FormaBoleto(corteY: 0.66).fill(Cromo.degradado))
        .overlay(FormaBoleto(corteY: 0.66).stroke(Color(hex: 0x8F97A2, alpha: 0.6)))
        .sensoryFeedback(.selection, trigger: cantidad)
    }

    private func Boton(sistema: String, activo: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button { withAnimation(.snappy) { accion() } } label: {
            Image(systemName: sistema).font(.system(size: 17, weight: .semibold))
                .foregroundStyle(activo ? .white : tinta.opacity(0.4))
                .frame(width: 48, height: 48)
                .background(Circle().fill(activo ? tinta : tinta.opacity(0.15)))
        }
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
        VStack(alignment: .leading, spacing: 0) {
            Text("¿A nombre de quién?").font(Tipo.seccion()).foregroundStyle(p.texto)
            Text("Te mandamos los QR a tu correo y quedan en Mis boletos.").font(Tipo.cuerpo()).foregroundStyle(p.apagado).padding(.top, 4)
            Campo(titulo: "Nombre completo", texto: $nombre, error: intento && !nombreOk ? "Escribe tu nombre" : nil)
                .textContentType(.name).textInputAutocapitalization(.words).padding(.top, 18)
            Campo(titulo: "Correo electrónico", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(.top, 10)
            HStack {
                Text("\(cantidad) × \(oferta.name)").font(Tipo.cuerpo()).foregroundStyle(p.texto)
                Spacer()
                Text(Formato.pesos(oferta.precio * Double(cantidad))).font(Tipo.renglon()).foregroundStyle(p.texto)
            }
            .padding(14)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(p.superficie2))
            .padding(.top, 14)
            Button { abrir(modelo.catalogo.web.appendingPathComponent("terminos")) } label: {
                Text("Al pagar aceptas los términos y el aviso de privacidad").font(Tipo.nota()).underline().foregroundStyle(p.apagado)
                    .padding(.vertical, 12)
            }
            BotonCromo(texto: "Pagar \(Formato.pesos(oferta.precio * Double(cantidad)))", cargando: modelo.compra == .apartando) {
                intento = true
                guard nombreOk && correoOk else { return }
                Task { await modelo.comprar(cantidad: cantidad, nombre: nombre, correo: correo) }
            }
            .padding(.top, 4)
        }
        .padding(22)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
    }
}

private struct Campo: View {
    @Environment(\.paleta) private var p
    let titulo: String
    @Binding var texto: String
    let error: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            TextField(titulo, text: $texto)
                .font(Tipo.cuerpo()).foregroundStyle(p.texto)
                .padding(.horizontal, 16).frame(minHeight: 54)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(p.fondo))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(error == nil ? p.linea : p.error))
            if let error { Text(error).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }
}

private struct ResultadoCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    private var datos: (icono: String, color: Color, titulo: String, texto: String) {
        switch modelo.compra {
        case .revisando: return ("hourglass", p.foco, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
        case .pendiente: return ("clock", p.aviso, "Pago en revisión", "Mercado Pago aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
        case .lista: return ("checkmark.circle", p.exito, "¡Listo, ya tienes tus boletos!", "Tus QR están guardados y funcionan sin señal.")
        case let .fallo(m): return ("exclamationmark.circle", p.error, "No se completó la compra", m)
        default: return ("ticket", p.texto, "", "")
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            IconoTinta(sistema: datos.icono, color: datos.color, lado: 64)
            Text(datos.titulo).font(Tipo.seccion()).foregroundStyle(p.texto).multilineTextAlignment(.center).padding(.top, 14)
            Text(datos.texto).font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, 6)
            if case .revisando = modelo.compra {
                ProgressView().padding(.top, 20)
            } else {
                BotonCromo(texto: {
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
                .padding(.top, 20)
            }
        }
        .padding(22)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(p.superficie)
    }
}
