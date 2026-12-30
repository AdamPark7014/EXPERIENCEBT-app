import SwiftUI

/*
 * Lo que se cambia de la venta sin salir de la app: precios, reglas de compra,
 * fechas de venta y reparto entre canales. Espejo de `EventVentas.kt`.
 */

// MARK: - Precios

struct OfertaEvento: Identifiable, Equatable, Sendable {
    let id: String
    let nombre: String
    let zona: String
    let precio: Double
    let efectivo: Double?
    let disponible: Bool

    init(_ o: JsonObject) {
        id = JsonMaps.str(o, "id")
        nombre = JsonMaps.str(o, "name")
        zona = JsonMaps.str(o, "zone")
        precio = JsonMaps.num(o, "basePrice") ?? 0
        efectivo = JsonMaps.num(o, "cashPrice")
        disponible = JsonMaps.bool(o, "isAvailable") ?? true
    }
}

enum PrecioEscrito: Equatable {
    case vacio, invalido
    case valor(Double)

    /// «1,250.50» → 1250.5.
    init(_ s: String) {
        let limpio = s.filter { !"$, ".contains($0) }
        if limpio.isEmpty { self = .vacio; return }
        guard let n = Double(limpio), n > 0, n < 1_000_000 else { self = .invalido; return }
        self = .valor((n * 100).rounded() / 100)
    }
}

struct PreciosCard: View {

    let event: EventCard
    let ofertas: [OfertaEvento]
    let currency: String
    let onSaved: () async -> Void

    @State private var editando: OfertaEvento?

    private var puede: Bool { event.can("event:write") && event.can("price:write") }

    var body: some View {
        EbtCard(padding: 0) {
            EbtSectionHeader("Precios", subtitle: puede ? "Toca un boleto para cambiarlo" : nil)
                .padding([.horizontal, .top], EbtDimens.gutter)
                .padding(.bottom, 6)
            ForEach(ofertas) { o in
                if o.id != ofertas.first?.id { EbtDivider().padding(.leading, EbtDimens.gutter) }
                if puede {
                    Button { editando = o } label: { fila(o) }.buttonStyle(.plain)
                } else {
                    fila(o)
                }
            }
        }
        .sheet(item: $editando) { o in
            PrecioSheet(eventId: event.id, oferta: o, currency: currency) {
                editando = nil
                await onSaved()
            } onDismiss: { editando = nil }
        }
    }

