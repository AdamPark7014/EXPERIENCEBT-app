import SwiftUI

/*
 * Teclado de taquilla: teclas grandes, mucho aire y nada de teclado del sistema.
 * Un cajero con fila no mira la pantalla mientras teclea, y una tecla de 64 pt
 * es la diferencia entre cobrar y equivocarse. Espejo de `PosKeypad.kt`.
 */

private let posKeyHeight: CGFloat = 64

/// En el teléfono el cobro completo cabe en una pantalla: teclas de 54 siguen siendo cómodas.
private struct AltoTeclaKey: EnvironmentKey { static let defaultValue: CGFloat = 64 }

extension EnvironmentValues {
    var altoTecla: CGFloat {
        get { self[AltoTeclaKey.self] }
        set { self[AltoTeclaKey.self] = newValue }
    }
}

private struct PosKey<Content: View>: View {

    let isEnabled: Bool
    let action: () -> Void
    @ViewBuilder let content: () -> Content

    @Environment(\.altoTecla) private var alto

    var body: some View {
        Button(action: action) {
            content()
                .frame(maxWidth: .infinity)
                .frame(height: alto)
                .background(isEnabled ? EbtColors.surfaceHigh : EbtColors.surface)
                .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous)
                        .stroke(EbtColors.border, lineWidth: 1)
                )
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

/// Atajos de billetes: lo que de verdad entrega la gente en una taquilla.
struct PosQuickAmounts: View {

    let total: Double
    let onPick: (Double) -> Void

    private var suggestions: [Double] {
        var list: [Double] = []
        if total > 0 { list.append(total) }
        for bill in [50.0, 100.0, 200.0, 500.0, 1000.0] where bill >= total && !list.contains(bill) {
            list.append(bill)
        }
        return Array(list.prefix(4))
    }

    var body: some View {
        let options = suggestions
        if !options.isEmpty {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(options, id: \.self) { amount in
                    PosKey(isEnabled: true, action: { onPick(amount) }) {
                        Text(EbtFormat.moneyCorto(amount))
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(EbtColors.silver)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                            .padding(.horizontal, 4)
                    }
                }
            }
        }
    }
}

/// Cantidad de boletos: menos, número enorme, más, y saltos rápidos.
struct PosQuantityPad: View {

    let quantity: Int
    let onQuantityChange: (Int) -> Void
    var minimum: Int = 1
    var maximum: Int = 20

    var body: some View {
        VStack(spacing: EbtDimens.gapSmall) {
            HStack(spacing: EbtDimens.gap) {
                PosKey(isEnabled: quantity > minimum, action: { onQuantityChange(max(quantity - 1, minimum)) }) {
                    Image(systemName: "minus")
                        .font(.system(size: 24, weight: .semibold))
                        .foregroundStyle(quantity > minimum ? EbtColors.paper : EbtColors.faint)
                }
                .accessibilityLabel("Quitar un boleto")

                Text(String(quantity))
                    .font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(EbtColors.paper)
                    .frame(minWidth: 72, minHeight: posKeyHeight)
                    .accessibilityLabel("\(quantity) boletos")

                PosKey(isEnabled: quantity < maximum, action: { onQuantityChange(min(quantity + 1, maximum)) }) {
                    Image(systemName: "plus")
                        .font(.system(size: 24, weight: .semibold))
                        .foregroundStyle(quantity < maximum ? EbtColors.paper : EbtColors.faint)
                }
                .accessibilityLabel("Agregar un boleto")
            }
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach([1, 2, 4, 6].filter { $0 <= maximum }, id: \.self) { shortcut in
                    PosKey(isEnabled: true, action: { onQuantityChange(shortcut) }) {
                        Text(String(shortcut))
                            .font(.headline)
                            .foregroundStyle(shortcut == quantity ? EbtColors.silver : EbtColors.muted)
                    }
                }
            }
        }
    }
}

/// «500.0» se ve mal en el teclado; el cajero teclea «500».
func posTrimAmount(_ value: Double) -> String {
    value.truncatingRemainder(dividingBy: 1) == 0
        ? String(Int(value))
        : String(format: "%.2f", value)
}
