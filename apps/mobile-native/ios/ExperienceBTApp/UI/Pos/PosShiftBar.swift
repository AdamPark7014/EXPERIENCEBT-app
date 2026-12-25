import SwiftUI

/// Cinta de turno: siempre visible bajo el título, en las cuatro pestañas.
///
/// Responde de un vistazo las tres preguntas del cajero: si lo que cobra está
/// llegando al servidor, quién tiene la caja abierta y cuánto lleva vendido.
struct PosShiftBar: View {

    let state: PosShiftUiState
    let onRetrySync: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            // Todo bien es lo normal: basta un punto verde. La franja sale cuando hay algo que atender.
            if tone != .success { EbtSyncBar(text, tone: tone, action: canRetry ? onRetrySync : nil) }
            HStack(spacing: 8) {
                if tone == .success { EbtStatusDot(.success) }
                Text(shiftLine)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(EbtColors.muted)
                    .lineLimit(1)
                    .truncationMode(.tail)
                Spacer(minLength: 0)
                Text(salesLine)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity)
            .background(EbtColors.ink)
        }
    }

    private var canRetry: Bool { state.pending > 0 && !state.syncing }

    private var tone: EbtTone {
        if state.syncing { return .info }
        if !state.online { return .warning }
        if state.pending > 0 { return .warning }
        if state.syncError != nil { return .danger }
        return .success
    }

    private var text: String {
        if state.syncing { return "Sincronizando ventas guardadas…" }
        if !state.online && state.pending > 0 {
            return "Sin conexión · \(state.pending) ventas guardadas en el equipo"
        }
        if !state.online { return "Sin conexión · las ventas se guardan y se envían al volver la red" }
        if state.pending > 0 { return "\(state.pending) ventas por sincronizar · toca para reintentar" }
        if let error = state.syncError { return error }
        return "En línea"
    }

    private var shiftLine: String {
        var parts: [String] = []
        let cashier = state.cashierName.trimmingCharacters(in: .whitespacesAndNewlines)
        parts.append(cashier.isEmpty ? "Cajero" : cashier)
        if let opened = EbtFormat.time(state.shift?.startedAt ?? state.summary?.startedAt) {
            parts.append("abrió \(opened)")
        }
        if let terminal = state.terminal?.name, !terminal.isEmpty {
            parts.append(terminal)
        }
        return parts.joined(separator: " · ")
    }

    private var salesLine: String {
        guard let summary = state.summary else { return "Turno abierto" }
        return "\(summary.transactions) ventas · \(EbtFormat.money(summary.revenue))"
    }
}
