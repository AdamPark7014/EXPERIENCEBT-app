import SwiftUI

/// Pagar, a pantalla completa: qué se compra, nombre y correo ya puestos, los datos por boleto si el evento los pide, el
/// método, el código y el desglose. El total va en el botón. El reloj del apartado solo existe con un apartado real.
struct Pagar: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    let seleccion: Seleccion
    let evento: Evento
    @State private var nombre = ""
    @State private var correo = ""
    @State private var asistentes: [Asistente] = []
    @State private var intento = false
    /// Golpe háptico a los 2 minutos del vencimiento del apartado.
    @State private var avisoDosMinutos = 0
    @State private var reapartando = false
    @State private var errorReapartar: String?
    @State private var buscandoOtros = false
    @State private var errorOtros: String?

    private var nombreOk: Bool { nombre.trimmingCharacters(in: .whitespaces).count >= 3 }
    private var correoOk: Bool { correo.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    /// Ofertas elegidas en el orden del evento (el mismo de `attendees[]`).
    private var lineas: [(oferta: Oferta, cantidad: Int)] {
        evento.ofertas.compactMap { o -> (oferta: Oferta, cantidad: Int)? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            return (o, n)
        }
    }

    /// Una etiqueta por boleto: «Boleto 1 · General».
    private var boletos: [String] {
        let nombres: [String] = lineas.flatMap { l -> [String] in Array(repeating: l.oferta.name, count: l.cantidad) }
        return nombres.enumerated().map { "Boleto \($0.offset + 1) · \($0.element)" }
    }

    private var campos: CamposCompra? {
        guard let c = modelo.campos[evento.id], c.pideDatos else { return nil }
        return c
    }

    private var asistentesOk: Bool {
        guard let campos else { return true }
        return asistentes.allSatisfy { FichaAsistente.completa($0, campos: campos) }
    }

    /// El código de promoción se ofrece con la venta abierta y sin preventa (la preventa pide su código al inicio).
    private var ofreceCodigo: Bool {
        modelo.carga.ventaAbierta && !modelo.carga.ventaConCodigo
    }

    /// Total nuevo que la API calculó al crear la orden, si cambió respecto al mostrado.
    private var totalNuevo: Double? {
        if case let .totalCambio(_, _, total, _, _) = modelo.compra { return total }
        return nil
    }

    private var fallo: String? {
        if case let .fallo(m) = modelo.compra { return m }
        return nil
    }

    private var tituloCambio: String {
        guard let totalNuevo else { return "El total cambió" }
        if modelo.compraPendiente != nil { return "Tienes esta compra sin pagar" }
        return "El total cambió a \(Formato.pesos(totalNuevo))"
    }

    private var botonCambio: String {
        guard let totalNuevo else { return "Pagar" }
        if modelo.compraPendiente != nil { return "Terminar mi pago" }
        return "Pagar \(Formato.pesos(totalNuevo))"
    }

    /// «Al pagar aceptas los **Términos** y el **Aviso de privacidad**.» con sus enlaces.
    private var terminos: AttributedString {
        let web = Api(host: modelo.hostCompra).web
        let md = "Al pagar aceptas los [**Términos**](\(web.appendingPathComponent("terminos").absoluteString)) "
            + "y el [**Aviso de privacidad**](\(web.appendingPathComponent("privacidad").absoluteString))."
        return (try? AttributedString(markdown: md)) ?? AttributedString("Al pagar aceptas los Términos y el Aviso de privacidad.")
    }

    var body: some View {
        VStack(spacing: 0) {
            cabecera
            Group {
                if modelo.apartadoVencido {
                    ApartadoLiberado(cargando: reapartando, error: errorReapartar, reintentar: reapartar)
                } else {
                    formulario
                }
            }
        }
        .background(p.fondo)
        // Reloj del apartado: aviso a 2 min (háptico y lector de pantalla) y, al vencer, «Se liberaron tus boletos».
        .task(id: modelo.apartado?.vence) {
            guard let vence = modelo.apartado?.vence else { return }
            let antesDelAviso = vence.timeIntervalSinceNow - 120
            if antesDelAviso > 0 {
                try? await Task.sleep(for: .seconds(antesDelAviso))
                guard !Task.isCancelled else { return }
                avisoDosMinutos += 1
                UIAccessibility.post(notification: .announcement, argument: "Te quedan 2 minutos")
            }
            let resto = vence.timeIntervalSinceNow
            if resto > 0 { try? await Task.sleep(for: .seconds(resto)) }
            guard !Task.isCancelled, modelo.apartado?.vence == vence, modelo.compra != .apartando else { return }
            modelo.vencerApartado()
        }
        .sensoryFeedback(.warning, trigger: avisoDosMinutos)
    }

    /// Volver, «Pagar» y, con apartado real, su cuenta regresiva. Volver suelta el apartado (lo hace el `onDismiss`).
    private var cabecera: some View {
        HStack(spacing: Medida.s) {
            Button { cerrar() } label: {
                Image(systemName: "chevron.left").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                    .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
            }
            .buttonStyle(Presionable())
            .disabled(modelo.compra == .apartando)
            .accessibilityLabel("Volver")
            Text("Pagar").font(Tipo.renglon()).foregroundStyle(p.texto).accessibilityAddTraits(.isHeader)
            Spacer(minLength: Medida.s)
            if let apartado = modelo.apartado, !modelo.apartadoVencido {
                ComprarRelojChip(vence: apartado.vence)
            }
        }
        .padding(.leading, Medida.xs).padding(.trailing, Medida.margen).padding(.vertical, Medida.xs)
    }

    /// «Buscar otros» lugares numerados.
    private func buscarOtros() {
        guard !buscandoOtros else { return }
        buscandoOtros = true
        errorOtros = nil
        Task {
            errorOtros = await modelo.buscarOtrosLugares(seleccion)
            buscandoOtros = false
        }
    }

    /// «Volver a intentarlo»: aparta otra vez la misma selección (los datos escritos se conservan).
    private func reapartar() {
        guard !reapartando else { return }
        reapartando = true
        errorReapartar = nil
        Task {
            let r = await modelo.apartarSeleccion(seleccion)
            reapartando = false
            switch r {
            case .listo, .fila: break
            case let .codigo(m), let .error(m): errorReapartar = m
            }
        }
    }

    private var formulario: some View {
        let exacto = modelo.totalExacto(seleccion)
        return ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                if modelo.apartado == nil, case let .turno(vence) = modelo.fila {
                    TurnoVigente(vence: vence)
                }
                ComprarResumenEvento(evento: evento, boletos: modelo.resumen(seleccion, evento: evento))
                // Lugares que tocaron por «los mejores disponibles»; los que eligió la persona ya van arriba.
                if let a = modelo.apartado, a.elegidas.isEmpty, let lugares = a.resumenLugares {
                    TusLugares(resumen: lugares, buscando: buscandoOtros, error: errorOtros, buscarOtros: buscarOtros)
                }
                comprador
                if let campos, asistentes.count == boletos.count {
                    DatosAsistentes(campos: campos, etiquetas: boletos, asistentes: $asistentes, intento: intento)
                }
                VStack(spacing: 0) {
                    HStack(spacing: Medida.m) {
                        IconoFila(sistema: "creditcard")
                        Text("Tarjeta").font(Tipo.fila()).foregroundStyle(p.texto)
                        Spacer(minLength: 0)
                    }
                    .frame(minHeight: Medida.boton)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("Pagas con tarjeta")
                    if ofreceCodigo {
                        Raya()
                        SeccionCodigo(evento: evento, seleccion: seleccion, preventa: false)
                    }
                }
                .padding(.horizontal, Medida.l)
                .tarjeta()
                desglose(exacto).padding(.top, Medida.xs)
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.l).padding(.bottom, Medida.xl)
            .columna(760)
        }
        .scrollDismissesKeyboard(.interactively)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .safeAreaInset(edge: .bottom, spacing: 0) { barraPago(exacto) }
        .onAppear {
            prepararAsistentes()
            // Lo que ya se sabe de quien compra: su cuenta o su última compra.
            let d = modelo.datosComprador
            if nombre.isEmpty { nombre = d.nombre }
            if correo.isEmpty { correo = d.correo }
        }
        .onChange(of: modelo.campos[evento.id]) { _, _ in prepararAsistentes() }
        .alert(tituloCambio, isPresented: Binding(get: { totalNuevo != nil }, set: { _ in })) {
            Button(botonCambio) {
                Task { await modelo.aceptarTotalNuevo() }
            }
            Button("Cancelar", role: .cancel) {
                Task { await modelo.cancelarTotalNuevo() }
            }
        } message: {
            Text(modelo.compraPendiente ?? "La tienda calculó cargos o impuestos al apartar tus boletos. Si cancelas, se liberan y no se cobra nada.")
        }
        .alert("No se completó la compra", isPresented: Binding(get: { fallo != nil }, set: { if !$0 { modelo.terminarCompraSiSePuede() } })) {
            Button("Entendido", role: .cancel) { modelo.terminarCompraSiSePuede() }
        } message: {
            Text(fallo ?? "")
        }
    }

    /// Nombre y correo en un mismo grupo.
    private var comprador: some View {
        let errorNombre: String? = intento && !nombreOk ? "Escribe tu nombre" : nil
        let errorCorreo: String? = intento && !correoOk ? "Revisa tu correo" : nil
        return VStack(alignment: .leading, spacing: Medida.xs) {
            VStack(spacing: 0) {
                Campo(titulo: "Nombre", texto: $nombre, error: nil, suelto: false)
                    .textContentType(.name).textInputAutocapitalization(.words).submitLabel(.next)
                Raya()
                Campo(titulo: "Correo para tus boletos", texto: $correo, error: nil, suelto: false)
                    .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            .campo(error: errorNombre != nil || errorCorreo != nil)
            if let e = errorNombre ?? errorCorreo { Text(e).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }

    /// Barra: el total va en el botón y, debajo, los términos (como piden las tiendas y la PROFECO en compras).
    private func barraPago(_ exacto: TotalCarrito?) -> some View {
        VStack(spacing: Medida.s) {
            BotonPrimario(texto: exacto.map { "Pagar \(Formato.pesos($0.total.valor))" } ?? "Pagar", cargando: modelo.compra == .apartando) { pagar() }
            Text(terminos).font(Tipo.nota()).foregroundStyle(p.apagado).tint(p.texto)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.m)
        .frame(maxWidth: 760).frame(maxWidth: .infinity)
        .background(p.fondo, ignoresSafeAreaEdges: .bottom)
        .overlay(alignment: .top) { Raya() }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    /// Una ficha por boleto, con una respuesta por pregunta. Conserva lo ya escrito si no cambió el número.
    private func prepararAsistentes() {
        guard let campos else { asistentes = []; return }
        let preguntas = (campos.questions ?? []).count
        if asistentes.count == boletos.count, asistentes.allSatisfy({ $0.respuestas.count == preguntas }) { return }
        asistentes = boletos.indices.map { i in
            var a = i < asistentes.count ? asistentes[i] : Asistente()
            a.respuestas = Array((a.respuestas + Array(repeating: "", count: preguntas)).prefix(preguntas))
            return a
        }
    }

    private func pagar() {
        intento = true
        guard nombreOk && correoOk && asistentesOk else { return }
        // Si no lo pidió, el nombre del asistente es el del comprador (así lo hace la web).
        let lista = campos == nil ? [] : asistentes
        Task { await modelo.comprar(seleccion: seleccion, nombre: nombre, correo: correo, asistentes: lista) }
    }

    @ViewBuilder
    private func desglose(_ exacto: TotalCarrito?) -> some View {
        VStack(spacing: Medida.s) {
            let ls = lineas
            ForEach(ls.indices, id: \.self) { i in
                linea("\(ls[i].cantidad) × \(ls[i].oferta.name)", ls[i].oferta.precio * Double(ls[i].cantidad))
            }
            if let exacto {
                let extra = exacto.cargos + exacto.iva
                if extra > 0.004 {
                    linea(exacto.iva <= 0.004 ? "Cargo por servicio" : exacto.cargos <= 0.004 ? "IVA" : "Cargo por servicio e IVA", extra)
                }
                if exacto.descuento > 0.004 { linea("Descuento", -exacto.descuento) }
                Raya().padding(.vertical, Medida.xs)
                linea("Total", exacto.total.valor, fuerte: true)
            }
        }
    }

    private func linea(_ titulo: String, _ monto: Double, fuerte: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(titulo).font(fuerte ? Tipo.seccion() : Tipo.cuerpo()).foregroundStyle(fuerte ? p.texto : p.apagado)
            Spacer(minLength: Medida.s)
            Text(Formato.pesos(monto)).font(fuerte ? Tipo.seccion().monospacedDigit() : Tipo.dato(16, relativeTo: .body))
                .foregroundStyle(fuerte ? p.texto : p.apagado)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Datos por boleto que pide el evento: nombre, identificación y preguntas, en una ficha por boleto.
private struct DatosAsistentes: View {
    @Environment(\.paleta) private var p
    let campos: CamposCompra
    let etiquetas: [String]
    @Binding var asistentes: [Asistente]
    let intento: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.l) {
            VStack(alignment: .leading, spacing: Medida.xs) {
                Text("Datos de cada boleto").font(Tipo.renglon()).foregroundStyle(p.texto)
                    .accessibilityAddTraits(.isHeader)
                Text("El organizador los pide para validar cada acceso.")
                    .font(Tipo.secundario()).foregroundStyle(p.apagado)
            }
            ForEach(asistentes.indices, id: \.self) { i in
                FichaAsistente(titulo: i < etiquetas.count ? etiquetas[i] : "Boleto \(i + 1)",
                               campos: campos, asistente: $asistentes[i], intento: intento)
            }
        }
    }
}

private struct FichaAsistente: View {
    @Environment(\.paleta) private var p
    let titulo: String
    let campos: CamposCompra
    @Binding var asistente: Asistente
    let intento: Bool

    static func completa(_ a: Asistente, campos: CamposCompra) -> Bool {
        if campos.holderName == true, a.nombre.trimmingCharacters(in: .whitespaces).count < 3 { return false }
        if campos.holderId == true, a.identificacion.trimmingCharacters(in: .whitespaces).count < 4 { return false }
        for (i, q) in (campos.questions ?? []).enumerated() where q.required == true {
            if i >= a.respuestas.count || a.respuestas[i].trimmingCharacters(in: .whitespaces).isEmpty { return false }
        }
        return true
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            Etiqueta(texto: titulo, color: p.apagado)
            if campos.holderName == true {
                Campo(titulo: "Nombre del asistente", texto: limite(\.nombre, 120),
                      error: intento && asistente.nombre.trimmingCharacters(in: .whitespaces).count < 3 ? "Escribe su nombre" : nil)
                    .textContentType(.name).textInputAutocapitalization(.words)
            }
            if campos.holderId == true {
                Campo(titulo: "Identificación (INE, pasaporte)", texto: limite(\.identificacion, 30),
                      error: intento && asistente.identificacion.trimmingCharacters(in: .whitespaces).count < 4 ? "Revisa la identificación" : nil)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
            }
            ForEach(Array((campos.questions ?? []).enumerated()), id: \.offset) { i, q in
                Campo(titulo: q.required == true ? q.label : "\(q.label) (opcional)", texto: respuesta(i),
                      error: intento && q.required == true && vacia(i) ? "Responde esta pregunta" : nil)
            }
        }
    }

    private func vacia(_ i: Int) -> Bool {
        i >= asistente.respuestas.count || asistente.respuestas[i].trimmingCharacters(in: .whitespaces).isEmpty
    }

    private func limite(_ campo: WritableKeyPath<Asistente, String>, _ maximo: Int) -> Binding<String> {
        Binding(get: { asistente[keyPath: campo] },
                set: { asistente[keyPath: campo] = String($0.prefix(maximo)) })
    }

    private func respuesta(_ i: Int) -> Binding<String> {
        Binding(get: { i < asistente.respuestas.count ? asistente.respuestas[i] : "" },
                set: { nuevo in
                    guard i < asistente.respuestas.count else { return }
                    asistente.respuestas[i] = String(nuevo.prefix(200))
                })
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

/// Campo de texto con su nombre siempre a la vista. `suelto`: lleva su propio borde; si no, va dentro de un grupo.
struct Campo: View {
    @Environment(\.paleta) private var p
    let titulo: String
    @Binding var texto: String
    let error: String?
    var suelto = true
    @FocusState private var activo: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            if suelto { caja.campo(error: error != nil) } else { caja }
            if let error { Text(error).font(Tipo.nota()).foregroundStyle(p.error) }
        }
    }

    private var caja: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(titulo).font(Tipo.nota()).foregroundStyle(p.apagado).accessibilityHidden(true)
            TextField("", text: $texto).font(Tipo.cuerpo()).foregroundStyle(p.texto).focused($activo)
                .accessibilityLabel(titulo)
        }
        .padding(.horizontal, Medida.l).padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
        .contentShape(Rectangle())
        .onTapGesture { activo = true }
    }
}

struct ResultadoCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    private var datos: (icono: String, color: Color, titulo: String, texto: String) {
        switch modelo.compra {
        case .revisando: return ("hourglass", p.texto, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
        case .pendiente: return ("clock", p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Boletos en cuanto se acredite.")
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
