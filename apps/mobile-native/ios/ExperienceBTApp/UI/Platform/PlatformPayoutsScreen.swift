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
                    channels(data.byChannel)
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

    private func channels(_ rows: [ChannelTotal]) -> some View {
        EbtCard {
            EbtSectionHeader("Ventas por canal", subtitle: "Órdenes completadas")
            if rows.isEmpty {
                PlatformCardEmpty("Todavía no hay ventas completadas.")
            }
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                channelRow(row)
            }
        }
    }

    private func channelRow(_ row: ChannelTotal) -> some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 2) {
                Text(platformChannelLabel(row.channel))
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                Text("\(EbtFormat.int(row.orders)) órdenes")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
            }
            Spacer(minLength: EbtDimens.gapSmall)
            VStack(alignment: .trailing, spacing: 2) {
                Text(EbtFormat.money(row.gross, currency: row.currency))
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                Text("Comisión \(EbtFormat.money(row.commission, currency: row.currency))")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
            }
        }
        .padding(.vertical, 6)
    }

    /// Un renglón por liquidación: a la derecha, lo que recibe el cliente.
    private func payoutRow(_ payout: PayoutRow) -> some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: EbtDimens.gap) {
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
                    EbtChip(EbtFormat.statusLabel(payout.status), tone: EbtFormat.statusTone(payout.status))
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
        await loader.load(clearing: clearing) {
            try await repository.payouts(organizationId: organizationId)
        }
    }
}
