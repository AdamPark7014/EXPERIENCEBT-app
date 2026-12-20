import SwiftUI

/// Comprar: título grande → franja de venta cerrada (sin botón propio) → el boleto (el producto, en cromo sutil) →
/// «Resumen» con cargos e IVA si los hay → garantías en lista agrupada. La barra fija de abajo lleva el total real
/// (`POST /pricing/calculate-cart`) en mono y el único primario de la pantalla: «Pagar $N» con la venta abierta,
/// «Avisarme» (notificación local) con la venta cerrada.
struct Comprar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    @State private var cantidad = 1
    @State private var hojaDatos = false
    @State private var agendar = false
    @State private var dejarAviso = false
    @State private var pago: URL?

    var body: some View {
        @Bindable var m = modelo
        let c = modelo.catalogo
        let abierta = modelo.carga.ventaAbierta
        let oferta = modelo.carga.evento?.ofertas.first(where: \.disponible)
        let exacto = modelo.totalExacto(oferta, cantidad)
        let estimado = (oferta?.precio ?? 50) * Double(cantidad)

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
                        VStack(alignment: .leading, spacing: 0) {
                            FranjaInfo(icono: "clock", titulo: evento.salesStartAt.map(Formato.aperturaVenta) ?? c.aperturaTexto,
                                       detalle: c.ventaCerradaTexto)
                            // El calendario queda como respaldo del aviso (el primario «Avisarme» está en la barra).
                            BotonTexto(texto: "Agregar al calendario", icono: "calendar.badge.plus") { agendar = true }
                                .padding(.leading, -Medida.m + Medida.xs)
                        }
                    }
                    if let oferta {
                        TarjetaBoleto(oferta: oferta, cantidad: $cantidad, abierta: abierta, beneficios: c.beneficios)
                        if let exacto, exacto.tieneDesglose {
                            ResumenTotal(total: exacto, cantidad: cantidad)
                        }
                    } else {
                        FranjaInfo(icono: "ticket", titulo: "Sin accesos disponibles por ahora",
                                   detalle: "Vuelve en un rato: se liberan accesos de compras que no se pagaron.")
                    }
                }

                Grupo {
                    FilaGrupo(icono: "checkmark.shield", titulo: "Boletos oficiales", detalle: c.avisoExclusividad)
                    DivisorFila()
                    FilaGrupo(icono: "lock", titulo: "Pago seguro", detalle: "Con tarjeta, en la página de cobro segura del evento.")
                }
                .padding(.top, Medida.s)
            }
            .padding(.horizontal, Medida.margen)
            .padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            barra(abierta: abierta, oferta: oferta, exacto: exacto, estimado: estimado)
        }
        // Total real al cambiar la cantidad: freno de 300 ms; `.task(id:)` cancela el cálculo anterior.
        .task(id: "\(oferta?.id ?? "-"):\(cantidad)") {
            guard oferta != nil else { return }
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled else { return }
            await modelo.calcularTotal(cantidad: cantidad)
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
            AgendarEvento(titulo: "Abre la venta: \(c.nombre) \(c.edicion)", inicio: modelo.aperturaVenta,
                          enlace: c.web.appendingPathComponent("boletos")).ignoresSafeArea()
        }
        .sheet(item: Binding(get: { pago.map(UrlId.init) }, set: { pago = $0?.url }), onDismiss: {
            if case let .enPago(id, _) = modelo.compra { Task { await modelo.revisar(id) } }
        }) { item in
            SafariVista(url: item.url).ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $m.filaVisible) {
            FilaVirtual().environment(\.paleta, p)
        }
        .confirmationDialog("¿Dejar de avisarte?", isPresented: $dejarAviso, titleVisibility: .visible) {
            Button("Dejar de avisarme", role: .destructive) { modelo.desactivarAviso() }
        } message: {
            Text("Ya no recibirás los avisos de la apertura de la venta.")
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
        // La API pidió fila (o el pase venció) al apartar: se cierra la hoja de datos y se abre la fila.
        .onChange(of: modelo.filaPendiente) { _, pendiente in
            guard pendiente else { return }
            modelo.filaPendiente = false
            hojaDatos = false
            Task {
                try? await Task.sleep(for: .milliseconds(450))
                await modelo.entrarFila()
            }
        }
        // Admitido en la fila (o el evento no la tenía): vuelve con la hoja de datos abierta.
        .onChange(of: modelo.pedirDatos) { _, pedir in
            guard pedir else { return }
            modelo.pedirDatos = false
            Task {
                try? await Task.sleep(for: .milliseconds(450))
                hojaDatos = true
            }
        }
        .sheet(isPresented: Binding(get: { modelo.compra.muestraResultado }, set: { if !$0 { modelo.terminarCompraSiSePuede() } })) {
            ResultadoCompra()
                .presentationDetents([.medium])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
    }

    /// «Pagar»: con la fila encendida y sin pase, primero a la fila; si no, la hoja de datos.
    private func pagar() {
        if modelo.debeFormarse {
            Task { await modelo.entrarFila() }
        } else {
            hojaDatos = true
        }
    }

    /// «Avisarme»: pide permiso de notificaciones en contexto. Si lo niega, aviso y el calendario como respaldo.
    private func avisar() {
        Task {
            if await modelo.activarAviso() {
                modelo.aviso = "Te avisaremos cuando abra la venta"
            } else {
                modelo.aviso = "Activa las notificaciones en Ajustes para avisarte"
                agendar = true
            }
        }
    }

    /// Barra fija: total en mono a la izquierda, primario a la derecha.
    private func barra(abierta: Bool, oferta: Oferta?, exacto: TotalCarrito?, estimado: Double) -> some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Medida.m))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Medida.l))
        // Total exacto de la API; mientras carga, una raya; sin red y sin cálculo previo, el subtotal a precio de lista.
        let cifra = exacto.map { Formato.pesos($0.total.valor) } ?? (modelo.totalCargando ? "—" : Formato.pesos(estimado))
        let etiqueta = exacto != nil || modelo.totalCargando ? "Total" : "Subtotal"
        let lecturaTotal: String = cifra == "—" ? "Calculando el total" : "\(etiqueta): \(cifra)"
        return pila {
            VStack(alignment: .leading, spacing: 0) {
                Text(etiqueta).font(Tipo.nota()).foregroundStyle(p.apagado)
                Text(cifra).font(Tipo.dato(22, relativeTo: .title3)).foregroundStyle(p.texto)
                    .contentTransition(.numericText())
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(lecturaTotal)
            if !letra.isAccessibilitySize { Spacer(minLength: 0) }
            if abierta, oferta != nil {
                BotonPrimario(texto: exacto.map { "Pagar \(Formato.pesos($0.total.valor))" } ?? "Pagar",
                              completo: letra.isAccessibilitySize) { pagar() }
            } else if modelo.avisoActivo {
                BotonTonal(texto: "Te avisaremos", icono: "bell.fill", completo: letra.isAccessibilitySize) { dejarAviso = true }
                    .accessibilityLabel("Te avisaremos cuando abra la venta, \(Avisos.fechaCorta(modelo.aperturaVenta))")
                    .accessibilityHint("Toca para dejar de recibir el aviso")
            } else {
                BotonPrimario(texto: "Avisarme", icono: "bell", completo: letra.isAccessibilitySize) { avisar() }
                    .accessibilityHint("Te mandamos una notificación cuando abra la venta")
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

/// «Resumen»: boletos, cargo por servicio, IVA, descuento y el total (solo si hay algo más que el precio).
private struct ResumenTotal: View {
    @Environment(\.paleta) private var p
    let total: TotalCarrito
    let cantidad: Int

    var body: some View {
        Grupo(titulo: "Resumen") {
            FilaGrupo(titulo: cantidad == 1 ? "Boletos (1)" : "Boletos (\(cantidad))", valor: Formato.pesos(total.subtotal.valor))
            if total.cargos > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "Cargo por servicio", valor: Formato.pesos(total.cargos))
            }
            if total.iva > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "IVA", valor: Formato.pesos(total.iva))
            }
            if total.descuento > 0.004 {
                DivisorFila(sangria: Medida.l)
                FilaGrupo(titulo: "Descuento", valor: "−" + Formato.pesos(total.descuento))
            }
            DivisorFila(sangria: 0)
            HStack(alignment: .firstTextBaseline) {
                Text("Total").font(Tipo.renglon()).foregroundStyle(p.texto)
                Spacer(minLength: Medida.s)
                Text(Formato.pesos(total.total.valor)).font(Tipo.dato(18, relativeTo: .headline)).foregroundStyle(p.texto)
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .frame(minHeight: 52)
            .accessibilityElement(children: .combine)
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
    let cantidad: Int
    let oferta: Oferta
    @State private var nombre = ""
    @State private var correo = ""
    @State private var intento = false

    private var nombreOk: Bool { nombre.trimmingCharacters(in: .whitespaces).count >= 3 }
    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    /// Total nuevo que la API calculó al crear la orden, si cambió respecto al mostrado.
    private var totalNuevo: Double? {
        if case let .totalCambio(_, _, total, _, _) = modelo.compra { return total }
        return nil
    }

    private var tituloCambio: String {
        guard let totalNuevo else { return "El total cambió" }
        return "El total cambió a \(Formato.pesos(totalNuevo))"
    }

    private var botonCambio: String {
        guard let totalNuevo else { return "Pagar" }
        return "Pagar \(Formato.pesos(totalNuevo))"
    }

    /// «Al pagar aceptas los **Términos** y el **Aviso de privacidad**.» con sus enlaces.
    private var terminos: AttributedString {
        let web = modelo.catalogo.web
        let md = "Al pagar aceptas los [**Términos**](\(web.appendingPathComponent("terminos").absoluteString)) "
            + "y el [**Aviso de privacidad**](\(web.appendingPathComponent("privacidad").absoluteString))."
        return (try? AttributedString(markdown: md)) ?? AttributedString("Al pagar aceptas los Términos y el Aviso de privacidad.")
    }

    var body: some View {
        let exacto = modelo.totalExacto(oferta, cantidad)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if case let .turno(vence) = modelo.fila {
                    TurnoVigente(vence: vence).padding(.bottom, Medida.l)
                }
                Text("¿A nombre de quién?").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("Te mandamos los QR a tu correo y quedan en Mis boletos.").font(Tipo.secundario()).foregroundStyle(p.apagado)
                    .padding(.top, Medida.xs)
                Campo(titulo: "Nombre completo", texto: $nombre, error: intento && !nombreOk ? "Escribe tu nombre" : nil)
                    .textContentType(.name).textInputAutocapitalization(.words).padding(.top, Medida.xl)
                Campo(titulo: "Correo electrónico", texto: $correo, error: intento && !correoOk ? "Revisa tu correo" : nil)
                    .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .padding(.top, Medida.m)

                VStack(spacing: Medida.s) {
                    linea("\(cantidad) × \(oferta.name)", exacto?.subtotal.valor ?? oferta.precio * Double(cantidad))
                    if let exacto, exacto.tieneDesglose {
                        if exacto.cargos > 0.004 { linea("Cargo por servicio", exacto.cargos) }
                        if exacto.iva > 0.004 { linea("IVA", exacto.iva) }
                        if exacto.descuento > 0.004 { linea("Descuento", -exacto.descuento) }
                        Rectangle().fill(p.linea).frame(height: 0.5).accessibilityHidden(true)
                        linea("Total", exacto.total.valor, fuerte: true)
                    }
                }
                .padding(Medida.l)
                .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
                .padding(.top, Medida.l)

                BotonPrimario(texto: exacto.map { "Pagar \(Formato.pesos($0.total.valor))" } ?? "Pagar",
                              cargando: modelo.compra == .apartando) {
                    intento = true
                    guard nombreOk && correoOk else { return }
                    Task { await modelo.comprar(cantidad: cantidad, nombre: nombre, correo: correo) }
                }
                .padding(.top, Medida.xl)
                // Bajo el primario, como piden las tiendas y la PROFECO en compras.
                Text(terminos).font(Tipo.nota()).foregroundStyle(p.apagado).tint(p.texto)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, Medida.m)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(p.superficie)
        .alert(tituloCambio, isPresented: Binding(get: { totalNuevo != nil }, set: { _ in })) {
            Button(botonCambio) {
                Task { await modelo.aceptarTotalNuevo() }
            }
            Button("Cancelar", role: .cancel) {
                Task { await modelo.cancelarTotalNuevo() }
            }
        } message: {
            Text("La tienda calculó cargos o impuestos al apartar tus accesos. Si cancelas, se liberan y no se cobra nada.")
        }
    }

    private func linea(_ titulo: String, _ monto: Double, fuerte: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(titulo).font(fuerte ? Tipo.renglon() : Tipo.cuerpo()).foregroundStyle(p.texto)
            Spacer(minLength: Medida.s)
            Text(Formato.pesos(monto)).font(Tipo.dato(fuerte ? 18 : 15, relativeTo: fuerte ? .headline : .subheadline))
                .foregroundStyle(fuerte ? p.texto : p.apagado)
        }
        .accessibilityElement(children: .combine)
    }
}

