import SwiftUI

private let zPageSize = 20

struct BoxOfficesUiState: Equatable, Sendable {
    var load = LoadState()
    var rows: [JsonObject] = []
    var endReached = false
    var loadingMore = false
    var moreError: String?
}

/// Taquillas: turnos cerrados y sus cortes.
///
/// `GET /taquilla/z-reports` archiva los cortes por organización, no por evento
/// (el corte de un cajero cubre todo lo que vendió en su turno, de cualquier
/// evento). La pantalla lo dice en vez de fingir un filtro que la API no tiene.
final class EventBoxOfficesViewModel: ObservableObject {

    @Published private(set) var state = BoxOfficesUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(organizationId: String) async {
        guard bound != organizationId else { return }
        bound = organizationId
        await load(organizationId: organizationId, initial: true)
    }

    @MainActor
    func load(organizationId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        state.moreError = nil
        do {
            let rows = try await repository.zReports(organizationId: organizationId, take: zPageSize, skip: 0)
            state.load = .idle
            state.rows = rows
            state.endReached = rows.count < zPageSize
            state.loadingMore = false
        } catch {
            state.load = LoadState(error)
            state.loadingMore = false
        }
    }

    @MainActor
    func loadMore(organizationId: String) async {
        guard !state.loadingMore, !state.endReached else { return }
        state.loadingMore = true
        state.moreError = nil
        do {
            let next = try await repository.zReports(
                organizationId: organizationId,
                take: zPageSize,
                skip: state.rows.count
            )
            state.rows += next
            state.endReached = next.count < zPageSize
            state.loadingMore = false
        } catch {
            state.loadingMore = false
            state.moreError = error.toUserMessage()
        }
    }
}

struct EventBoxOfficesScreen: View {

    let event: EventCard
    let canSell: Bool
    let onOpenPos: () -> Void
    let onOpenSession: (String) -> Void

    @StateObject private var viewModel = EventBoxOfficesViewModel()

    private var state: BoxOfficesUiState { viewModel.state }
    private var organizationId: String { event.organization.id }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: !state.rows.isEmpty,
            what: "los cortes de taquilla",
            onRetry: { Task { await viewModel.load(organizationId: organizationId, initial: false) } }
        ) {
            content
        }
        .task(id: organizationId) { await viewModel.bind(organizationId: organizationId) }
    }

    private var content: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                if canSell {
                    EbtPrimaryButton("Vender aquí", action: onOpenPos)
                        .frame(maxWidth: 420)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, EbtDimens.gapSmall)
                } else {
                    ConsoleNote("Tu cuenta no puede vender en taquilla. Pídele acceso a quien administra el evento.")
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.vertical, EbtDimens.gapSmall)
                }

                if !state.rows.isEmpty { resumen }

                ConsoleNote("Los cortes son de \(event.organization.name): un turno de caja cubre todo lo que el cajero vendió, no solo este evento.")
                    .padding(.horizontal, EbtDimens.gutter)

                EbtSectionHeader("Turnos cerrados")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 10)

                if state.rows.isEmpty {
                    EbtEmpty(
                        "Sin cortes archivados",
                        body: "Todavía no se ha cerrado ningún turno de caja en esta organización.",
                        actionLabel: "Reintentar",
                        onAction: { Task { await viewModel.load(organizationId: organizationId, initial: false) } }
                    )
                } else {
                    ForEach(Array(state.rows.enumerated()), id: \.offset) { _, row in
                        reportRow(row)
                        EbtRowDivider()
                    }
                }

                if let moreError = state.moreError {
                    ConsoleNote(moreError, tone: .danger)
                        .padding(.horizontal, EbtDimens.gutter)
                }

                if !state.endReached && !state.rows.isEmpty {
                    EbtSecondaryButton(
                        state.loadingMore ? "Cargando…" : "Cargar más",
                        isEnabled: !state.loadingMore
                    ) {
                        Task { await viewModel.loadMore(organizationId: organizationId) }
                    }
                    .padding(EbtDimens.gutter)
                }
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(organizationId: organizationId, initial: false) }
    }

    private var resumen: some View {
        let cortes = state.rows.map { JsonMaps.object($0, "report") }
        let vendido = cortes.reduce(0.0) { $0 + (JsonMaps.num($1, "totalRevenue") ?? 0) }
        let diferencia = cortes.reduce(0.0) { $0 + (JsonMaps.num($1, "variance") ?? 0) }
        let cuadrados = cortes.filter { JsonMaps.num($0, "variance") == 0 }.count
        return EbtCifraPrincipal(
            label: cortes.count == 1 ? "Vendido en el último turno" : "Vendido en los últimos \(EbtFormat.int(cortes.count)) turnos",
            value: EbtFormat.moneyCorto(vendido),
            oscura: true,
            datos: [
                EbtDato("Cuadrados", "\(EbtFormat.int(cuadrados)) de \(EbtFormat.int(cortes.count))"),
                EbtDato(diferencia == 0 ? "Diferencia" : diferencia < 0 ? "Falta en caja" : "Sobra en caja", EbtFormat.moneyCorto(abs(diferencia)))
            ]
        )
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, EbtDimens.gapSmall)
    }

    private func reportRow(_ row: JsonObject) -> some View {
        let report = JsonMaps.object(row, "report")
        let sessionId = JsonMaps.str(row, "sessionId")
        let variance = JsonMaps.num(report, "variance")
        let terminal = JsonMaps.str(row, "terminalName")

        return EbtRow(
            title: terminal.isEmpty ? "Terminal sin nombre" : terminal,
            subtitle: JsonMaps.optionalStr(row, "cashierName"),
            meta: EbtFormat.eventDate(JsonMaps.optionalStr(row, "endedAt")) ?? "Sin fecha de cierre",
            avatar: JsonMaps.optionalStr(row, "cashierName") ?? terminal,
            action: sessionId.isEmpty ? nil : { onOpenSession(sessionId) }
        ) {
            VStack(alignment: .trailing, spacing: 4) {
                Text(EbtFormat.moneyCorto(JsonMaps.num(report, "totalRevenue")))
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                if let variance {
                    if variance < 0 {
                        EbtChip("Faltan \(EbtFormat.moneyCorto(-variance))", tone: .danger)
                    } else if variance > 0 {
                        EbtChip("Sobran \(EbtFormat.moneyCorto(variance))", tone: .info)
                    } else {
                        EbtChip("Cuadrado", tone: .success)
                    }
                }
            }
        }
    }
}

