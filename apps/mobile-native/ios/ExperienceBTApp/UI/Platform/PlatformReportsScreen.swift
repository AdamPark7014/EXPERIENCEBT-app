import SwiftUI

/// Lo cobrado día por día, cuántas compras sí se pagan y cómo va cada evento.
struct PlatformReportsScreen: View {

    let onOpenEvent: (String) -> Void

    private struct Load: Hashable {
        let organizationId: String?
        let days: Int
    }

    /// 0 = el mes en curso.
    private static let periodos: [(valor: Int, nombre: String)] = [(0, "Mes"), (7, "7 días"), (30, "30 días"), (90, "90 días")]

    @StateObject private var executive = PlatformLoader<ExecutiveMetrics>()
    @StateObject private var pace = PlatformLoader<[SalesPaceRow]>()
    @StateObject private var serie = PlatformLoader<[EbtPunto]>()
    @StateObject private var compras = PlatformLoader<ResumenCompras>()
    @ObservedObject private var scope = PlatformScope.shared
    @ObservedObject private var auth = AuthRepository.shared

    @State private var days = 0

    private let repository = PlatformRepository()

    init(onOpenEvent: @escaping (String) -> Void) {
        self.onOpenEvent = onOpenEvent
    }

    var body: some View {
        ScrollView {
            EbtTablero(espacio: 20) {
                EbtSegmentos(opciones: Self.periodos, elegida: $days)
                    .padding(.horizontal, EbtDimens.gutter)
                venta
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                cierre
                    .padding(.horizontal, EbtDimens.gutter)
                    .celda()
                eventos
            }
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
        }
        .refreshable { await reload() }
        .task(id: Load(organizationId: scope.selected, days: days)) { await reload() }
    }

    private var titulo: String {
        days == 0 ? "Cobrado en \(EbtFormat.mes())" : "Cobrado en \(days) días"
    }

    @ViewBuilder
    private var venta: some View {
        if let error = executive.error {
            PlatformCardFailure(error: error, what: "la venta", onRetry: { Task { await reload() } })
        } else if let metrics = executive.value {
            let puntos = serie.value ?? []
            let mejor = puntos.max { $0.valor < $1.valor }
            TarjetaVenta(
                titulo: titulo,
                cifra: EbtFormat.moneyCorto(metrics.revenue),
                fuerte: mejor.flatMap { $0.valor > 0 ? $0.eje : nil },
                suave: mejor.flatMap { $0.valor > 0 ? "el mejor día" : nil },
                puntos: puntos,
                alto: 96,
                conEjes: true,
                datos: [
                    metrics.netRevenue.map { EbtDato("netos", EbtFormat.moneyCorto($0)) },
                    metrics.ticketsSold.map { EbtDato($0 == 1 ? "boleto" : "boletos", EbtFormat.int($0)) },
                    metrics.avgTicket.map { EbtDato("promedio", EbtFormat.moneyCorto($0)) }
                ].compactMap { $0 }
            )
        } else {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(EbtColors.surfaceHigh)
                .frame(height: 270)
                .accessibilityLabel("Calculando la venta")
        }
    }

    @ViewBuilder
    private var cierre: some View {
        if let resumen = compras.value, resumen.total > 0 {
            VStack(alignment: .leading, spacing: 11) {
                Text(resumen.pagadas == resumen.total ? "Todas las compras se pagaron" : "Se pagó \(EbtFormat.int(resumen.pagadas)) de cada \(EbtFormat.int(resumen.total))")
                    .font(EbtTipo.modulo)
                    .foregroundStyle(EbtColors.paper)
                BarraCompras(resumen: resumen, alto: 14)
                ForEach(CierreCompra.allCases.filter { resumen.cuenta($0) > 0 }, id: \.self) { cierre in
                    EbtLeyenda(nombre: cierre.filtro, valor: EbtFormat.int(resumen.cuenta(cierre)), color: cierre.color)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private var eventos: some View {
        if let error = pace.error {
            PlatformCardFailure(error: error, what: "los eventos", onRetry: { Task { await reload() } })
                .padding(.horizontal, EbtDimens.gutter)
        } else if let rows = pace.value, !rows.isEmpty {
            Text("Tus eventos").font(EbtTipo.modulo).foregroundStyle(EbtColors.paper).padding(.horizontal, EbtDimens.gutter)
            ForEach(rows) { evento($0).padding(.top, -14).celda() }
        }
    }

    /// Sin ventas no hay ritmo que medir: se dice cuánto falta. El servidor manda «en ritmo» también cuando la venta no abre.
    private func evento(_ row: SalesPaceRow) -> some View {
        let tarjeta = (auth.bootstrap?.events ?? []).first { $0.id == row.eventId }
        let hito = tarjeta.flatMap { HitoEvento($0) }
        let vendidos = row.sold ?? 0
        let dias = hito?.dias ?? row.daysUntilEvent
        let faltan = dias.map { $0 == 0 ? "Hoy" : $0 == 1 ? "1 día" : "\($0) días" }
        let riesgo = ["critical", "at_risk"].contains(row.riskLevel ?? "")
        let deTantos = row.capacity.map { "\(EbtFormat.int(vendidos)) de \(EbtFormat.int($0)) boletos" }
        return RenglonHito(
            foto: tarjeta?.image,
            titulo: row.title,
            linea: vendidos > 0
                ? [deTantos, riesgo ? "va lento" : nil].joinedNonEmpty()
                : [EbtFormat.eventDate(row.startsAt), row.capacity.map { "\(EbtFormat.int($0)) boletos" }].joinedNonEmpty(),
            cifra: vendidos > 0 ? EbtFormat.moneyCorto(row.grossRevenue) : faltan ?? "—",
            pie: vendidos > 0 ? EbtFormat.percent(row.occupancyPercent.map { $0 / 100 }) + " vendido" : hito?.abreVenta == true ? "para la venta" : "para el evento",
            color: vendidos > 0 ? (riesgo ? EbtColors.warning : EbtColors.success) : EbtColors.paper
        ) { onOpenEvent(row.eventId) }
    }

    @MainActor
    private func reload() async {
        let organizationId = scope.selected
        let hoy = Date()
        let range = days > 0 ? PlatformRepository.range(days: days) : nil
        // El día de hace N días entra completo: la gráfica empieza en su primera hora.
        let desde = days > 0
            ? EbtFormat.calendario.date(byAdding: .day, value: 1 - days, to: EbtFormat.calendario.startOfDay(for: hoy)) ?? hoy
            : PlatformRepository.inicioDeMes(hoy)
        let api = repository
        // Las cuatro salen a la vez y cada una se pinta en cuanto llega su turno.
        let resumen = Task { try await api.executive(organizationId: organizationId, from: range?.from, to: range?.to) }
        let porDia = Task { try await api.ventaPorDia(organizationId: organizationId, desde: desde, hasta: hoy) }
        let cierres = Task { try await api.compras(organizationId: organizationId, desde: desde, hasta: hoy) }
        let ritmo = Task { try await api.salesPace(organizationId: organizationId, from: range?.from, to: range?.to) }
        let clave = "\(organizationId ?? ""):\(days)"
        await executive.load(clearing: true, clave: "mes:\(clave)") { try await resumen.value }
        await serie.load(clearing: true, clave: "dias:\(clave)") { try await porDia.value }
        await compras.load(clearing: true, clave: "compras:\(clave)") { try await cierres.value }
        await pace.load(clearing: true, clave: "ritmo:\(clave)") { try await ritmo.value }
    }
}