    private func fila(_ o: OfertaEvento) -> some View {
        HStack(spacing: EbtDimens.gapSmall) {
            VStack(alignment: .leading, spacing: 2) {
                Text(o.nombre).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper)
                let detalle = [o.zona == o.nombre ? "" : o.zona, o.disponible ? "" : "Fuera de venta"].filter { !$0.isEmpty }
                if !detalle.isEmpty {
                    Text(detalle.joined(separator: " · ")).font(.footnote).foregroundStyle(EbtColors.muted)
                }
            }
            Spacer(minLength: EbtDimens.gapSmall)
            VStack(alignment: .trailing, spacing: 2) {
                Text(EbtFormat.moneyCorto(o.precio, currency: currency)).font(.headline).foregroundStyle(EbtColors.paper)
                if let e = o.efectivo {
                    Text("\(EbtFormat.moneyCorto(e, currency: currency)) en efectivo").font(.footnote).foregroundStyle(EbtColors.muted)
                }
            }
            if puede {
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(EbtColors.faint)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, 12)
        .frame(minHeight: EbtDimens.touch)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

private struct PrecioSheet: View {

    let eventId: String
    let oferta: OfertaEvento
    let currency: String
    let onSaved: () async -> Void
    let onDismiss: () -> Void

    @State private var precio: String
    @State private var efectivo: String
    @State private var disponible: Bool
    @State private var working = false
    @State private var error: String?

    init(eventId: String, oferta: OfertaEvento, currency: String, onSaved: @escaping () async -> Void, onDismiss: @escaping () -> Void) {
        self.eventId = eventId
        self.oferta = oferta
        self.currency = currency
        self.onSaved = onSaved
        self.onDismiss = onDismiss
        _precio = State(initialValue: posTrimAmount(oferta.precio))
        _efectivo = State(initialValue: oferta.efectivo.map(posTrimAmount) ?? "")
        _disponible = State(initialValue: oferta.disponible)
    }

    private var nuevoPrecio: Double? {
        if case .valor(let n) = PrecioEscrito(precio) { return n }
        return nil
    }
    private var efectivoMal: Bool { PrecioEscrito(efectivo) == .invalido }

    var body: some View {
        EbtHoja(
            titulo: oferta.nombre, accion: "Guardar", activa: nuevoPrecio != nil && !efectivoMal, cargando: working,
            onAccion: { Task { await guardar() } }, onCerrar: onDismiss
        ) {
            EbtTextField(
                "Precio con tarjeta y en línea", text: $precio,
                error: nuevoPrecio == nil ? "Escribe un precio mayor a 0" : nil, keyboard: .decimalPad
            )
            EbtTextField(
                "En efectivo (opcional)", text: $efectivo,
                error: efectivoMal ? "Escribe un precio mayor a 0 o déjalo vacío" : nil,
                hint: "Solo en taquilla. Vacío: lo mismo que con tarjeta.", keyboard: .decimalPad
            )
            Toggle("A la venta", isOn: $disponible).tint(EbtColors.success).foregroundStyle(EbtColors.paper)
            Text("Al guardar cambia en la página, la app y la taquilla.").font(.footnote).foregroundStyle(EbtColors.muted)
            if let error { Text(error).font(.footnote).foregroundStyle(EbtColors.danger) }
        }
        .presentationDetents([.medium, .large])
    }

    @MainActor
    private func guardar() async {
        guard let nuevoPrecio else { return }
        var body: JsonObject = ["basePrice": .number(nuevoPrecio), "cashPrice": .null]
        if case .valor(let n) = PrecioEscrito(efectivo) { body["cashPrice"] = .number(n) }
        if disponible != oferta.disponible { body["isAvailable"] = .bool(disponible) }
        working = true
        error = nil
        do {
            try await EventConsoleRepository().updateOffer(eventId: eventId, offerId: oferta.id, body: body)
            await onSaved()
        } catch {
            self.error = error.toUserMessage()
        }
        working = false
    }
}

// MARK: - Reglas de compra

enum ReglasVenta {
    static let estados: [(clave: String, nombre: String)] = [
        ("auto", "Según fechas e inventario"), ("coming_soon", "Próximamente"), ("coming_soon_countdown", "Próximamente con cuenta atrás"),
        ("box_office_only", "Solo en taquilla"), ("sold_out", "Agotado"), ("custom_closed", "Cerrado con aviso propio")
    ]

    static func estado(_ clave: String) -> String { estados.first { $0.clave == clave }?.nombre ?? estados[0].nombre }
}

/// Se leen y se guardan completas: lo que la app no enseña (redes, medición) viaja igual que llegó.
struct ReglasCard: View {

    let event: EventCard

    @State private var reglas: JsonObject?
    @State private var error: String?
    @State private var editando = false

    var body: some View {
        EbtCard {
            EbtSectionHeader("Reglas de compra") {
                if reglas != nil, event.can("event:write") { EbtTextButton("Cambiar") { editando = true } }
            }
            if let r = reglas {
                DataRow("Venta en línea", ReglasVenta.estado(JsonMaps.str(r, "status")))
                if let aviso = JsonMaps.optionalStr(r, "statusText") { DataRow("Aviso", aviso) }
                DataRow("Boletos por compra", tope(r, "maxPerOrder"))
                DataRow("Boletos por persona", tope(r, "maxPerEmail"))
                DataRow("Nombre en cada boleto", (JsonMaps.bool(r, "holderName") ?? false) ? "Se pide" : "No se pide")
                DataRow("Identificación", (JsonMaps.bool(r, "holderId") ?? false) ? "Se pide" : "No se pide")
            } else if let error {
                Text(error).font(.footnote).foregroundStyle(EbtColors.danger)
                EbtTextButton("Reintentar") { Task { await cargar() } }
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 24)
            }
        }
        .task(id: event.id) { await cargar() }
        .sheet(isPresented: $editando) {
            if let reglas {
                ReglasSheet(eventId: event.id, reglas: reglas) { nuevas in
                    self.reglas = nuevas
                    editando = false
                } onDismiss: { editando = false }
            }
        }
    }

    private func tope(_ r: JsonObject, _ k: String) -> String { JsonMaps.int(r, k).map { "Hasta \($0)" } ?? "Sin tope" }

    @MainActor
    private func cargar() async {
        error = nil
        do {
            reglas = try await EventConsoleRepository().saleSettings(eventId: event.id)
        } catch {
            self.error = error.toUserMessage()
        }
    }
}

private struct ReglasSheet: View {

