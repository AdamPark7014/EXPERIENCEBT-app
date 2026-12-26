import SwiftUI

/*
 * Teclado de taquilla: teclas grandes, mucho aire y nada de teclado del sistema.
 * Un cajero con fila no mira la pantalla mientras teclea, y una tecla de 60 pt
 * es la diferencia entre cobrar y equivocarse. Espejo de `PosKeypad.kt`.
 */

private struct PosKey<Content: View>: View {

    let isEnabled: Bool
    let action: () -> Void
    @ViewBuilder let content: () -> Content

    var body: some View {
        Button(action: action) {
            content()
                .frame(maxWidth: .infinity)
                .frame(height: 60)
                .background(isEnabled ? EbtColors.surfaceHigh : EbtColors.surface)
                .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!isEnabled)
    }
}

/// Teclado numérico para importes. Trabaja sobre texto porque el cajero teclea
/// «1», «10», «100» y el punto decimal se escribe una sola vez.
struct PosAmountKeypad: View {

    @Binding var value: String
    var allowDecimal: Bool = true

    private static let rows = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]]

    var body: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            ForEach(Self.rows, id: \.self) { row in
                HStack(spacing: EbtDimens.gapSmall) {
                    ForEach(row, id: \.self) { key in
                        PosKey(isEnabled: true, action: { append(key) }) {
                            Text(key)
                                .font(.title2)
                                .foregroundStyle(EbtColors.paper)
                        }
                    }
                }
            }
            HStack(spacing: EbtDimens.gapSmall) {
                PosKey(isEnabled: allowDecimal, action: { append(".") }) {
                    Text(".")
                        .font(.title2)
                        .foregroundStyle(allowDecimal ? EbtColors.paper : EbtColors.faint)
                }
                PosKey(isEnabled: true, action: { append("0") }) {
                    Text("0")
                        .font(.title2)
                        .foregroundStyle(EbtColors.paper)
                }
                PosKey(isEnabled: !value.isEmpty, action: { value = String(value.dropLast()) }) {
                    Image(systemName: "delete.left")
                        .font(.system(size: 22))
                        .foregroundStyle(value.isEmpty ? EbtColors.faint : EbtColors.paper)
                }
                .accessibilityLabel("Borrar")
            }
        }
    }

    private func append(_ digit: String) {
        let next: String
        if digit == "." {
            if !allowDecimal || value.contains(".") { return }
            next = value.isEmpty ? "0." : value + "."
        } else if value == "0" {
            next = digit
        } else {
            next = value + digit
        }
        // Tope duro: importes de taquilla, no de tesorería.
        if next.count > 9 { return }
        if let dot = next.firstIndex(of: "."), next.distance(from: next.index(after: dot), to: next.endIndex) > 2 {
            return
        }
        value = next
    }
}

/// Los dos billetes con los que lo más probable es que paguen ese total.
func posBilletes(para total: Double) -> [Double] {
    guard total > 0 else { return [] }
    var lista = [50.0, 100, 200, 500, 1000].filter { $0 > total }
    for multiplo in [100.0, 500, 1000] {
        let redondo = (total / multiplo).rounded(.up) * multiplo
        if redondo > total && !lista.contains(redondo) { lista.append(redondo) }
    }
    return Array(lista.sorted().prefix(2))
}

/// «500.0» se ve mal en el teclado; el cajero teclea «500».
func posTrimAmount(_ value: Double) -> String {
    value.truncatingRemainder(dividingBy: 1) == 0
        ? String(Int(value))
        : String(format: "%.2f", value)
}