// MARK: - Detalle del corte

struct ZReportUiState: Equatable, Sendable {
    var load = LoadState()
    var summary: JsonObject?
}

final class EventZReportViewModel: ObservableObject {

    @Published private(set) var state = ZReportUiState()

    private let repository = EventConsoleRepository()
    private var bound: String?

    @MainActor
    func bind(sessionId: String) async {
        guard bound != sessionId else { return }
        bound = sessionId
        await load(sessionId: sessionId, initial: true)
    }

    @MainActor
    func load(sessionId: String, initial: Bool) async {
        state.load = LoadState(loading: initial, refreshing: !initial)
        do {
            state.summary = try await repository.sessionSummary(sessionId: sessionId)
            state.load = .idle
        } catch {
            state.load = LoadState(error)
        }
    }
}

struct EventZReportDetailScreen: View {

    let sessionId: String

    @StateObject private var viewModel = EventZReportViewModel()

    private var state: ZReportUiState { viewModel.state }
    private var summary: JsonObject { state.summary ?? [:] }

    var body: some View {
        ConsoleStateHost(
            state: state.load,
            hasContent: state.summary != nil,
            what: "este corte de turno",
            onRetry: { Task { await viewModel.load(sessionId: sessionId, initial: false) } }
        ) {
            content
        }
        .task(id: sessionId) { await viewModel.bind(sessionId: sessionId) }
    }

    private var content: some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap) {
                EbtCifraPrincipal(
                    label: "Venta del turno",
                    value: EbtFormat.moneyCorto(JsonMaps.num(summary, "totalRevenue")),
                    oscura: true,
                    datos: [
                        EbtDato("Ventas", EbtFormat.int(JsonMaps.int(summary, "totalTransactions"))),
                        EbtDato("Efectivo", EbtFormat.moneyCorto(JsonMaps.num(summary, "cashSales"))),
                        EbtDato("Tarjeta", EbtFormat.moneyCorto(JsonMaps.num(summary, "cardSales")))
                    ]
                )
                .padding(.horizontal, EbtDimens.gutter)

                cashCard
                methodsCard
                dropsSection

                ConsoleNote("Suma de lo que vendió el cajero desde que abrió el turno.")
                    .padding(.horizontal, EbtDimens.gutter)
            }
            .padding(.bottom, 32)
        }
        .refreshable { await viewModel.load(sessionId: sessionId, initial: false) }
    }

    private var cashCard: some View {
        EbtCard {
            EbtSectionHeader("Caja", subtitle: "Cuadre del turno")
            DataRow("Fondo inicial", EbtFormat.money(JsonMaps.num(summary, "openingCash")))
            DataRow("Retiros", EbtFormat.money(JsonMaps.num(summary, "dropsTotal")))
            DataRow("Efectivo esperado", EbtFormat.money(JsonMaps.num(summary, "expectedCash")))
            if let counted = JsonMaps.num(summary, "closingCashCounted") {
                DataRow("Efectivo contado", EbtFormat.money(counted))
            }
            if let variance = JsonMaps.num(summary, "variance") {
                DataRow("Diferencia", EbtFormat.money(variance))
            }
            if let comps = JsonMaps.int(summary, "compCount") {
                DataRow("Cortesías", EbtFormat.int(comps))
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    @ViewBuilder
    private var methodsCard: some View {
        let byMethod = JsonMaps.object(summary, "byMethod")
        if !byMethod.isEmpty {
            EbtCard {
                EbtSectionHeader("Por método de pago")
                ForEach(byMethod.keys.sorted(), id: \.self) { method in
                    DataRow(paymentMethodLabel(method), EbtFormat.money(JsonMaps.num(byMethod, method)))
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .celda()
        }
    }

    @ViewBuilder
    private var dropsSection: some View {
        let drops = JsonMaps.list(summary, "cashDrops")
        if !drops.isEmpty {
            EbtSectionHeader("Retiros de efectivo", subtitle: "\(drops.count) en el turno")
                .padding(.horizontal, EbtDimens.gutter)
            ForEach(Array(drops.enumerated()), id: \.offset) { _, drop in
                EbtCard {
                    DataRow("Importe", EbtFormat.money(JsonMaps.num(drop, "amount")))
                    DataRow("Momento", EbtFormat.eventDate(JsonMaps.optionalStr(drop, "at")) ?? "—")
                    if let note = JsonMaps.optionalStr(drop, "note") {
                        DataRow("Nota", note)
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .celda()
            }
        }
    }

    private func paymentMethodLabel(_ raw: String) -> String {
        switch raw.uppercased() {
        case "CASH": return "Efectivo"
        case "CARD": return "Tarjeta"
        case "TRANSFER": return "Transferencia"
        case "COMP": return "Cortesía"
        case "MIXED": return "Mixto"
        default: return prettifyKey(raw)
        }
    }
}
