import SwiftUI

/// Cifras del resumen ejecutivo en el rango elegido y el ritmo de venta de cada
/// evento. Una mitad que falle no tumba la otra.
struct PlatformReportsScreen: View {

    let onOpenEvent: (String) -> Void

    @StateObject private var executive = PlatformLoader<ExecutiveMetrics>()
    @StateObject private var pace = PlatformLoader<[SalesPaceRow]>()
    @ObservedObject private var scope = PlatformScope.shared

    /// `0` es el periodo que la API toma por omisión.
    @State private var days = 0

    private struct Load: Hashable {
        let organizationId: String?
        let days: Int
    }

    private struct Period: Identifiable {
        let days: Int
        let label: String
        var id: Int { days }
    }

    private static let periods = [
        Period(days: 0, label: "Mes en curso"),
        Period(days: 7, label: "7 días"),
        Period(days: 30, label: "30 días"),
        Period(days: 90, label: "90 días")
    ]

    private let repository = PlatformRepository()

    init(onOpenEvent: @escaping (String) -> Void) {
        self.onOpenEvent = onOpenEvent
    }

    var body: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                if !scope.orgs.isEmpty {
                    PlatformScopeBar(orgs: scope.orgs, selected: scope.selected) { scope.select($0) }
                }
                periodBar
                heroe
                executiveCard
                    .padding(.horizontal, EbtDimens.gutter)
                EbtSectionHeader("Ritmo de venta por evento", subtitle: "Mes en curso")
                    .padding(.horizontal, EbtDimens.gutter)
                paceSection
            }
            .padding(.vertical, EbtDimens.gapSmall)
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
        .task(id: Load(organizationId: scope.selected, days: days)) { await reload() }
    }

    private var periodBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(Self.periods) { period in
                    EbtFilterChip(period.label, isSelected: days == period.days) { days = period.days }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    @ViewBuilder
    private var heroe: some View {
        if let metrics = executive.value, let ingresos = metrics.revenue {
            EbtCifraPrincipal(
                label: "Ingresos",
                value: EbtFormat.moneyCorto(ingresos),
                detalle: Self.periods.first { $0.days == days }?.label,
                datos: [
                    metrics.ordersCount.map { EbtDato("Órdenes", EbtFormat.int($0)) },
                    metrics.ticketsSold.map { EbtDato("Boletos", EbtFormat.int($0)) },
                    metrics.occupancyRate.map { EbtDato("Ocupación", EbtFormat.percent($0)) }
                ]
            )
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    /// Ya van en la cifra principal: el detalle no los repite.
    private func detalle(_ metrics: ExecutiveMetrics) -> [Kpi] {
        let todos = platformExecutiveKpis(metrics)
        guard metrics.revenue != nil else { return todos }
        let arriba: Set<String> = ["Ingresos", "Órdenes", "Boletos vendidos", "Ocupación"]
        return todos.filter { !arriba.contains($0.label) }
    }

    private var executiveCard: some View {
        let label = Self.periods.first { $0.days == days }?.label
        return EbtCard {
            EbtSectionHeader(executive.value?.revenue == nil ? "Resumen" : "Detalle", subtitle: label)
                .padding(.bottom, EbtDimens.gapSmall)
            if let error = executive.error {
                PlatformCardFailure(error: error, what: "el resumen ejecutivo", onRetry: { Task { await reload() } })
                if needsClient(error) {
                    PlatformCardEmpty("Elige un cliente arriba para calcularlo.")
                }
            } else if let metrics = executive.value {
                if metrics.hasNumbers {
                    KpiGrid(items: detalle(metrics))
                } else {
                    PlatformCardEmpty("Sin cifras en este periodo.")
                }
            } else {
                PlatformCardEmpty("Calculando…")
            }
        }
    }

    @ViewBuilder
    private var paceSection: some View {
        if let error = pace.error {
            EbtCard {
                PlatformCardFailure(error: error, what: "el ritmo de venta", onRetry: { Task { await reload() } })
            }
            .padding(.horizontal, EbtDimens.gutter)
        } else if let rows = pace.value {
            if rows.isEmpty {
                EbtEmpty("Sin eventos que medir", body: "El cliente no tiene eventos con inventario en el periodo.")
            }
            ForEach(rows) { row in
                paceRow(row)
            }
        } else {
            EbtLoading("Cargando el ritmo de venta…")
        }
    }

    private func paceRow(_ row: SalesPaceRow) -> some View {
        let left: String? = row.daysUntilEvent.map { $0 >= 0 ? "faltan \($0) días" : "ya ocurrió" }
        return EbtCard(action: { onOpenEvent(row.eventId) }) {
            HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.title)
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    Text([EbtFormat.eventDate(row.startsAt), left].joinedNonEmpty() ?? "")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                EbtChip(platformRiskLabel(row.riskLevel), tone: platformRiskTone(row.riskLevel))
            }
            EbtBarra(
                nombre: EbtFormat.moneyCorto(row.grossRevenue),
                valor: EbtFormat.percent(row.occupancyPercent.map { $0 / 100 }),
                ratio: (row.occupancyPercent ?? 0) / 100,
                detalle: "\(EbtFormat.int(row.sold)) de \(EbtFormat.int(row.capacity)) boletos"
            )
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @MainActor
    private func reload() async {
        let organizationId = scope.selected
        let range = days > 0 ? PlatformRepository.range(days: days) : nil
        await executive.load {
            try await repository.executive(organizationId: organizationId, from: range?.from, to: range?.to)
        }
        await pace.load {
            try await repository.salesPace(organizationId: organizationId)
        }
    }
}
