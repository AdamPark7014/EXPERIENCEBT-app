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

/// Boletos sin costo: se pega la lista, el servidor dice qué entendió y hasta
/// entonces se envían. Espejo de `EventCortesiasScreen.kt`.
struct EventCortesiasScreen: View {
    let event: EventCard

    @State private var zonas: [ZonaCortesia]?
    @State private var carga = LoadState()
    @State private var zona: String?
    @State private var lista = ""
    @State private var motivo = ""
    @State private var revisada: RespuestaCortesias?
    @State private var enviada: RespuestaCortesias?
    @State private var ocupado = false
    @State private var fallo: String?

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
        VStack(alignment: .leading, spacing: 14) {
            Text("Cada persona recibe sus boletos por correo, sin costo.").font(.body).foregroundStyle(EbtColors.muted)
            EbtPildora(opciones: conLugar.map { (id: $0.id, nombre: $0.nombre) }, elegida: zona, nombre: "Zona") { zona = $0 }
            if let elegida = conLugar.first(where: { $0.id == zona }) {
                Text("Quedan \(EbtFormat.int(elegida.quedan)) en \(elegida.nombre)").font(.subheadline).foregroundStyle(EbtColors.muted)
            }
            VStack(alignment: .leading, spacing: 6) {
                TextoAlta(etiqueta: "Una persona por renglón", texto: $lista)
                Text("Ana López, ana@correo.com, 2").font(.footnote).foregroundStyle(EbtColors.muted)
            }
            EbtTextField("Motivo (opcional)", text: $motivo, hint: "Prensa, patrocinador, invitados del artista", submitLabel: .done)
            if revisada == nil, let fallo { Text(fallo).font(.subheadline).foregroundStyle(EbtColors.danger) }
            EbtPrimaryButton(
                "Revisar la lista", isEnabled: zona != nil && lista.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3,
                isLoading: ocupado && revisada == nil
            ) { Task { await mandar(soloRevisar: true) } }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, EbtDimens.gapSmall)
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
            "list": .string(String(lista.trimmingCharacters(in: .whitespacesAndNewlines).prefix(40_000))),
            "dryRun": .bool(soloRevisar)
        ]
        let razon = motivo.trimmingCharacters(in: .whitespacesAndNewlines)
        if !razon.isEmpty { cuerpo["reason"] = .string(String(razon.prefix(80))) }
        do {
            let r = RespuestaCortesias(JsonMaps.toObject(try await ApiClient.shared.post("events/manage/\(event.id)/comps", body: cuerpo)))
            if soloRevisar {
                revisada = r
            } else {
                revisada = nil
                enviada = r
                lista = ""
                await pedir()
            }
        } catch {
            // Si se cortó a medio envío pueden haber salido boletos: repetir a ciegas mandaría otros.
            fallo = !soloRevisar && error.isOffline ? "Se cortó la conexión. Revisa en Ventas cuáles salieron antes de volver a enviar." : error.toUserMessage()
        }
    }
}
