import SwiftUI

struct MetricOption: Identifiable, Equatable, Sendable {
    let key: String
    let label: String
    var id: String { key }
}

private let reportMetrics = [
    MetricOption(key: "revenue", label: "Ingresos"),
    MetricOption(key: "orders", label: "Órdenes"),
    MetricOption(key: "tickets", label: "Boletos"),
    MetricOption(key: "refunds", label: "Reembolsos"),
    MetricOption(key: "checkins", label: "Accesos")
]

struct ReportsUiState: Equatable, Sendable {
    var load = LoadState()
    var pace: JsonObject?
    var paceMissing = false
    var metric = "revenue"
    var series: TimeSeriesResult?
    var seriesLoading = false
    var seriesError: String?
    /// `nil`: no se ha podido leer, y entonces no se enseña.
    var origenes: OrigenesVenta?
}

/// Reportes del evento.
///
/// `metrics/events/sales-pace` devuelve una fila por evento de la organización:
/// la de este evento trae ritmo real contra ritmo esperado, ocupación e ingreso
/// bruto. `metrics/timeseries` SÍ acepta `eventId`, así que la tabla por día es
/// del evento y no de la organización.
final class EventReportsViewModel: ObservableObject {

    @Published private(set) var state = ReportsUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(eventId: String, organizationId: String) async {
        guard bound != eventId else { return }
        bound = eventId
        if let previo: ReportsUiState = Memoria.shared.leer("reportes:\(eventId)") { state = previo }
        await load(eventId: eventId, organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(eventId: String, organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial && state.series == nil, refreshing: !initial)
        do {
            async let enlaces = try? await EventsApi.origenes(eventId: eventId)
            let rows = try await repository.salesPace(organizationId: organizationId)
            let mine = rows.first { JsonMaps.str($0, "eventId") == eventId }
            state.load = .idle
            state.pace = mine
            state.paceMissing = mine == nil
            if let leidos = await enlaces, leidos.liga.hasPrefix("https://") { state.origenes = leidos }
        } catch {
            state.load = LoadState(error)
            return
        }
        await loadSeries(eventId: eventId, organizationId: organizationId, metric: state.metric)
    }

    /// Tocar la métrica ya seleccionada recarga su serie: nunca es un botón
    /// muerto.
    @MainActor
    func selectMetric(eventId: String, organizationId: String, metric: String) async {
        state.metric = metric
        await loadSeries(eventId: eventId, organizationId: organizationId, metric: metric)
    }

    @MainActor
    private func loadSeries(eventId: String, organizationId: String, metric: String) async {
        state.seriesLoading = true
        state.seriesError = nil
        do {
            state.series = try await repository.timeseries(
                organizationId: organizationId,
                eventId: eventId,
                metric: metric
            )
            state.seriesLoading = false
            Memoria.shared.guardar(state, en: "reportes:\(eventId)")
        } catch {
            state.seriesLoading = false
            state.series = nil
            state.seriesError = error.isForbidden
                ? "Tu cuenta no puede leer las series de este evento."
                : error.toUserMessage()
        }
    }
}

struct EventReportsScreen: View {

    let event: EventCard

    @StateObject private var viewModel = EventReportsViewModel()

