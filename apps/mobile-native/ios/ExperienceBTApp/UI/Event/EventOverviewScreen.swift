import SwiftUI

struct OverviewUiState: Equatable, Sendable {
    var load = LoadState()
    var hub: EventHub?
    var live: AforoSnapshot?
    var executive: ExecutiveMetrics?
    /// Venta por día, para la gráfica de su tarjeta.
    var serie: [EbtPunto] = []
}

/// Resumen del evento.
///
/// El núcleo son los datos de `events/manage/{id}/hub`, que SÍ vienen por
/// evento: inventario y ventas agrupadas por canal. El aforo en vivo se pide
/// aparte y su bloque desaparece si responde 403 —un promotor sin
/// `analytics:read` no puede verlo y eso no es motivo para romper la pantalla—.
/// Lo mismo con `metrics/executive`, que además es de toda la organización.
final class EventOverviewViewModel: ObservableObject {

    @Published private(set) var state = OverviewUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    /// Lo último que se vio de cada evento con esta cuenta: al volver a entrar
    /// sale al instante y la red lo actualiza detrás.
    @MainActor private static var guardado: [String: OverviewUiState] = [:]
    private var clave = ""

    @MainActor
    func bind(eventId: String, organizationId: String, veVentas: Bool) async {
        guard bound != eventId else { return }
        bound = eventId
        clave = "\(AuthRepository.shared.bootstrap?.user.id ?? "")|\(eventId)"
        if let previo = Self.guardado[clave] { state = previo }
        await load(eventId: eventId, organizationId: organizationId, veVentas: veVentas, initial: state.hub == nil)
    }

    @MainActor
    func load(eventId: String, organizationId: String, veVentas: Bool, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            // Todo a la vez. Lo opcional puede faltar sin invalidar el resumen.
            let api = repository
            async let puerta = try? api.accessLive(organizationId: organizationId, eventId: eventId)
            // Al encargado del recinto la API no le abre las ventas de la organización.
            async let mes = veVentas ? (try? await api.executive(organizationId: organizationId, eventId: eventId)) : nil
            async let dias = try? api.timeseries(organizationId: organizationId, eventId: eventId, metric: "revenue")
            state.hub = try await api.hub(eventId: eventId)
            state.load = .idle
            state.live = await puerta
            state.executive = await mes
            state.serie = (await dias)?.points.map { punto -> EbtPunto in
                let valor = JsonMaps.num(punto, "value") ?? 0
                return EbtPunto(
                    eje: EbtFormat.day(JsonMaps.str(punto, "bucket")) ?? "",
                    valor: valor,
                    texto: EbtFormat.moneyCorto(valor)
                )
            } ?? []
            Self.guardado[clave] = state
        } catch {
            state.load = LoadState(error)
        }
    }
}