    let eventId: String
    let reglas: JsonObject
    let onSaved: (JsonObject) -> Void
    let onDismiss: () -> Void

    @State private var estado: String
    @State private var aviso: String
    @State private var abre: Date?
    @State private var porCompra: String
    @State private var porPersona: String
    @State private var pideNombre: Bool
    @State private var pideId: Bool
    @State private var terminos: String
    @State private var working = false
    @State private var error: String?

    init(eventId: String, reglas r: JsonObject, onSaved: @escaping (JsonObject) -> Void, onDismiss: @escaping () -> Void) {
        self.eventId = eventId
        self.reglas = r
        self.onSaved = onSaved
        self.onDismiss = onDismiss
        let e = JsonMaps.str(r, "status")
        _estado = State(initialValue: e.isEmpty ? "auto" : e)
        _aviso = State(initialValue: JsonMaps.str(r, "statusText"))
        _abre = State(initialValue: JsonMaps.optionalStr(r, "countdownTo").flatMap { EbtFormat.parseDate($0) })
        _porCompra = State(initialValue: JsonMaps.int(r, "maxPerOrder").map(String.init) ?? "")
        _porPersona = State(initialValue: JsonMaps.int(r, "maxPerEmail").map(String.init) ?? "")
        _pideNombre = State(initialValue: JsonMaps.bool(r, "holderName") ?? false)
        _pideId = State(initialValue: JsonMaps.bool(r, "holderId") ?? false)
        _terminos = State(initialValue: JsonMaps.str(r, "legalText"))
    }

    private func topeMal(_ s: String) -> String? {
        if s.isEmpty { return nil }
        guard let n = Int(s), (1...100).contains(n) else { return "De 1 a 100, o vacío" }
        return nil
    }

    private var falta: String? {
        if estado == "custom_closed", aviso.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Escribe el aviso que verá el comprador." }
        if estado == "coming_soon_countdown", abre == nil { return "Indica cuándo abre la venta." }
        if let c = Int(porCompra), let p = Int(porPersona), c > p { return "Por compra no puede ser más que por persona." }
        return nil
    }

    private var listo: Bool { falta == nil && topeMal(porCompra) == nil && topeMal(porPersona) == nil }

    private func numeros(_ b: Binding<String>) -> Binding<String> {
        Binding(get: { b.wrappedValue }, set: { b.wrappedValue = String($0.filter(\.isNumber).prefix(3)) })
    }

    var body: some View {
        EbtHoja(
            titulo: "Reglas de compra", accion: "Guardar", activa: listo, cargando: working,
            onAccion: { Task { await guardar() } }, onCerrar: onDismiss
        ) {
            ElegirAlta(etiqueta: "Venta en línea", opciones: ReglasVenta.estados, elegido: estado) { estado = $0 }
            Text("La taquilla sigue vendiendo en cualquier estado.").font(.footnote).foregroundStyle(EbtColors.muted)
            if estado != "auto" {
                EbtTextField("Aviso para el comprador", text: Binding(get: { aviso }, set: { aviso = String($0.prefix(140)) }))
            }
            if estado == "coming_soon_countdown" { FechaOpcional("La venta abre", fecha: $abre) }
            HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                EbtTextField("Por compra", text: numeros($porCompra), error: topeMal(porCompra), hint: "Vacío: sin tope", keyboard: .numberPad)
                EbtTextField("Por persona", text: numeros($porPersona), error: topeMal(porPersona), hint: "En todo el evento", keyboard: .numberPad)
            }
            Toggle("Pedir el nombre en cada boleto", isOn: $pideNombre).tint(EbtColors.success).foregroundStyle(EbtColors.paper)
            Toggle("Pedir identificación (INE o pasaporte)", isOn: $pideId).tint(EbtColors.success).foregroundStyle(EbtColors.paper)
            TextoAlta(etiqueta: "Términos del evento", texto: Binding(get: { terminos }, set: { terminos = String($0.prefix(4000)) }))
            if let mensaje = error ?? falta { Text(mensaje).font(.footnote).foregroundStyle(EbtColors.danger) }
        }
    }

