import SwiftUI

private struct ZonaCortesia: Identifiable, Equatable {
    let id: String
    let nombre: String
    let quedan: Int
}

private struct Invitado: Equatable {
    let nombre: String
    let correo: String
    let boletos: Int
    let fallo: String?

    var quien: String { nombre.isEmpty ? correo : nombre }
}

/// A quién se le regala, capturado persona por persona.
private struct Persona: Identifiable, Equatable {
    let id = UUID()
    var nombre = ""
    var correo = ""
    var boletos = 1

    var vacia: Bool { nombre.trimmingCharacters(in: .whitespaces).isEmpty && correo.trimmingCharacters(in: .whitespaces).isEmpty }
    var lista: Bool { correo.contains("@") }
    /// Un renglón como los lee el servidor: las comas separan, así que no caben en el nombre.
    var renglon: String {
        [nombre.replacingOccurrences(of: ",", with: " "), correo, String(boletos)]
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .joined(separator: ", ")
    }
}

/// Lo que el servidor leyó de la lista, antes o después de enviar.
private struct RespuestaCortesias: Identifiable, Equatable {
    let id = UUID()
    let invitados: [Invitado]
    let boletos: Int
    let errores: [String]

    init(_ r: JsonObject) {
        let antes = JsonMaps.list(r, "recipients")
        invitados = (antes.isEmpty ? JsonMaps.list(r, "results") : antes).map {
            Invitado(nombre: JsonMaps.str($0, "name"), correo: JsonMaps.str($0, "email"), boletos: JsonMaps.int($0, "quantity") ?? 1, fallo: JsonMaps.optionalStr($0, "error"))
        }
        boletos = JsonMaps.int(r, "totalTickets", "tickets") ?? 0
        errores = JsonMaps.list(r, "errors").map { "Renglón \(JsonMaps.int($0, "line") ?? 0): \(JsonMaps.str($0, "message"))" }
    }
}

/// Boletos sin costo: persona por persona o con la lista pegada. El servidor dice qué entendió y hasta
/// entonces se envían. Espejo de `EventCortesiasScreen.kt`.
struct EventCortesiasScreen: View {
    let event: EventCard

    @State private var zonas: [ZonaCortesia]?
    @State private var carga = LoadState()
    @State private var zona: String?
    @State private var pegada = false
    @State private var personas = [Persona()]
    @State private var lista = ""
    @State private var motivo = ""
    @State private var revisada: RespuestaCortesias?
    @State private var enviada: RespuestaCortesias?
    /// Dura hasta que el servidor contesta, aunque se corrija la lista: con el mismo folio, a quien ya le llegó no le llega otra vez.
    @State private var folioDeEnvio = UUID().uuidString
    @State private var ocupado = false
    @State private var fallo: String?

    /// El servidor acepta de 1 a 10 por persona.
    private static let maximo = 10

    private var texto: String {
        pegada ? lista : personas.filter { !$0.vacia }.map(\.renglon).joined(separator: "\n")
    }

    private var listaCompleta: Bool {
        if pegada { return lista.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 }
        let puestas = personas.filter { !$0.vacia }
        return !puestas.isEmpty && puestas.allSatisfy(\.lista)
    }

    private var conLugar: [ZonaCortesia] { (zonas ?? []).filter { $0.quedan > 0 } }

