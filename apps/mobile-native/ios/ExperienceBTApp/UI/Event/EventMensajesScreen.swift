import SwiftUI

/*
 * Mensajes del evento: un hilo por tema y uno por estación. Qué hilos ve cada
 * quien y dónde puede escribir lo decide la API; aquí solo se pinta.
 * Espejo de `EventMensajesScreen.kt`.
 */

struct HiloEvento: Identifiable, Equatable, Sendable {
    let id: String
    let titulo: String
    let tipo: String
    let audiencia: String
    let sinLeer: Int
    let ultimo: String?
}

struct CarrilEvento: Identifiable, Equatable, Sendable {
    let nombre: String
    let hilos: [HiloEvento]
    var id: String { nombre }
}

struct MensajeEvento: Identifiable, Equatable, Sendable {
    let id: String
    let texto: String
    let autor: String
    let puesto: String
    let mio: Bool
    let nota: Bool
    let fecha: String

    init(_ m: JsonObject) {
        id = JsonMaps.str(m, "id")
        texto = JsonMaps.str(m, "body")
        autor = JsonMaps.str(m, "authorName")
        puesto = JsonMaps.str(m, "authorLevel")
        mio = JsonMaps.bool(m, "mine") ?? false
        nota = JsonMaps.bool(m, "internalNote") ?? false
        fecha = JsonMaps.str(m, "createdAt")
    }
}

struct HiloAbierto: Equatable, Sendable {
    let titulo: String
    let audiencia: String
    let escribe: Bool
    let cerrado: Bool
    var mensajes: [MensajeEvento]
}

enum MensajesApi {
    static func carriles(eventId: String) async throws -> [CarrilEvento] {
        let raiz = JsonMaps.toObject(try await ApiClient.shared.get("events/\(eventId)/conversation"))
        return JsonMaps.list(raiz, "lanes").map { carril in
            CarrilEvento(
                nombre: JsonMaps.str(carril, "label"),
                hilos: JsonMaps.list(carril, "threads").map { h in
                    HiloEvento(
                        id: JsonMaps.str(h, "id"),
                        titulo: JsonMaps.str(h, "title"),
                        tipo: JsonMaps.str(h, "kind"),
                        audiencia: JsonMaps.str(h, "audience"),
                        sinLeer: JsonMaps.int(h, "unread") ?? 0,
                        ultimo: JsonMaps.optionalStr(h, "lastMessageAt")
                    )
                }
            )
        }
        .filter { !$0.hilos.isEmpty }
    }

    static func hilo(eventId: String, hiloId: String) async throws -> HiloAbierto {
        let raiz = JsonMaps.toObject(try await ApiClient.shared.get("events/\(eventId)/conversation/threads/\(hiloId)/messages"))
        let h = JsonMaps.object(raiz, "thread")
        return HiloAbierto(
            titulo: JsonMaps.str(h, "title"),
            audiencia: JsonMaps.str(h, "audience"),
            escribe: JsonMaps.bool(h, "canWrite") ?? false,
            cerrado: JsonMaps.bool(h, "closed") ?? false,
            mensajes: JsonMaps.list(raiz, "messages").map { MensajeEvento($0) }
        )
    }

    static func escribir(eventId: String, hiloId: String, texto: String) async throws -> MensajeEvento {
        let cuerpo: JsonObject = ["body": .string(texto), "internalNote": .bool(false)]
        return MensajeEvento(JsonMaps.toObject(try await ApiClient.shared.post("events/\(eventId)/conversation/threads/\(hiloId)/messages", body: cuerpo)))
    }

    /// Cuántos mensajes hay sin leer; nil si no se pudo saber.
    static func sinLeer(eventId: String) async -> Int? {
        guard let carriles = try? await carriles(eventId: eventId) else { return nil }
        return carriles.flatMap(\.hilos).reduce(0) { $0 + $1.sinLeer }
    }
}

extension View {
    /// Mientras la pantalla está a la vista, vuelve a pedir cada tanto.
    func cadaRato<Clave: Equatable>(_ clave: Clave, segundos: UInt64, pedir: @escaping @MainActor () async -> Void) -> some View {
        modifier(CadaRato(clave: clave, segundos: segundos, pedir: pedir))
    }
}

private struct CadaRato<Clave: Equatable>: ViewModifier {
    let clave: Clave
    let segundos: UInt64
    let pedir: @MainActor () async -> Void

    @Environment(\.scenePhase) private var fase

    private struct Llave: Equatable {
        let clave: Clave
        let activa: Bool
    }

    func body(content: Content) -> some View {
        content.task(id: Llave(clave: clave, activa: fase != .background)) {
            guard fase != .background else { return }
            while !Task.isCancelled {
                await pedir()
                try? await Task.sleep(nanoseconds: segundos * 1_000_000_000)
            }
        }
    }
}