    @MainActor
    private func guardar() async {
        var body = reglas
        body["status"] = .string(estado)
        body["statusText"] = .string(aviso)
        body["countdownTo"] = abre.map { .string(FechaIso.texto($0)) } ?? .null
        body["maxPerOrder"] = Int(porCompra).map { .number(Double($0)) } ?? .null
        body["maxPerEmail"] = Int(porPersona).map { .number(Double($0)) } ?? .null
        body["holderName"] = .bool(pideNombre)
        body["holderId"] = .bool(pideId)
        body["legalText"] = .string(terminos)
        working = true
        error = nil
        do {
            onSaved(try await EventConsoleRepository().saveSaleSettings(eventId: eventId, body: body))
        } catch {
            self.error = error.toUserMessage()
        }
        working = false
    }
}

// MARK: - Fila virtual

struct FilaVirtual: Equatable, Sendable {
    let encendida: Bool
    let porMinuto: Int
    let minutos: Int

    init(_ o: JsonObject) {
        encendida = JsonMaps.bool(o, "enabled") ?? false
        porMinuto = JsonMaps.int(o, "admitPerMinute") ?? 0
        minutos = JsonMaps.int(o, "passMinutes") ?? 0
    }
}

/// Encenderla o apagarla en plena venta, desde donde uno esté.
struct FilaCard: View {

    let event: EventCard

    @State private var fila: FilaVirtual?
    @State private var error: String?
    @State private var editando = false

    var body: some View {
        EbtCard {
            EbtSectionHeader("Fila virtual") {
                if let fila, event.can("event:write") { EbtTextButton(fila.encendida ? "Ajustar" : "Encender") { editando = true } }
            }
            if let f = fila {
                DataRow("Estado", f.encendida ? "Encendida" : "Apagada")
                if f.encendida {
                    DataRow("Entran a comprar", "\(EbtFormat.int(f.porMinuto)) personas por minuto")
                    DataRow("Tiempo para apartar", "\(f.minutos) minutos")
                } else {
                    Text("Si llega mucha gente a la vez, cada persona espera su turno y la compra no se hace lenta.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
            } else if let error {
                Text(error).font(.footnote).foregroundStyle(EbtColors.danger)
                EbtTextButton("Reintentar") { Task { await cargar() } }
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 24)
            }
        }
        .task(id: event.id) { await cargar() }
        .sheet(isPresented: $editando) {
            if let fila {
                FilaSheet(eventId: event.id, antes: fila) { nueva in
                    self.fila = nueva
                    editando = false
                } onDismiss: { editando = false }
            }
        }
    }

    @MainActor
    private func cargar() async {
        error = nil
        do {
            fila = try await EventConsoleRepository().fila(eventId: event.id)
        } catch {
            self.error = error.toUserMessage()
        }
    }
}

private struct FilaSheet: View {

    let eventId: String
    let antes: FilaVirtual
    let onSaved: (FilaVirtual) -> Void
    let onDismiss: () -> Void

    /// Quien la abre apagada viene a encenderla.
    @State private var encendida = true
    @State private var ritmo: String
    @State private var working = false
    @State private var error: String?

    init(eventId: String, antes: FilaVirtual, onSaved: @escaping (FilaVirtual) -> Void, onDismiss: @escaping () -> Void) {
        self.eventId = eventId
        self.antes = antes
        self.onSaved = onSaved
        self.onDismiss = onDismiss
        _ritmo = State(initialValue: String(antes.porMinuto))
    }

    private var mal: Bool { encendida && !(10...10_000).contains(Int(ritmo) ?? 0) }
    private var cambio: Bool { encendida != antes.encendida || (encendida && Int(ritmo) != antes.porMinuto) }

    private var accion: String {
        if encendida == antes.encendida { return "Guardar" }
        return encendida ? "Encender la fila" : "Apagar la fila"
    }

