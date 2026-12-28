import SwiftUI

private struct EnEspera: Identifiable, Equatable {
    let id: String
    let nombre: String
    let boletos: Int
    let estado: String
    let desde: String
}

private struct ListaEspera: Equatable {
    var filas: [EnEspera] = []
    var porEstado: [String: Int] = [:]

    func cuantos(_ estado: String) -> Int { porEstado[estado] ?? 0 }
    var total: Int { porEstado.values.reduce(0, +) }
}

/// Quién quiere entrar y no alcanzó boleto, en su orden, y el aviso por correo
/// cuando se liberan lugares. Espejo de `EventEsperaScreen.kt`.
struct EventEsperaScreen: View {
    let event: EventCard
    let puedeAvisar: Bool

    @State private var datos: ListaEspera?
    @State private var carga = LoadState()
    @State private var hoja = false
    @State private var lote = 50
    /// La misma llave mientras no se sepa si salió: un reintento no manda dos correos.
    @State private var llave = UUID().uuidString
    @State private var enviando = false
    @State private var fallo: String?
    @State private var hecho: String?

    var body: some View {
        ConsoleStateHost(state: carga, hasContent: datos != nil, what: "la lista de espera", onRetry: { Task { await pedir() } }) {
            if let d = datos { lista(d) }
        }
        .task(id: event.id) { await pedir() }
        .sheet(isPresented: $hoja) { avisar }
    }

    private func lista(_ d: ListaEspera) -> some View {
        let esperan = d.cuantos("PENDING")
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if d.total == 0 {
                    EbtEmpty("Nadie en espera", body: "Cuando el evento se agote, la tienda ofrece apuntarse y aquí ves quién quiere entrar.", icono: "mod-reloj")
                } else {
                    VStack(spacing: EbtDimens.gap) {
                        EbtCifraPrincipal(
                            label: "Esperan lugar", value: EbtFormat.int(esperan), oscura: puedeAvisar && esperan > 0,
                            datos: [EbtDato("avisados", EbtFormat.int(d.cuantos("NOTIFIED"))), EbtDato("ya compraron", EbtFormat.int(d.cuantos("CONVERTED")))]
                        )
                        if puedeAvisar && esperan > 0 { EbtPrimaryButton("Avisar que hay lugares") { fallo = nil; hoja = true } }
                        if let hecho { ConsoleNote(hecho, tone: .success) }
                    }
                    .padding(EbtDimens.gutter)
                    Text("En su orden")
                        .font(EbtTipo.modulo)
                        .foregroundStyle(EbtColors.paper)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.top, 8)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(d.filas) { f in
                        EbtRow(
                            title: f.nombre,
                            subtitle: [f.boletos == 1 ? "1 boleto" : "\(f.boletos) boletos", EbtFormat.dayShort(f.desde).map { "desde el \($0)" }].compactMap { $0 }.joined(separator: ", "),
                            avatar: f.nombre
                        ) { chip(f.estado) }
                    }
                    if d.total > d.filas.count {
                        ConsoleNote("Se muestran los primeros \(EbtFormat.int(d.filas.count)) de \(EbtFormat.int(d.total)).").padding(EbtDimens.gutter)
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await pedir() }
    }

    @ViewBuilder
    private func chip(_ estado: String) -> some View {
        switch estado {
        case "NOTIFIED": EbtChip("Avisado", tone: .info)
        case "CONVERTED": EbtChip("Compró", tone: .success)
        case "EXPIRED", "CANCELLED": EbtChip("Salió")
        default: EbtChip("Espera", tone: .warning)
        }
    }

    private var avisar: some View {
        let cuantos = min(lote, datos?.cuantos("PENDING") ?? 0)
        return EbtHoja(
            titulo: "Avisar por correo", accion: cuantos == 1 ? "Avisar a 1 persona" : "Avisar a \(cuantos) personas",
            activa: cuantos > 0, cargando: enviando, error: fallo,
            onAccion: { Task { await mandar() } }, onCerrar: { hoja = false }
        ) {
            Text("Reciben el enlace para comprar en el orden en que se apuntaron. El correo sale de inmediato.")
                .font(.body)
                .foregroundStyle(EbtColors.muted)
            EbtSegmentos(opciones: [(valor: 10, nombre: "10"), (valor: 50, nombre: "50"), (valor: 200, nombre: "200")], elegida: $lote)
        }
        .presentationDetents([.medium, .large])
    }

    @MainActor
    private func pedir() async {
        do {
            async let filas = ApiClient.shared.get("waitlist/event/\(event.id)", query: ["limit": "200"])
            async let cifras = ApiClient.shared.get("waitlist/event/\(event.id)/stats")
            var nueva = ListaEspera()
            nueva.filas = JsonMaps.toList(try await filas).map { f in
                let nombre = [JsonMaps.str(f, "firstName"), JsonMaps.str(f, "lastName")].filter { !$0.isEmpty }.joined(separator: " ")
                return EnEspera(
                    id: JsonMaps.str(f, "id"), nombre: nombre.isEmpty ? JsonMaps.str(f, "email") : nombre,
                    boletos: JsonMaps.int(f, "quantity") ?? 1, estado: JsonMaps.str(f, "status"), desde: JsonMaps.str(f, "createdAt")
                )
            }
            for fila in JsonMaps.list(JsonMaps.toObject(try await cifras), "byStatus") {
                nueva.porEstado[JsonMaps.str(fila, "status")] = JsonMaps.int(fila, "_count") ?? 0
            }
            datos = nueva
            carga = .idle
        } catch {
            guard !Task.isCancelled else { return }
            carga = LoadState(error)
        }
    }

    @MainActor
    private func mandar() async {
        enviando = true
        fallo = nil
        defer { enviando = false }
        do {
            let r = JsonMaps.toObject(try await ApiClient.shared.post("waitlist/event/\(event.id)/notify", query: ["limit": "\(lote)"], headers: ["Idempotency-Key": llave]))
            let avisados = JsonMaps.int(r, "notified") ?? 0
            hecho = avisados == 1 ? "Se avisó a 1 persona." : "Se avisó a \(EbtFormat.int(avisados)) personas."
            llave = UUID().uuidString
            hoja = false
            await pedir()
        } catch {
            fallo = error.toUserMessage()
        }
    }
}