/// En iPad, un tablero en columnas junto al menú. En iPhone lo mismo vive en
/// `EventHomeScreen`, junto con los módulos.
struct EventOverviewScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventOverviewViewModel()

    private var state: OverviewUiState { viewModel.state }
    private var organizationId: String { event.organization.id }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.hub != nil,
            what: "el resumen de este evento",
            onRetry: { Task { await reload() } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(eventId: event.id, organizationId: organizationId, veVentas: event.can("order:read"))
        }
    }

    @ViewBuilder
    private var content: some View {
        if let hub = state.hub {
            loaded(hub)
        } else {
            EbtEmpty(
                "Sin datos del evento",
                body: "No pudimos cargar la información de este evento.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        }
    }

    private func reload() async {
        await viewModel.load(eventId: event.id, organizationId: organizationId, veVentas: event.can("order:read"), initial: false)
    }

    private func loaded(_ hub: EventHub) -> some View {
        let eventMap = hub.event ?? [:]
        let inventory = hub.inventory ?? [:]
        let channels = hub.channels ?? []
        let currency = monedaDe(hub)
        let revenue = channels.reduce(0.0) { $0 + channelRevenue($1) }
        let capacity = JsonMaps.int(inventory, "total")

        return ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                header(eventMap)

                VentaDelEvento(event: event, hub: hub, serie: state.serie, conDatos: true)
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()

                EbtTarjetaAforo(titulo: "Aforo", linea: capacity.map { "\(EbtFormat.int($0)) lugares en total" }, inventario: inventory)
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()

                EbtCard {
                    EbtSectionHeader("Venta por canal", subtitle: channels.isEmpty ? "Todavía no hay ventas" : "Dónde compró la gente")
                    ForEach(Array(channels.sorted { channelRevenue($0) > channelRevenue($1) }.enumerated()), id: \.offset) { _, row in
                        canal(row, total: revenue, currency: currency)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()

                doorSection
                executiveSection(currency: currency)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    private func header(_ eventMap: JsonObject) -> some View {
        let statusRaw = JsonMaps.str(eventMap, "status")
        let status = statusRaw.isEmpty ? event.status : statusRaw
        let title = JsonMaps.str(eventMap, "title")
        let startsAt = JsonMaps.optionalStr(eventMap, "startsAt") ?? event.startsAt
        let venueName = JsonMaps.optionalStr(JsonMaps.object(eventMap, "venue"), "name") ?? event.venue?.name

        return EbtPortada(
            url: event.image,
            titulo: title.isEmpty ? event.title : title,
            linea: [EbtFormat.eventDate(startsAt, en: JsonMaps.optionalStr(eventMap, "timezone") ?? event.timezone), venueName].joinedNonEmpty(),
            estado: EbtFormat.eventStatusLabel(event, status: status),
            tono: EbtFormat.eventTone(event, status: status)
        )
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private func canal(_ row: JsonObject, total: Double, currency: String) -> some View {
        let venta = channelRevenue(row)
        let parte = total > 0 ? venta / total : 0
        return EbtBarra(
            nombre: channelLabel(JsonMaps.str(row, "channel")),
            valor: EbtFormat.moneyCorto(venta, currency: currency),
            ratio: parte,
            detalle: "\(EbtFormat.int(channelOrders(row))) órdenes" + (total > 0 ? " · \(EbtFormat.percent(parte)) de la venta" : "")
        )
    }

    @ViewBuilder
    private var doorSection: some View {
        if let live = state.live, live.entriesToday != nil || live.exitsToday != nil {
            EbtCard {
                EbtSectionHeader("En la puerta hoy")
                KpiGrid(items: doorKpis(live))
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private func doorKpis(_ live: AforoSnapshot) -> [Kpi] {
        var items: [Kpi] = []
        if let entries = live.entriesToday { items.append(Kpi(label: "Entradas", value: EbtFormat.int(entries))) }
        if let exits = live.exitsToday { items.append(Kpi(label: "Salidas", value: EbtFormat.int(exits))) }
        return items
    }

    @ViewBuilder
    private func executiveSection(currency: String) -> some View {
        let kpis = executiveKpis(state.executive, currency: currency)
        if !kpis.isEmpty {
            EbtCard {
                EbtSectionHeader("Este mes")
                KpiGrid(items: kpis)
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }
}

func monedaDe(_ hub: EventHub?) -> String {
    JsonMaps.optionalStr(hub?.event ?? [:], "currency") ?? "MXN"
}

/// Lo que lleva vendido el evento, con su gráfica por día. Sin ventas lo dice en
/// palabras, y cuándo abre: una fila de ceros parece una falla.
struct VentaDelEvento: View {
    let event: EventCard
    let hub: EventHub
    let serie: [EbtPunto]
    var oscura = false
    /// En iPad cabe el promedio por orden.
    var conDatos = false

    var body: some View {
        let canales = hub.channels ?? []
        let moneda = monedaDe(hub)
        let venta = canales.reduce(0.0) { $0 + channelRevenue($1) }
        let ordenes = canales.reduce(0) { $0 + channelOrders($1) }
        let boletos = JsonMaps.int(hub.inventory ?? [:], "sold") ?? 0
        if venta > 0 || boletos > 0 || ordenes > 0 {
            TarjetaVenta(
                titulo: "Venta del evento",
                cifra: EbtFormat.moneyCorto(venta, currency: moneda),
                fuerte: boletos == 1 ? "1 boleto" : "\(EbtFormat.int(boletos)) boletos",
                suave: ordenes == 1 ? "1 orden" : "\(EbtFormat.int(ordenes)) órdenes",
                oscura: oscura,
                puntos: serie,
                datos: conDatos && ordenes > 0 ? [EbtDato("por orden", EbtFormat.moneyCorto((venta / Double(ordenes)).rounded(), currency: moneda))] : []
            )
        } else {
            TarjetaVenta(titulo: "Venta del evento", cifra: "Aún sin ventas", detalle: "\(Self.sinVentas(event)).", oscura: oscura)
        }
    }

    /// Por qué todavía no hay ventas, en palabras.
    static func sinVentas(_ event: EventCard) -> String {
        if let hito = HitoEvento(event), hito.abreVenta { return "La venta abre el \(EbtFormat.fechaLarga(hito.fecha, en: event.timezone).lowercased())" }
        if event.status.uppercased() == "DRAFT" { return "Publica el evento para empezar a vender" }
        return "Aquí verás cada compra en cuanto llegue"
    }
}

/// Se pinta únicamente lo que traiga valor: cero cifras inventadas.
func executiveKpis(_ metrics: ExecutiveMetrics?, currency: String) -> [Kpi] {
    guard let metrics else { return [] }
    var items: [Kpi] = []
    if let value = metrics.revenue { items.append(Kpi(label: "Ingresos", value: EbtFormat.moneyCorto(value, currency: currency))) }
    if let value = metrics.netRevenue { items.append(Kpi(label: "Ingresos netos", value: EbtFormat.moneyCorto(value, currency: currency))) }
    if let value = metrics.avgTicket { items.append(Kpi(label: "Boleto promedio", value: EbtFormat.moneyCorto(value, currency: currency))) }
    if let value = metrics.refunds { items.append(Kpi(label: "Reembolsos", value: EbtFormat.moneyCorto(value, currency: currency), tone: .warning)) }
    return items
}