    var body: some View {
        EbtHoja(
            titulo: "Fila virtual", accion: accion, activa: cambio && !mal, cargando: working, error: error,
            onAccion: { Task { await guardar() } }, onCerrar: onDismiss
        ) {
            Toggle("Usar fila en este evento", isOn: $encendida).tint(EbtColors.success).foregroundStyle(EbtColors.paper)
            if encendida {
                EbtTextField(
                    "Personas que entran por minuto",
                    text: Binding(get: { ritmo }, set: { ritmo = String($0.filter(\.isNumber).prefix(5)) }),
                    error: mal ? "De 10 a 10,000" : nil,
                    hint: "Cada quien tiene \(antes.minutos) minutos para apartar sus boletos.",
                    keyboard: .numberPad
                )
            }
            Text("Aplica en unos segundos y solo en línea. La taquilla nunca hace fila.").font(.footnote).foregroundStyle(EbtColors.muted)
        }
        .presentationDetents([.medium, .large])
    }

    @MainActor
    private func guardar() async {
        working = true
        error = nil
        var body: JsonObject = ["enabled": .bool(encendida)]
        if encendida, let n = Int(ritmo) { body["admitPerMinute"] = .number(Double(n)) }
        do {
            onSaved(try await EventConsoleRepository().guardarFila(eventId: eventId, body: body))
        } catch {
            self.error = error.toUserMessage()
        }
        working = false
    }
}

// MARK: - Fechas

enum FechaIso {
    static func texto(_ d: Date) -> String { ISO8601DateFormatter().string(from: d) }
}

/// Una fecha que puede no estar: el interruptor la pone o la quita.
struct FechaOpcional: View {

    let etiqueta: String
    @Binding var fecha: Date?

    init(_ etiqueta: String, fecha: Binding<Date?>) {
        self.etiqueta = etiqueta
        _fecha = fecha
    }

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            Toggle(etiqueta, isOn: Binding(get: { fecha != nil }, set: { fecha = $0 ? (fecha ?? Date()) : nil }))
                .tint(EbtColors.success)
                .foregroundStyle(EbtColors.paper)
            if fecha != nil {
                DatePicker(
                    etiqueta, selection: Binding(get: { fecha ?? Date() }, set: { fecha = $0 }),
                    displayedComponents: [.date, .hourAndMinute]
                )
                .datePickerStyle(.compact)
                .labelsHidden()
                .environment(\.locale, EbtFormat.locale)
                .tint(EbtColors.cta)
            }
        }
        .padding(.vertical, 4)
    }
}

struct VentanasSheet: View {

    private static let campos: [(clave: String, nombre: String)] = [
        ("announceAt", "Anuncio"), ("publishAt", "Publicación automática"), ("salesStartAt", "Inicio de venta"),
        ("salesEndAt", "Cierre de venta"), ("doorsAt", "Apertura de puertas")
    ]

    let eventId: String
    let timeZone: TimeZone
    let inicio: Date?
    let fin: Date?
    let onSaved: () async -> Void
    let onDismiss: () -> Void

    private let antes: [String: Date]
    @State private var fechas: [String: Date]
    @State private var working = false
    @State private var error: String?

    init(eventId: String, evento: JsonObject, timeZone: TimeZone, onSaved: @escaping () async -> Void, onDismiss: @escaping () -> Void) {
        self.eventId = eventId
        self.timeZone = timeZone
        self.onSaved = onSaved
        self.onDismiss = onDismiss
        func leer(_ k: String) -> Date? { JsonMaps.optionalStr(evento, k).flatMap { EbtFormat.parseDate($0) } }
        inicio = leer("startsAt")
        fin = leer("endsAt")
        var f: [String: Date] = [:]
        for c in Self.campos { f[c.clave] = leer(c.clave) }
        antes = f
        _fechas = State(initialValue: f)
    }

    /// Las mismas reglas que la API, dichas en claro.
    private var falta: String? {
        if let a = fechas["announceAt"], let p = fechas["publishAt"], a > p { return "El anuncio va antes de la publicación." }
        if let p = fechas["publishAt"], let s = fechas["salesStartAt"], p > s { return "La publicación va antes de que abra la venta." }
        if let s = fechas["salesStartAt"], let e = fechas["salesEndAt"], s >= e { return "La venta abre antes de cerrar." }
        if let e = fechas["salesEndAt"], let fin, e > fin { return "La venta no puede cerrar después de que termine el evento." }
        if let d = fechas["doorsAt"], let inicio, d > inicio { return "Las puertas abren antes de que empiece el evento." }
        return nil
    }

