import SwiftUI

/// El turno, contado. Lo que el operador enseña cuando alguien pregunta «¿ya
/// pasó?» y lo que el supervisor revisa al cerrar la puerta.
///
/// Solo la sesión en curso: el historial largo vive en los reportes del panel,
/// no en el teléfono.
struct AccessActivityScreen: View {

    @ObservedObject var viewModel: AccessViewModel
    @ObservedObject private var queue = ScanQueueSync.shared

    @State private var pending = 0

    private var state: AccessUiState { viewModel.state }

    var body: some View {
        EbtScreen {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    counters
                    if pending > 0 { pendingCard }
                    if !queue.discarded.isEmpty { discardedSection }
                    historySection
                }
                .padding(.bottom, 24)
            }
        }
        .task { pending = OfflineQueue.shared.pendingCount }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }

    private var counters: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            HStack(spacing: EbtDimens.gapSmall) {
                EbtKpi(label: "Admitidos", value: String(state.counters.admitted), tone: .success)
                EbtKpi(label: "Denegados", value: String(state.counters.denied), tone: .danger)
            }
            HStack(spacing: EbtDimens.gapSmall) {
                EbtKpi(
                    label: "Duplicados",
                    value: String(state.counters.duplicates),
                    hint: "Lecturas repetidas del mismo código"
                )
                EbtKpi(
                    label: "En cola",
                    value: String(state.counters.queued),
                    hint: pending > 0 ? "\(pending) sin enviar" : "Todo enviado",
                    tone: pending > 0 ? .warning : .neutral
                )
            }
        }
        .padding(EbtDimens.gutter)
    }

    private var pendingCard: some View {
        VStack(spacing: 0) {
            EbtCard {
                Text(queue.isReplaying ? "Enviando lo guardado…" : "Hay \(pending) escaneos sin enviar")
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Text("Se reenvían solos con la misma clave en cuanto vuelva la red. El servidor no admite dos veces el mismo boleto.")
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                EbtSecondaryButton("Reenviar ahora", isEnabled: !queue.isReplaying) {
                    queue.requestSync()
                }
                .padding(.top, 4)
            }
            .padding(.horizontal, EbtDimens.gutter)
            Spacer(minLength: EbtDimens.gap)
        }
    }

    private var discardedSection: some View {
        VStack(alignment: .leading, spacing: 0) {
            EbtEyebrow("Descartados al sincronizar")
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, 8)
            ForEach(queue.discarded) { row in
                EbtRow(
                    title: row.label,
                    subtitle: row.reason,
                    meta: EbtFormat.time(row.at)
                ) {
                    EbtChip("Rechazado", tone: .danger)
                }
                EbtDivider()
            }
        }
    }

    @ViewBuilder
    private var historySection: some View {
        EbtEyebrow("Lecturas del turno")
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 8)

        if state.history.isEmpty {
            EbtEmpty(
                "Sin lecturas todavía",
                body: "Aquí queda cada boleto que escanees en este turno, con su hora y su veredicto."
            )
        } else {
            ForEach(state.history) { entry in
                EbtRow(
                    title: entry.label,
                    subtitle: entry.message,
                    meta: "\(EbtFormat.time(entry.at)) · \(accessDirectionLabel(entry.direction))"
                ) {
                    EbtChip(entry.verdict.chip, tone: entry.verdict.tone)
                }
                EbtDivider()
            }
            Text("Se guardan las últimas 200 lecturas de esta sesión. El historial completo está en los reportes del evento.")
                .font(.caption2)
                .foregroundStyle(EbtColors.faint)
                .padding(EbtDimens.gutter)
        }
    }
}
