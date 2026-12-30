import SwiftUI

struct SettingsUiState: Equatable, Sendable {
    var load = LoadState()
    var hub: EventHub?
}

/// Ficha del evento: precios y reglas de compra se cambian aquí; fechas, canales y zonas, en su módulo.
final class EventSettingsViewModel: ObservableObject {

    @Published private(set) var state = SettingsUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        state.hub = Memoria.shared.leer("hub:\(eventId)")
        await load(eventId: eventId, initial: true)
    }

    @MainActor
    func load(eventId: String, initial: Bool) async {
        state.load = LoadState(loading: initial && state.hub == nil, refreshing: !initial)
        do {
            state.hub = try await repository.hub(eventId: eventId)
            state.load = .idle
        } catch {
            state.load = LoadState(error)
        }
    }
}

struct EventSettingsScreen: View {

    let event: EventCard
    let visibleModules: Set<String>
    let onOpenModule: (String) -> Void

    @StateObject private var viewModel = EventSettingsViewModel()

    private var state: SettingsUiState { viewModel.state }
    private var eventMap: JsonObject { state.hub?.event ?? [:] }
    private var inventory: JsonObject { state.hub?.inventory ?? [:] }

    private var currency: String {
        let raw = JsonMaps.str(eventMap, "currency")
        return raw.isEmpty ? "MXN" : raw
    }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.hub != nil,
            what: "la configuración de este evento",
            onRetry: { Task { await viewModel.load(eventId: event.id, initial: false) } }
        ) {
            content
        }
        .task(id: event.id) { await viewModel.bind(eventId: event.id) }
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                preciosCard
                ReglasCard(event: event)
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                FilaCard(event: event)
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                identityCard
                venueCard
                capacityCard
                policiesCard
                shortcuts
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(eventId: event.id, initial: false) }
    }

    @ViewBuilder
    private var preciosCard: some View {
        let ofertas = JsonMaps.list(eventMap, "offers").map(OfertaEvento.init)
        if !ofertas.isEmpty {
            PreciosCard(event: event, ofertas: ofertas, currency: currency) {
                await viewModel.load(eventId: event.id, initial: false)
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private var identityCard: some View {
        let title = JsonMaps.str(eventMap, "title")
        let statusRaw = JsonMaps.str(eventMap, "status")
        let status = statusRaw.isEmpty ? event.status : statusRaw
        return EbtCard {
            EbtSectionHeader(
                title.isEmpty ? event.title : title,
                subtitle: event.organization.name
            ) {
                EbtChip(EbtFormat.eventStatusLabel(event, status: status), tone: EbtFormat.eventTone(event, status: status))
            }
            if let description = JsonMaps.optionalStr(eventMap, "description") {
                DataRow("Descripción", description)
            }
            DataRow("Categoría", prettifyKey(JsonMaps.str(eventMap, "category")))
            if let genre = JsonMaps.optionalStr(eventMap, "genre") { DataRow("Género", genre) }
            if let rating = JsonMaps.optionalStr(eventMap, "rating") { DataRow("Clasificación", rating) }
            if let externalId = JsonMaps.optionalStr(eventMap, "externalId") { DataRow("Id externo", externalId) }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var venueCard: some View {
        let venueName = JsonMaps.optionalStr(JsonMaps.object(eventMap, "venue"), "name")
            ?? event.venue?.name
            ?? "Sin recinto"
        return EbtCard {
            EbtSectionHeader("Recinto y fechas")
            DataRow("Recinto", venueName)
            DataRow("Inicio", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "startsAt"), en: JsonMaps.optionalStr(eventMap, "timezone")) ?? "Sin definir")
            DataRow("Fin", EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "endsAt"), en: JsonMaps.optionalStr(eventMap, "timezone")) ?? "Sin definir")
            DataRow("Zona horaria", EbtFormat.timeZoneLabel(JsonMaps.optionalStr(eventMap, "timezone")))
            if let published = EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "publishedAt"), en: JsonMaps.optionalStr(eventMap, "timezone")) {
                DataRow("Publicado", published)
            }
            if let cancelled = EbtFormat.eventDate(JsonMaps.optionalStr(eventMap, "cancelledAt"), en: JsonMaps.optionalStr(eventMap, "timezone")) {
                DataRow("Cancelado", cancelled)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var capacityCard: some View {
        EbtCard {
            EbtSectionHeader("Aforo")
            DataRow(
                "Capacidad total",
                EbtFormat.int(JsonMaps.int(eventMap, "totalCapacity") ?? JsonMaps.int(inventory, "total"))
            )
            if let holdable = JsonMaps.int(eventMap, "holdableCapacity") {
                DataRow("Lugares que se pueden apartar", EbtFormat.int(holdable))
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private var policiesCard: some View {
        EbtCard {
            EbtSectionHeader("Políticas")
            DataRow("Reventa permitida", yesNo(JsonMaps.bool(eventMap, "allowResale")))
            DataRow("Transferencias", yesNo(JsonMaps.bool(eventMap, "transferAllowed")))
            DataRow("Reembolsable", yesNo(JsonMaps.bool(eventMap, "refundable")))
            DataRow("Boleto intransferible", yesNo(JsonMaps.bool(eventMap, "nonTransferable")))
            if let hold = JsonMaps.int(eventMap, "holdExpiration") {
                DataRow("Apartado expira en", "\(hold / 60) minutos")
            }
            DataRow("Precio dinámico", yesNo(JsonMaps.bool(eventMap, "enableDynamic")))
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var shortcuts: some View {
        let links = [
            ("schedule", "Fechas y funciones", "mod-calendario"),
            ("channels", "Canales e inventario", "mod-compartir"),
            ("zones", "Zonas de acceso", "mod-llegar"),
            ("domains", "Dominios", "mod-buscar")
        ].filter { visibleModules.contains($0.0) }

        if !links.isEmpty {
            VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                EbtSectionHeader("También se cambia")
                EbtCard(padding: 0) {
                    VStack(spacing: 0) {
                        ForEach(links, id: \.0) { key, label, icon in
                            if key != links.first?.0 { EbtDivider().padding(.leading, 52) }
                            EbtRow(title: label, icon: icon, action: { onOpenModule(key) })
                        }
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func yesNo(_ value: Bool?) -> String {
        guard let value else { return "Sin definir" }
        return value ? "Sí" : "No"
    }
}