    var body: some View {
        EbtHoja(
            titulo: "Fechas de venta", accion: "Guardar", activa: falta == nil && fechas != antes, cargando: working,
            onAccion: { Task { await guardar() } }, onCerrar: onDismiss
        ) {
            ForEach(Self.campos, id: \.clave) { c in
                FechaOpcional(c.nombre, fecha: Binding(get: { fechas[c.clave] }, set: { fechas[c.clave] = $0 }))
                if c.clave != "doorsAt" { EbtDivider() }
            }
            if let mensaje = error ?? falta { Text(mensaje).font(.footnote).foregroundStyle(EbtColors.danger) }
        }
        .environment(\.timeZone, timeZone)
    }

    @MainActor
    private func guardar() async {
        // Solo lo que cambió: mover la apertura de venta también mueve la de cada boleto.
        var body: JsonObject = [:]
        for c in Self.campos where fechas[c.clave] != antes[c.clave] {
            body[c.clave] = fechas[c.clave].map { .string(FechaIso.texto($0)) } ?? .null
        }
        working = true
        error = nil
        do {
            try await EventConsoleRepository().setWindows(eventId: eventId, body: body)
            await onSaved()
        } catch {
            self.error = error.toUserMessage()
        }
        working = false
    }
}

// MARK: - Reparto entre canales

struct RepartoSheet: View {

    private static let canales: [(clave: String, nombre: String)] = [
        ("web", "En línea"), ("taquilla", "Taquilla"), ("api", "Socios"), ("phone", "Teléfono")
    ]

    let eventId: String
    let capacidad: Int
    let onSaved: () async -> Void
    let onDismiss: () -> Void

    private let antes: JsonObject
    @State private var partes: [String: String]
    @State private var working = false
    @State private var error: String?

    init(eventId: String, evento: JsonObject, capacidad: Int, onSaved: @escaping () async -> Void, onDismiss: @escaping () -> Void) {
        self.eventId = eventId
        self.capacidad = capacidad
        self.onSaved = onSaved
        self.onDismiss = onDismiss
        let c = JsonMaps.object(JsonMaps.object(evento, "metadata"), "channels")
        antes = c
        var p: [String: String] = [:]
        for (clave, _) in Self.canales {
            p[clave] = String(JsonMaps.int(JsonMaps.object(c, clave), "allocation") ?? (c.isEmpty && clave == "web" ? 100 : 0))
        }
        _partes = State(initialValue: p)
    }

    private func parte(_ k: String) -> Int { Int(partes[k] ?? "") ?? 0 }
    private var suma: Int { Self.canales.reduce(0) { $0 + parte($1.clave) } }

    var body: some View {
        EbtHoja(
            titulo: "Repartir boletos", accion: "Repartir", activa: suma == 100, cargando: working,
            onAccion: { Task { await guardar() } }, onCerrar: onDismiss
        ) {
            Text("Qué parte de los \(EbtFormat.int(capacidad)) boletos vende cada canal. Reemplaza el reparto anterior.")
                .font(.footnote).foregroundStyle(EbtColors.muted)
            ForEach(Self.canales, id: \.clave) { c in
                EbtTextField(
                    "\(c.nombre) (%)",
                    text: Binding(get: { partes[c.clave] ?? "" }, set: { partes[c.clave] = String($0.filter(\.isNumber).prefix(3)) }),
                    hint: "\(EbtFormat.int(capacidad * parte(c.clave) / 100)) boletos", keyboard: .numberPad
                )
            }
            Text(suma == 100 ? "Suma 100 %" : suma < 100 ? "Falta repartir \(100 - suma) %" : "Sobra \(suma - 100) %")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(suma == 100 ? EbtColors.success : EbtColors.danger)
            if let error { Text(error).font(.footnote).foregroundStyle(EbtColors.danger) }
        }
    }

