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
        await load(eventId: eventId, organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(eventId: String, organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            let rows = try await repository.salesPace(organizationId: organizationId)
            let mine = rows.first { JsonMaps.str($0, "eventId") == eventId }
            state.load = .idle
            state.pace = mine
            state.paceMissing = mine == nil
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
    private var isMoney: Bool { (state.series?.unit ?? "").caseInsensitiveCompare("mxn") == .orderedSame }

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
                seriesHeader
                seriesBody
                exportNote
            }
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
    }

    @ViewBuilder
    private var paceSection: some View {
        if state.paceMissing {
            ConsoleNote("El ritmo de venta no incluye este evento todavía: la API lo calcula sobre los eventos con venta abierta en el periodo actual.")
                .padding(.horizontal, EbtDimens.gutter)
        } else {
            let risk = JsonMaps.str(pace, "riskLevel")
            KpiGrid(items: [
                Kpi(label: "Boletos vendidos", value: EbtFormat.int(JsonMaps.int(pace, "ticketsSold"))),
                Kpi(
                    label: "Ocupación",
                    value: JsonMaps.num(pace, "occupancyPercent").map { EbtFormat.percent($0 / 100) } ?? "—",
                    hint: JsonMaps.int(pace, "remainingCapacity").map { "Quedan \(EbtFormat.int($0))" }
                ),
                Kpi(label: "Ingreso bruto", value: EbtFormat.money(JsonMaps.num(pace, "grossRevenue"))),
                Kpi(
                    label: "Ritmo",
                    value: riskLabel(risk),
                    hint: JsonMaps.int(pace, "daysUntilEvent").map { "Faltan \($0) días" },
                    tone: riskTone(risk)
                )
            ])
            .padding(.horizontal, EbtDimens.gutter)

            EbtCard {
                EbtSectionHeader("Ritmo de venta", subtitle: "Real contra curva esperada")
                DataRow("Ritmo real", JsonMaps.num(pace, "actualPace").map { EbtFormat.percent($0) } ?? "—")
                DataRow("Ritmo esperado", JsonMaps.num(pace, "expectedPace").map { EbtFormat.percent($0) } ?? "—")
                DataRow("Diferencia", deltaLabel)
                DataRow("Capacidad", EbtFormat.int(JsonMaps.int(pace, "totalCapacity")))
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private var deltaLabel: String {
        guard let delta = JsonMaps.num(pace, "paceDelta") else { return "—" }
        return (delta >= 0 ? "+" : "") + EbtFormat.percent(delta)
    }

    private var metricPicker: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(reportMetrics) { option in
                    Button {
                        Task {
                            await viewModel.selectMetric(
                                eventId: event.id,
                                organizationId: organizationId,
                                metric: option.key
                            )
                        }
                    } label: {
                        Text(option.label)
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(option.key == state.metric ? EbtColors.ink : EbtColors.paper)
                            .padding(.horizontal, 16)
                            .frame(minHeight: 40)
                            .background(option.key == state.metric ? EbtColors.silver : EbtColors.surfaceHigh)
                            .clipShape(Capsule())
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain)
                    .disabled(state.seriesLoading)
                    .accessibilityAddTraits(option.key == state.metric ? [.isSelected] : [])
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private var seriesHeader: some View {
        EbtSectionHeader(state.series?.label ?? "Serie diaria", subtitle: seriesSubtitle)
            .padding(.horizontal, EbtDimens.gutter)
    }

    private var seriesSubtitle: String? {
        if state.seriesLoading { return "Cargando…" }
        guard let series = state.series else { return nil }
        if series.points.isEmpty { return "Sin movimientos en el periodo" }
        let total = series.points.reduce(0.0) { $0 + (JsonMaps.num($1, "value") ?? 0) }
        let formatted = isMoney ? EbtFormat.money(total) : EbtFormat.int(Int(total))
        return "\(series.points.count) días · total \(formatted)"
    }

    @ViewBuilder
    private var seriesBody: some View {
        if let error = state.seriesError {
            ConsoleNote(error, tone: .danger)
                .padding(.horizontal, EbtDimens.gutter)
        } else if let series = state.series, series.points.isEmpty {
            ConsoleNote("No hubo movimientos de esta métrica en el periodo que calcula la API.")
                .padding(.horizontal, EbtDimens.gutter)
        } else if let series = state.series {
            EbtCard {
                HStack {
                    Text("Día")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(EbtColors.muted)
                    Spacer(minLength: 0)
                    Text(isMoney ? "Importe" : "Cantidad")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(EbtColors.muted)
                }
                EbtDivider().padding(.vertical, 6)
                ForEach(Array(series.points.enumerated()), id: \.offset) { _, point in
                    let value = JsonMaps.num(point, "value") ?? 0
                    DataRow(
                        EbtFormat.day(JsonMaps.optionalStr(point, "bucket")) ?? JsonMaps.str(point, "bucket"),
                        isMoney ? EbtFormat.money(value) : EbtFormat.int(Int(value))
                    )
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    private var exportNote: some View {
        ConsoleNote(
            event.can("data:export")
                ? "Tu cuenta puede exportar datos, pero la API móvil no expone un endpoint de exportación: el CSV se descarga desde la consola web."
                : "La exportación a CSV exige el permiso data:export, que tu cuenta no tiene en este evento."
        )
        .padding(.horizontal, EbtDimens.gutter)
    }

    private func riskLabel(_ risk: String) -> String {
        switch risk.lowercased() {
        case "on_track": return "En ritmo"
        case "watch": return "Vigilar"
        case "at_risk": return "En riesgo"
        case "critical": return "Crítico"
        case "": return "—"
        default: return prettifyKey(risk)
        }
    }

    private func riskTone(_ risk: String) -> EbtTone {
        switch risk.lowercased() {
        case "on_track": return .success
        case "watch": return .info
        case "at_risk": return .warning
        case "critical": return .danger
        default: return .neutral
        }
    }
}