/// «Es tu turno · Tienes 9:41 para apartar» arriba de la hoja de datos mientras dura el pase de la fila.
private struct TurnoVigente: View {
    @Environment(\.paleta) private var p
    let vence: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan = Int(vence.timeIntervalSince(ctx.date).rounded(.down))
            HStack(spacing: Medida.s) {
                Image(systemName: faltan > 0 ? "checkmark.circle.fill" : "clock.badge.xmark")
                    .foregroundStyle(faltan > 0 ? p.exito : p.aviso)
                    .accessibilityHidden(true)
                Text(faltan > 0 ? "Es tu turno · Tienes" : "Tu turno venció")
                    .font(Tipo.nota()).foregroundStyle(p.texto)
                if faltan > 0 {
                    Text(Formato.minutosSegundos(faltan)).font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(p.texto)
                        .monospacedDigit()
                    Text("para apartar").font(Tipo.nota()).foregroundStyle(p.texto)
                }
            }
            .padding(.horizontal, Medida.m).padding(.vertical, Medida.s)
            .background(Capsule().fill(p.superficie2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(faltan > 0
                ? String(localized: "Es tu turno. Tienes \(faltan / 60) minutos y \(faltan % 60) segundos para apartar.")
                : String(localized: "Tu turno venció. Al pagar te volvemos a formar."))
        }
    }
}

struct Campo: View {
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