    var body: some View {
        ConsoleStateHost(state: carga, hasContent: zonas != nil, what: "las cortesías de este evento", onRetry: { Task { await pedir() } }) {
            ScrollView {
                Group {
                    if let enviada {
                        resultado(enviada)
                    } else if conLugar.isEmpty {
                        EbtEmpty("Sin lugares para regalar", body: "Este evento no tiene boletos disponibles en ninguna zona.", icono: "mod-regalo")
                    } else {
                        forma
                    }
                }
                .padding(.bottom, 32)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .task(id: event.id) { await pedir() }
        .sheet(item: $revisada) { confirmar($0) }
    }

    private var forma: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            if conLugar.count > 1 {
                EbtPildora(opciones: conLugar.map { (id: $0.id, nombre: $0.nombre) }, elegida: zona, nombre: "Zona") { zona = $0 }
            }
            if let elegida = conLugar.first(where: { $0.id == zona }) { resumen(elegida) }
            EbtSegmentos(opciones: [(valor: false, nombre: "Una por una"), (valor: true, nombre: "Pegar lista")], elegida: $pegada)
            if pegada {
                VStack(alignment: .leading, spacing: 6) {
                    TextoAlta(etiqueta: "Una persona por renglón", texto: $lista)
                    Text(verbatim: "Nombre, correo y cuántos boletos. Puedes pegarla de Excel.").font(.footnote).foregroundStyle(EbtColors.muted)
                }
            } else {
                ForEach($personas) { $persona in ficha($persona) }
                EbtSecondaryButton("Agregar otra persona") { personas.append(Persona()) }
            }
            EbtTextField("Motivo (opcional)", text: $motivo, hint: "Prensa, patrocinador, invitados del artista", submitLabel: .done)
            if revisada == nil, let fallo { Text(fallo).font(.subheadline).foregroundStyle(EbtColors.danger) }
            EbtPrimaryButton("Revisar antes de enviar", isEnabled: zona != nil && listaCompleta, isLoading: ocupado && revisada == nil) {
                Task { await mandar(soloRevisar: true) }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, EbtDimens.gapSmall)
    }

    private func resumen(_ elegida: ZonaCortesia) -> some View {
        let puestas = personas.filter { !$0.vacia }
        return EbtCifraPrincipal(
            label: "Quedan en \(elegida.nombre)",
            value: EbtFormat.int(elegida.quedan),
            detalle: "Llegan por correo y no cuestan nada",
            oscura: true,
            datos: pegada || puestas.isEmpty ? [] : [
                EbtDato(puestas.count == 1 ? "Persona" : "Personas", EbtFormat.int(puestas.count)),
                EbtDato("Boletos", EbtFormat.int(puestas.reduce(0) { $0 + $1.boletos }))
            ]
        )
    }

    private func ficha(_ persona: Binding<Persona>) -> some View {
        let actual = persona.wrappedValue
        let numero = (personas.firstIndex { $0.id == actual.id } ?? 0) + 1
        return VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            HStack {
                Text("Persona \(numero)").font(.headline).foregroundStyle(EbtColors.paper)
                Spacer(minLength: 0)
                if personas.count > 1 {
                    Button { personas.removeAll { $0.id == actual.id } } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(EbtColors.muted)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Quitar a la persona \(numero)")
                }
            }
            .frame(minHeight: 44)
            EbtTextField("Nombre", text: persona.nombre, contentType: .name)
            EbtTextField("Correo", text: persona.correo, keyboard: .emailAddress, contentType: .emailAddress)
            HStack(spacing: 4) {
                Text("Boletos").font(.body.weight(.medium)).foregroundStyle(EbtColors.paper)
                Spacer(minLength: 0)
                PosRedondo("minus", etiqueta: "Quitar un boleto", lleno: false, activo: actual.boletos > 1) { persona.wrappedValue.boletos -= 1 }
                Text(String(actual.boletos)).font(EbtTipo.cifra).monospacedDigit().foregroundStyle(EbtColors.paper).frame(minWidth: 44)
                PosRedondo("plus", etiqueta: "Agregar un boleto", lleno: true, activo: actual.boletos < Self.maximo) { persona.wrappedValue.boletos += 1 }
            }
            .padding(.top, 4)
        }
        .padding(EbtDimens.gutter)
        .superficie()
    }

