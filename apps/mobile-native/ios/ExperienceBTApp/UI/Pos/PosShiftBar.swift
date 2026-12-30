import SwiftUI

/// Aviso de red y de ventas por resolver; se toca y abre la lista. Si todo está bien no se pinta nada.
struct PosAviso: View {

    @ObservedObject var shift: PosShiftViewModel
    var abajo: CGFloat = 0

    @State private var abierta = false

    private var state: PosShiftUiState { shift.state }

    var body: some View {
        ZStack {
            if let aviso {
                EbtSyncBar(aviso.texto, tone: aviso.tono, action: state.pending > 0 || !state.registradas.isEmpty ? { abierta = true } : nil)
                    .padding(.bottom, abajo)
            }
        }
        .sheet(isPresented: $abierta) { HojaVentasGuardadas(shift: shift) { abierta = false } }
    }

    private var aviso: (texto: String, tono: EbtTone)? {
        let guardadas = state.pending == 1 ? "1 venta guardada" : "\(state.pending) ventas guardadas"
        if state.rechazadas == 1 { return ("Una venta cobrada no quedó registrada · toca para resolverla", .danger) }
        if state.rechazadas > 1 { return ("\(state.rechazadas) ventas cobradas no quedaron registradas · toca para resolverlas", .danger) }
        if !state.online {
            return (state.pending > 0
                ? "Sin conexión · \(guardadas) en este teléfono"
                : "Sin conexión · las ventas se guardan y se envían al volver la red", .warning)
        }
        if state.pending > 0 { return ("\(guardadas) · \(state.pending == 1 ? "se envía sola" : "se envían solas")", .warning) }
        return state.registradas.isEmpty ? nil : ("Lo guardado ya quedó registrado · toca para imprimir", .success)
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
