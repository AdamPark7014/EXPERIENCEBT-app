import SwiftUI

/// Aviso de red y de ventas por enviar. Si todo está bien no se pinta nada.
struct PosAviso: View {

    let state: PosShiftUiState
    let onRetrySync: () -> Void

    var body: some View {
        if let aviso {
            EbtSyncBar(aviso.texto, tone: aviso.tono, action: state.pending > 0 && !state.syncing ? onRetrySync : nil)
        }
    }

    private var aviso: (texto: String, tono: EbtTone)? {
        if state.syncing { return ("Enviando ventas guardadas…", .info) }
        if !state.online {
            return (state.pending > 0
                ? "Sin conexión · \(state.pending) ventas guardadas en el equipo"
                : "Sin conexión · las ventas se guardan y se envían al volver la red", .warning)
        }
        if state.pending > 0 { return ("\(state.pending) ventas por enviar · toca para reintentar", .warning) }
        return state.syncError.map { ($0, .danger) }
    }
}

/// «● 38 ventas · $18,640»: lo que lleva el turno. Abre la caja.
struct PosResumenDeTurno: View {

    let state: PosShiftUiState
    let onTap: () -> Void

    var body: some View {
        if let resumen = state.summary {
            Button(action: onTap) {
                HStack(spacing: 6) {
                    EbtStatusDot(state.online ? .success : .warning)
                    let ventas = "\(EbtFormat.int(resumen.transactions)) ventas"
                    let total = EbtFormat.moneyCorto(resumen.revenue)
                    ViewThatFits(in: .horizontal) {
                        Text("\(ventas) · \(total)").lineLimit(1).fixedSize()
                        VStack(alignment: .leading, spacing: 0) {
                            Text(ventas).lineLimit(1)
                            Text(total).lineLimit(1)
                        }
                        .minimumScaleFactor(0.7)
                    }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(EbtColors.paper)
                }
                .padding(.horizontal, EbtDimens.gapSmall)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
            .accessibilityHint("Abre la caja del turno")
        }
    }
}