    private func resultado(_ r: RespuestaCortesias) -> some View {
        let bien = r.invitados.filter { $0.fallo == nil }
        let mal = r.invitados.filter { $0.fallo != nil }
        return VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtCifraPrincipal(
                label: "Cortesías enviadas", value: EbtFormat.int(r.boletos),
                detalle: bien.count == 1 ? "A 1 persona, por correo" : "A \(EbtFormat.int(bien.count)) personas, por correo"
            )
            if !mal.isEmpty { Text("No salieron").font(EbtTipo.modulo).foregroundStyle(EbtColors.paper) }
            ForEach(mal.indices, id: \.self) { i in DataRow(mal[i].quien, mal[i].fallo ?? "") }
            ForEach(r.errores, id: \.self) { ConsoleNote($0, tone: .warning) }
            EbtSecondaryButton("Enviar más cortesías") { enviada = nil }
        }
        .padding(EbtDimens.gutter)
    }

    private func confirmar(_ r: RespuestaCortesias) -> some View {
        EbtHoja(
            titulo: "¿Las enviamos?", accion: r.boletos == 1 ? "Enviar 1 boleto" : "Enviar \(EbtFormat.int(r.boletos)) boletos",
            activa: !r.invitados.isEmpty, cargando: ocupado, error: fallo,
            onAccion: { Task { await mandar(soloRevisar: false) } }, onCerrar: { revisada = nil; fallo = nil }
        ) {
            Text("Salen de inmediato y no se pueden recoger del correo.").font(.body).foregroundStyle(EbtColors.muted)
            ForEach(r.errores, id: \.self) { ConsoleNote($0, tone: .warning) }
            ForEach(r.invitados.prefix(60).indices, id: \.self) { i in
                DataRow(r.invitados[i].quien, r.invitados[i].boletos == 1 ? "1 boleto" : "\(r.invitados[i].boletos) boletos")
            }
            if r.invitados.count > 60 { Text("y \(r.invitados.count - 60) personas más").font(.subheadline).foregroundStyle(EbtColors.muted) }
        }
    }

    @MainActor
    private func pedir() async {
        do {
            let hub = try await EventConsoleRepository().hub(eventId: event.id)
            let leidas = JsonMaps.list(hub.event ?? [:], "offers").map { o -> ZonaCortesia in
                let nombre = JsonMaps.str(o, "name")
                return ZonaCortesia(id: JsonMaps.str(o, "id"), nombre: nombre.isEmpty ? JsonMaps.str(o, "zone") : nombre, quedan: JsonMaps.int(o, "remainingQuantity") ?? 0)
            }
            .filter { !$0.id.isEmpty }
            zonas = leidas
            if zona == nil || !leidas.contains(where: { $0.id == zona && $0.quedan > 0 }) { zona = leidas.first { $0.quedan > 0 }?.id }
            carga = .idle
        } catch {
            guard !Task.isCancelled else { return }
            carga = LoadState(error)
        }
    }

    @MainActor
    private func mandar(soloRevisar: Bool) async {
        guard let zona else { return }
        ocupado = true
        fallo = nil
        defer { ocupado = false }
        var cuerpo: JsonObject = [
            "offerId": .string(zona),
            "list": .string(String(texto.trimmingCharacters(in: .whitespacesAndNewlines).prefix(40_000))),
            "dryRun": .bool(soloRevisar)
        ]
        let razon = motivo.trimmingCharacters(in: .whitespacesAndNewlines)
        if !razon.isEmpty { cuerpo["reason"] = .string(String(razon.prefix(80))) }
        if !soloRevisar { cuerpo["batchId"] = .string(folioDeEnvio) }
        do {
            let r = RespuestaCortesias(JsonMaps.toObject(try await ApiClient.shared.post("events/manage/\(event.id)/comps", body: cuerpo)))
            if soloRevisar {
                revisada = r
            } else {
                revisada = nil
                enviada = r
                folioDeEnvio = UUID().uuidString
                lista = ""
                personas = [Persona()]
                await pedir()
            }
        } catch {
            fallo = !soloRevisar && error.isOffline ? "Se cortó la conexión. Vuelve a enviar: a quien ya le llegó no le llega otra vez." : error.toUserMessage()
        }
    }
}