    @MainActor
    private func guardar() async {
        var body: JsonObject = [:]
        for (clave, _) in Self.canales {
            var c = JsonMaps.object(antes, clave)
            c["enabled"] = .bool(parte(clave) > 0)
            c["allocation"] = .number(Double(parte(clave)))
            // La API pide estas listas aunque vayan vacías.
            if clave == "taquilla", c["locations"] == nil { c["locations"] = .array([]) }
            if clave == "api", c["partners"] == nil { c["partners"] = .array([]) }
            body[clave] = .object(c)
        }
        working = true
        error = nil
        do {
            let repo = EventConsoleRepository()
            try await repo.configureChannels(eventId: eventId, body: body)
            try await repo.allocate(eventId: eventId, totalTickets: capacidad)
            await onSaved()
        } catch {
            self.error = error.toUserMessage()
        }
        working = false
    }
}

// MARK: - Ventas para Excel

/// El archivo de ventas que da la API es de todo el cliente: aquí se deja solo este evento, con títulos en español.
enum VentasCsv {

    static func archivo(organizationId: String, evento: String, slug: String) async throws -> (url: URL, ventas: Int) {
        var filas: [[String]] = []
        var pagina = 1
        while pagina <= 20 {
            let texto = try await EventConsoleRepository().salesCsv(organizationId: organizationId, page: pagina)
            let leidas = leer(texto).dropFirst()
            filas += leidas.filter { $0.count >= 7 && $0[1] == evento }
            if leidas.count < 5000 { break }
            pagina += 1
        }
        let dia = DateFormatter()
        dia.locale = Locale(identifier: "en_US_POSIX")
        dia.timeZone = EbtFormat.timeZone
        dia.dateFormat = "dd/MM/yyyy HH:mm"
        var salida = [["Folio", "Evento", "Canal", "Total", "Moneda", "Fecha", "Correo"]]
        salida += filas.map { f in
            [f[0], f[1], channelLabel(f[2]), f[3], f[4], EbtFormat.parseDate(f[5]).map { dia.string(from: $0) } ?? f[5], f[6]]
        }
        let csv = salida.map { $0.map(celda).joined(separator: ",") }.joined(separator: "\r\n")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("ventas-\(slug).csv")
        // La marca del principio hace que Excel lea bien los acentos.
        try Data(("\u{FEFF}" + csv).utf8).write(to: url, options: .atomic)
        return (url, filas.count)
    }

    private static func celda(_ s: String) -> String {
        s.contains { ",\"\n\r".contains($0) } ? "\"" + s.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : s
    }

    static func leer(_ texto: String) -> [[String]] {
        var filas: [[String]] = [], fila: [String] = [], campo = "", entre = false
        let letras = Array(texto.unicodeScalars)
        var i = 0
        while i < letras.count {
            let c = letras[i]
            if entre {
                if c == "\"" {
                    if i + 1 < letras.count, letras[i + 1] == "\"" { campo.unicodeScalars.append(c); i += 1 } else { entre = false }
                } else {
                    campo.unicodeScalars.append(c)
                }
            } else if c == "\"" {
                entre = true
            } else if c == "," {
                fila.append(campo); campo = ""
            } else if c == "\n" {
                fila.append(campo); filas.append(fila); fila = []; campo = ""
            } else if c != "\r" {
                campo.unicodeScalars.append(c)
            }
            i += 1
        }
        if !campo.isEmpty || !fila.isEmpty { fila.append(campo); filas.append(fila) }
        return filas
    }
}

struct DescargarVentas: View {

    let event: EventCard

    private struct Archivo: Identifiable {
        let url: URL
        var id: String { url.path }
    }

    @State private var trabajando = false
    @State private var aviso: String?
    @State private var archivo: Archivo?

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            EbtSecondaryButton(trabajando ? "Preparando el archivo…" : "Descargar ventas en Excel", isEnabled: !trabajando) {
                Task { await descargar() }
            }
            if let aviso { Text(aviso).font(.footnote).foregroundStyle(EbtColors.muted) }
        }
        .sheet(item: $archivo) { a in HojaCompartir(url: a.url) }
    }

    @MainActor
    private func descargar() async {
        trabajando = true
        aviso = nil
        do {
            let r = try await VentasCsv.archivo(organizationId: event.organization.id, evento: event.title, slug: event.slug)
            if r.ventas == 0 { aviso = "Este evento todavía no tiene ventas completadas." } else { archivo = Archivo(url: r.url) }
        } catch {
            aviso = error.toUserMessage()
        }
        trabajando = false
    }
}

struct HojaCompartir: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