    private var state: ReportsUiState { viewModel.state }
    private var organizationId: String { event.organization.id }
    private var pace: JsonObject { state.pace ?? [:] }
    private var isMoney: Bool { ["mxn", "currency"].contains((state.series?.unit ?? "").lowercased()) }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.pace != nil || state.series != nil,
            what: "los reportes de este evento",
            onRetry: { Task { await reload() } }
        ) {
            content
        }
        .task(id: event.id) {
            await viewModel.bind(eventId: event.id, organizationId: organizationId)
        }
    }

    private func reload() async {
        await viewModel.load(eventId: event.id, organizationId: organizationId, initial: false)
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                paceSection
                metricPicker
                seriesCard
                if let origenes = state.origenes { DeDondeLlegan(event: event, datos: origenes) }
                if event.can("data:export") {
                    DescargarVentas(event: event)
                        .padding(.horizontal, EbtDimens.gutter)
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    @ViewBuilder
    private var paceSection: some View {
        if state.paceMissing {
            ConsoleNote("El ritmo de venta aparece cuando el evento abre su venta.")
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            let risk = JsonMaps.str(pace, "riskLevel")
            EbtCifraPrincipal(
                label: "Ingreso bruto",
                value: EbtFormat.moneyCorto(JsonMaps.num(pace, "grossRevenue")),
                datos: [
                    EbtDato("Boletos", EbtFormat.int(JsonMaps.int(pace, "ticketsSold"))),
                    EbtDato("Ocupación", JsonMaps.num(pace, "occupancyPercent").map { EbtFormat.percent($0 / 100) } ?? "—"),
                    diasQueFaltan.map { EbtDato("Días para el evento", EbtFormat.int($0)) }
                ]
            )
            .padding(.horizontal, EbtDimens.gutter)
            .celda()

            // Sin boletos vendidos no hay ritmo: el servidor diría «en ritmo» aunque la venta no haya abierto.
            if (JsonMaps.int(pace, "ticketsSold") ?? 0) > 0 {
                EbtCard {
                    let real = JsonMaps.num(pace, "actualPace")
                    let esperado = JsonMaps.num(pace, "expectedPace")
                    EbtSectionHeader("Ritmo de venta", subtitle: fraseDeRitmo) {
                        EbtChip(platformRiskLabel(risk), tone: platformRiskTone(risk))
                    }
                    EbtBarra(nombre: "Vendido", valor: EbtFormat.percent(real), ratio: real ?? 0)
                    EbtBarra(nombre: "Lo esperado a esta fecha", valor: EbtFormat.percent(esperado), ratio: esperado ?? 0, color: EbtColors.faint)
                    if let quedan = JsonMaps.int(pace, "remainingCapacity") {
                        Text("Quedan \(EbtFormat.int(quedan)) lugares por vender")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        }
    }

    private var diasQueFaltan: Int? { JsonMaps.int(pace, "daysUntilEvent").flatMap { $0 >= 0 ? $0 : nil } }

    private var fraseDeRitmo: String? {
        guard let delta = JsonMaps.num(pace, "paceDelta") else { return nil }
        if delta >= 0.005 { return "Vas \(EbtFormat.percent(delta)) arriba de lo esperado" }
        if delta <= -0.005 { return "Vas \(EbtFormat.percent(-delta)) abajo de lo esperado" }
        return "Vas justo como se esperaba"
    }

    private var metricPicker: some View {
        EbtSegmentos(
            opciones: reportMetrics.map { ($0.key, $0.label) },
            elegida: Binding(get: { state.metric }, set: { metrica in
                guard !state.seriesLoading else { return }
                Task { await viewModel.selectMetric(eventId: event.id, organizationId: organizationId, metric: metrica) }
            })
        )
        .padding(.horizontal, EbtDimens.gutter)
    }

    private var seriesCard: some View {
        let puntos = (state.series?.points ?? []).map { punto -> EbtPunto in
            let valor = JsonMaps.num(punto, "value") ?? 0
            let dia = JsonMaps.str(punto, "bucket")
            return EbtPunto(eje: diaCorto(dia), valor: valor, texto: escrito(valor))
        }
        return EbtCard {
            EbtSectionHeader(
                "\(reportMetrics.first { $0.key == state.metric }?.label ?? "Ventas") por día",
                subtitle: lineaDeSerie(puntos)
            )
            if !puntos.isEmpty && !state.seriesLoading {
                EbtBarrasPorDia(puntos: puntos) { isMoney ? "$" + EbtFormat.corto($0) : EbtFormat.corto($0) }
                    .id(state.metric)
                    .padding(.top, 4)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    private func escrito(_ valor: Double) -> String {
        isMoney ? EbtFormat.moneyCorto(valor) : EbtFormat.int(Int(valor))
    }

    /// «9 dic 2026» → «9 dic»: el año no cambia dentro de la gráfica.
    private func diaCorto(_ iso: String) -> String {
        guard let dia = EbtFormat.day(iso) else { return iso }
        return dia.components(separatedBy: " ").prefix(2).joined(separator: " ")
    }

    private func lineaDeSerie(_ puntos: [EbtPunto]) -> String? {
        if state.seriesLoading { return "Cargando…" }
        if let error = state.seriesError { return error }
        if puntos.isEmpty { return "Sin movimientos en este periodo." }
        return "\(escrito(puntos.reduce(0) { $0 + $1.valor })) en \(puntos.count) días"
    }
}