// MARK: - Los hilos

struct EventMensajesScreen: View {
    let eventId: String
    let onOpenHilo: (String) -> Void

    @State private var carriles: [CarrilEvento]?
    @State private var carga = LoadState()

    var body: some View {
        ConsoleStateHost(state: carga, hasContent: carriles != nil, what: "los mensajes de este evento", onRetry: { Task { await pedir() } }) {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    let lista = carriles ?? []
                    if lista.isEmpty {
                        EbtEmpty("Sin conversaciones", body: "Aquí hablan el equipo, las taquillas y las puertas de este evento.", icono: "mod-chat")
                    }
                    ForEach(lista) { carril in
                        Text(carril.nombre)
                            .font(EbtTipo.modulo)
                            .foregroundStyle(EbtColors.paper)
                            .padding(.horizontal, EbtDimens.gutter)
                            .padding(.top, 18)
                            .padding(.bottom, 6)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(carril.hilos) { hilo in renglon(hilo) }
                    }
                }
                .padding(.bottom, 32)
            }
            .refreshable { await pedir() }
        }
        .cadaRato(eventId, segundos: 15) { await pedir() }
    }

    private func renglon(_ h: HiloEvento) -> some View {
        let nuevo = h.sinLeer > 0
        let icono = h.tipo == "BROADCAST" ? "megaphone" : h.tipo == "STATION" ? h.iconoEstacion : "bubble.left.and.bubble.right"
        return Button { onOpenHilo(h.id) } label: {
            HStack(spacing: 14) {
                Image(systemName: icono)
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(nuevo ? Color.white : EbtColors.paper)
                    .frame(width: 50, height: 50)
                    .background(nuevo ? AnyShapeStyle(EbtColors.cta) : AnyShapeStyle(EbtColors.surfaceHigh), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(h.titulo).font(.body.weight(nuevo ? .bold : .semibold)).foregroundStyle(EbtColors.paper).lineLimit(2)
                    if !h.audiencia.isEmpty { Text(h.audiencia).font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 5) {
                    if let cuando = cuando(h.ultimo) { Text(cuando).font(.caption).foregroundStyle(EbtColors.muted) }
                    if nuevo { EbtGlobo(n: h.sinLeer) }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }

    /// Hoy la hora; antes, el día.
    private func cuando(_ iso: String?) -> String? {
        guard let fecha = EbtFormat.parseDate(iso) else { return nil }
        let dia = EbtFormat.diaRelativo(fecha)
        return dia == "Hoy" ? EbtFormat.time(fecha) : dia
    }

    @MainActor
    private func pedir() async {
        do {
            carriles = try await MensajesApi.carriles(eventId: eventId)
            carga = .idle
        } catch {
            guard !Task.isCancelled else { return }
            carga = LoadState(error)
        }
    }
}

// MARK: - Un hilo

struct EventHiloScreen: View {
    let eventId: String
    let hiloId: String
    let onBack: () -> Void

    @State private var hilo: HiloAbierto?
    @State private var carga = LoadState()
    @State private var texto = ""
    @State private var enviando = false
    @State private var fallo: String?
    @FocusState private var escribiendo: Bool

    var body: some View {
        EbtModuleScaffold(title: hilo?.titulo ?? "Mensajes", context: hilo?.audiencia, onBack: onBack) {
            ConsoleStateHost(state: carga, hasContent: hilo != nil, what: "esta conversación", onRetry: { Task { await pedir() } }) {
                if let hilo { conversacion(hilo) }
            }
        }
        .bottomBar { if let hilo { redactar(hilo) } }
        .cadaRato(hiloId, segundos: 6) { if !enviando { await pedir() } }
    }

    @ViewBuilder
    private func conversacion(_ h: HiloAbierto) -> some View {
        if h.mensajes.isEmpty {
            VStack {
                Spacer()
                EbtEmpty("Todavía no hay mensajes", body: h.escribe ? "Escribe el primero. \(h.audiencia)." : "Los avisos del evento salen aquí.", icono: "mod-chat")
                Spacer()
            }
        } else {
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(h.mensajes.indices, id: \.self) { i in
                        let m = h.mensajes[i]
                        let antes = i > 0 ? h.mensajes[i - 1] : nil
                        let dia = EbtFormat.parseDate(m.fecha).map { EbtFormat.diaRelativo($0) }
                        let otroDia = dia != antes.flatMap { EbtFormat.parseDate($0.fecha) }.map { EbtFormat.diaRelativo($0) }
                        if otroDia, let dia {
                            Text(dia).font(.footnote.weight(.semibold)).foregroundStyle(EbtColors.muted).padding(.top, 14).padding(.bottom, 6)
                        }
                        globo(m, conNombre: !m.mio && (otroDia || antes?.autor != m.autor))
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 14)
            }
            // La conversación se lee desde abajo: el mensaje nuevo queda junto al teclado.
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
        }
    }

    private func globo(_ m: MensajeEvento, conNombre: Bool) -> some View {
        let tinta = m.mio ? Color.white : EbtColors.paper
        let fondo: AnyShapeStyle = m.mio ? AnyShapeStyle(EbtColors.cta) : AnyShapeStyle(m.nota ? EbtColors.warning.opacity(0.16) : EbtColors.surfaceHigh)
        return VStack(alignment: m.mio ? .trailing : .leading, spacing: 4) {
            if conNombre {
                HStack(spacing: 6) {
                    Text(m.autor).font(.footnote.weight(.semibold)).foregroundStyle(EbtColors.paper)
                    if !m.puesto.isEmpty { Text(m.puesto).font(.footnote).foregroundStyle(EbtColors.muted) }
                }
                .padding(.leading, 6)
            }
            VStack(alignment: .trailing, spacing: 2) {
                VStack(alignment: .leading, spacing: 2) {
                    if m.nota { Text("Nota interna").font(.caption.weight(.semibold)).foregroundStyle(m.mio ? Color.white : EbtColors.warning) }
                    Text(m.texto).font(.body).foregroundStyle(tinta).textSelection(.enabled)
                }
                if let hora = EbtFormat.time(m.fecha) { Text(hora).font(.caption).foregroundStyle(m.mio ? Color.white.opacity(0.88) : EbtColors.muted) }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .background(fondo, in: UnevenRoundedRectangle(
                topLeadingRadius: 20, bottomLeadingRadius: m.mio ? 20 : 6, bottomTrailingRadius: m.mio ? 6 : 20, topTrailingRadius: 20, style: .continuous
            ))
            .frame(maxWidth: 300, alignment: m.mio ? .trailing : .leading)
        }
        .frame(maxWidth: .infinity, alignment: m.mio ? .trailing : .leading)
        .padding(.top, conNombre ? 12 : 3)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func redactar(_ h: HiloAbierto) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let fallo { Text(fallo).font(.footnote).foregroundStyle(EbtColors.danger).padding(.leading, 8) }
            if h.escribe {
                let puede = !texto.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !enviando
                HStack(alignment: .bottom, spacing: 8) {
                    TextField("", text: $texto, prompt: Text("Escribe un mensaje").foregroundStyle(EbtColors.muted), axis: .vertical)
                        .lineLimit(1...5)
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                        .focused($escribiendo)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 12)
                        .frame(minHeight: 48)
                        .background(EbtColors.surfaceHigh, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                        .accessibilityLabel("Escribe un mensaje")
                    Button { Task { await enviar() } } label: {
                        Image(systemName: "arrow.up")
                            .font(.system(size: 19, weight: .bold))
                            .foregroundStyle(puede ? Color.white : EbtColors.faint)
                            .frame(width: 48, height: 48)
                            .background(puede ? AnyShapeStyle(EbtColors.cta) : AnyShapeStyle(EbtColors.surfaceHigh), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .disabled(!puede)
                    .accessibilityLabel("Enviar")
                }
            } else {
                Label(h.cerrado ? "Este tema ya se cerró." : "Aquí solo se leen los avisos.", systemImage: "lock")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
                    .padding(8)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(EbtColors.ink)
        .overlay(alignment: .top) { EbtDivider() }
    }

    @MainActor
    private func pedir() async {
        do {
            hilo = try await MensajesApi.hilo(eventId: eventId, hiloId: hiloId)
            carga = .idle
        } catch {
            guard !Task.isCancelled else { return }
            carga = LoadState(error)
        }
    }

    @MainActor
    private func enviar() async {
        let limpio = String(texto.trimmingCharacters(in: .whitespacesAndNewlines).prefix(4000))
        guard !limpio.isEmpty, !enviando else { return }
        enviando = true
        fallo = nil
        defer { enviando = false }
        do {
            let nuevo = try await MensajesApi.escribir(eventId: eventId, hiloId: hiloId, texto: limpio)
            if hilo?.mensajes.contains(where: { $0.id == nuevo.id }) == false { hilo?.mensajes.append(nuevo) }
            texto = ""
        } catch {
            // El texto se queda escrito para volver a mandarlo.
            fallo = error.toUserMessage(fallback: "No se envió. Inténtalo otra vez.")
        }
    }
}

private extension HiloEvento {
    /// Una caja y una puerta se distinguen sin leer.
    var iconoEstacion: String {
        let nombre = (titulo + " " + audiencia).lowercased()
        if nombre.contains("taquilla") || nombre.contains("caja") { return "storefront" }
        if nombre.contains("puerta") || nombre.contains("acceso") { return "qrcode.viewfinder" }
        return "mappin.and.ellipse"
    }
}
