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
                    ForEach(data.payouts) { payoutCard($0).celda() }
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

    private func payoutCard(_ payout: PayoutRow) -> some View {
        let period = [EbtFormat.day(payout.periodStart), EbtFormat.day(payout.periodEnd)].joinedNonEmpty(separator: " — ")
        return EbtCard {
            EbtSectionHeader(period ?? "Periodo sin fecha", subtitle: [payout.cliente, payout.method].joinedNonEmpty()) {
                EbtChip(EbtFormat.statusLabel(payout.status), tone: EbtFormat.statusTone(payout.status))
            }
            PlatformField("Bruto", EbtFormat.money(payout.gross))
            PlatformField("Comisión", EbtFormat.money(payout.commission))
            PlatformField("Neto", EbtFormat.money(payout.net))
            PlatformField("Referencia", payout.referenceId)
            PlatformField("Procesada", EbtFormat.day(payout.processedAt))
            PlatformField("Creada", EbtFormat.day(payout.createdAt))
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
