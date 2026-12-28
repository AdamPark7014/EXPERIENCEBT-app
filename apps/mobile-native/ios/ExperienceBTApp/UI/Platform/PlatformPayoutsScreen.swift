import SwiftUI

/// Liquidaciones a promotores y ventas por canal. La app solo lee: procesarlas
/// se hace en el panel.
struct PlatformPayoutsScreen: View {

    @StateObject private var loader = PlatformLoader<PayoutsView>()
    @ObservedObject private var scope = PlatformScope.shared

    private let repository = PlatformRepository()

    init() {}

    var body: some View {
        PlatformScoped(loader, what: "las liquidaciones", retry: { Task { await reload() } }) { data in
            ScrollView {
                EbtTablero(espacio: EbtDimens.gap, separacion: EbtDimens.gap) {
                    if !data.payouts.isEmpty { saldo(data.payouts).celda() }
                    channels(data.byChannel).celda()
                    EbtEyebrow(data.payouts.count == 1 ? "1 liquidación" : "\(data.payouts.count) liquidaciones")
                    if data.payouts.isEmpty {
                        EbtEmpty("Sin liquidaciones", body: scope.selected == nil ? "Ningún cliente tiene liquidaciones registradas." : "Este cliente no tiene liquidaciones registradas.")
                    }
                    ForEach(data.payouts) { payoutRow($0).celda() }
                }
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.bottom, 32)
            }
            .refreshable { await reload() }
        }
        .task(id: scope.selected) { await reload(clearing: true) }
    }

    private func saldo(_ payouts: [PayoutRow]) -> some View {
        func suma(_ filas: [PayoutRow]) -> Double { filas.reduce(0) { $0 + ($1.net ?? 0) } }
        // Una transferencia que falló se sigue debiendo; una cancelada, no.
        let vigentes = payouts.filter { $0.status?.uppercased() != "CANCELLED" }
        let pendiente = suma(vigentes.filter { CierreCompra($0.status) != .pagada })
        return EbtCifraPrincipal(
            label: "Por pagar",
            value: pendiente > 0 ? EbtFormat.moneyCorto(pendiente) : "Todo pagado",
            oscura: true,
            datos: [
                EbtDato("Pagado", EbtFormat.moneyCorto(suma(vigentes.filter { CierreCompra($0.status) == .pagada }))),
                EbtDato("Comisiones", EbtFormat.moneyCorto(vigentes.reduce(0) { $0 + ($1.commission ?? 0) }))
            ]
        )
    }

    private func channels(_ rows: [ChannelTotal]) -> some View {
        let total = rows.reduce(0) { $0 + ($1.gross ?? 0) }
        return EbtCard {
            EbtSectionHeader("Ventas por canal", subtitle: total > 0 ? "\(EbtFormat.moneyCorto(total)) en total" : nil)
            if rows.isEmpty { PlatformCardEmpty("Todavía no hay ventas completadas.") }
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                EbtBarra(
                    nombre: platformChannelLabel(row.channel),
                    valor: EbtFormat.moneyCorto(row.gross, currency: row.currency),
                    ratio: total > 0 ? (row.gross ?? 0) / total : 0,
                    detalle: "\(EbtFormat.int(row.orders)) \(row.orders == 1 ? "orden" : "órdenes") · comisión \(EbtFormat.moneyCorto(row.commission, currency: row.currency))"
                )
            }
        }
    }

    /// Un renglón por liquidación: a la derecha, lo que recibe el cliente.
    private func payoutRow(_ payout: PayoutRow) -> some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: EbtDimens.gap) {
                SelloCierre(cierre: CierreCompra(payout.status), lado: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text([EbtFormat.dayShort(payout.periodStart), EbtFormat.day(payout.periodEnd)].joinedNonEmpty(separator: " al ") ?? "Periodo sin fecha")
                        .font(.body.weight(.medium))
                        .foregroundStyle(EbtColors.paper)
                    if let quien = [payout.cliente, payout.method].joinedNonEmpty() {
                        Text(quien).font(.footnote).foregroundStyle(EbtColors.muted)
                    }
                    Text("Venta \(EbtFormat.moneyCorto(payout.gross)), comisión \(EbtFormat.moneyCorto(payout.commission))")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                    if let cierre = [EbtFormat.day(payout.processedAt).map { "Procesada el \($0)" }, payout.referenceId].joinedNonEmpty() {
                        Text(cierre).font(.footnote).foregroundStyle(EbtColors.faint)
                    }
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 4) {
                    Text(EbtFormat.moneyCorto(payout.net))
                        .font(.body.weight(.semibold))
                        .foregroundStyle(EbtColors.paper)
                    Text(EbtFormat.statusLabel(payout.status)).font(.footnote).foregroundStyle(EbtColors.muted)
                }
            }
            .padding(.vertical, 12)
            .accessibilityElement(children: .combine)
            EbtDivider()
        }
    }

    @MainActor
    private func reload(clearing: Bool = false) async {
        let organizationId = scope.selected
        await loader.load(clearing: clearing, clave: "liquidaciones:\(organizationId ?? "")") {
            try await repository.payouts(organizationId: organizationId)
        }
    }
}
