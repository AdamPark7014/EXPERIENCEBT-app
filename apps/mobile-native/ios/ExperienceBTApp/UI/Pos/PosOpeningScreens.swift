import SwiftUI

/// Alta de la terminal. Se pide una vez por dispositivo: después la app entra
/// directa a vender. El nombre viene propuesto con el modelo real del aparato
/// para que en el corte se distinga «iPad entrada» de «Mostrador 2».
struct PosTerminalSetupScreen: View {

    let state: PosShiftUiState
    let onSubmit: (String, String) -> Void

    @State private var name = defaultTerminalName()
    @State private var location = ""
    @State private var touched = false
    @FocusState private var locationFocused: Bool

    private var nameError: String? {
        touched && name.trimmingCharacters(in: .whitespaces).isEmpty ? "Ponle un nombre a esta terminal." : nil
    }

    private var locationError: String? {
        touched && location.trimmingCharacters(in: .whitespaces).isEmpty ? "Indica dónde está colocada." : nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                EbtSectionHeader(
                    "Da de alta esta terminal",
                    subtitle: "Es el primer paso en este dispositivo. Queda guardada y no se vuelve a pedir."
                )
                EbtCard {
                    EbtTextField(
                        "Nombre de la terminal",
                        text: $name,
                        error: nameError,
                        hint: nameError == nil ? "Así aparecerá en los cortes." : nil,
                        isEnabled: !state.busy
                    )
                    EbtTextField(
                        "Ubicación",
                        text: $location,
                        error: locationError,
                        hint: locationError == nil ? "Por ejemplo: Taquilla principal, Puerta norte." : nil,
                        isEnabled: !state.busy,
                        submitLabel: .done,
                        focused: $locationFocused,
                        onSubmit: submit
                    )
                    .padding(.top, EbtDimens.gapSmall)
                }
                if let error = state.actionError {
                    EbtCard {
                        Text("No se pudo dar de alta")
                            .font(.headline)
                            .foregroundStyle(EbtColors.danger)
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }
                EbtPrimaryButton("Dar de alta y continuar", isLoading: state.busy, action: submit)
                Text("La terminal se registra en \(state.brandName). Si te equivocas, puedes cambiarla desde la pestaña Ajustes.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
            }
            .padding(EbtDimens.gutter)
            .columna(560)
        }
    }

    private func submit() {
        touched = true
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanLocation = location.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanName.isEmpty, !cleanLocation.isEmpty else { return }
        onSubmit(cleanName, cleanLocation)
    }
}

/// Apertura de turno. El fondo de caja es lo único que se pide: de ahí sale el
/// efectivo esperado del corte, y equivocarse aquí descuadra todo el día.
struct PosOpenShiftScreen: View {

    let state: PosShiftUiState
    let onOpen: (Double) -> Void
    let onChangeTerminal: () -> Void
    let onDismissReport: () -> Void

    @State private var amount = ""

    private var value: Double { Double(amount) ?? 0 }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                if let closed = state.lastZReport {
                    closedCard(closed)
                }

                EbtSectionHeader("Abre tu turno", subtitle: "Cuenta el fondo de caja antes de vender el primer boleto.")

                EbtCard {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            EbtEyebrow("Cajero")
                            Text(state.cashierName.isEmpty ? "Sin nombre" : state.cashierName)
                                .font(.headline)
                                .foregroundStyle(EbtColors.paper)
                        }
                        Spacer(minLength: EbtDimens.gapSmall)
                        VStack(alignment: .trailing, spacing: 2) {
                            EbtEyebrow("Terminal")
                            Text(state.terminal?.name.isEmpty == false ? (state.terminal?.name ?? "—") : "—")
                                .font(.subheadline)
                                .foregroundStyle(EbtColors.paper)
                            Text(state.terminal?.location ?? "")
                                .font(.footnote)
                                .foregroundStyle(EbtColors.muted)
                        }
                    }
                }

                EbtCard {
                    EbtEyebrow("Fondo de caja")
                    Text(EbtFormat.money(value))
                        .font(.system(size: 34, weight: .semibold))
                        .foregroundStyle(EbtColors.paper)
                    PosAmountKeypad(value: $amount)
                        .padding(.top, EbtDimens.gap)
                }

                if let error = state.actionError {
                    EbtCard {
                        Text("No se pudo abrir el turno")
                            .font(.headline)
                            .foregroundStyle(EbtColors.danger)
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.muted)
                    }
                }

                EbtPrimaryButton("Abrir turno con \(EbtFormat.money(value))", isLoading: state.busy) {
                    onOpen(value)
                }
                EbtTextButton("Cambiar de terminal", action: onChangeTerminal)
                    .frame(maxWidth: .infinity)
            }
            .padding(EbtDimens.gutter)
            .columna(560)
        }
    }

    private func closedCard(_ closed: PosZReport) -> some View {
        EbtCard {
            EbtEyebrow("Turno cerrado")
            Text(EbtFormat.money(closed.revenue))
                .font(.title2.weight(.semibold))
                .foregroundStyle(EbtColors.paper)
            Text(closedSummary(closed))
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
            EbtTextButton("Entendido", action: onDismissReport)
                .padding(.top, 4)
        }
    }

    private func closedSummary(_ closed: PosZReport) -> String {
        var parts: [String] = []
        if let transactions = closed.transactions { parts.append("\(transactions) ventas") }
        if let cash = closed.closingCash { parts.append("contado \(EbtFormat.money(cash))") }
        if let variance = closed.variance {
            if variance > 0.009 {
                parts.append("sobrante \(EbtFormat.money(variance))")
            } else if variance < -0.009 {
                parts.append("faltante \(EbtFormat.money(-variance))")
            } else {
                parts.append("caja cuadrada")
            }
        }
        return parts.joined(separator: " · ")
    }
}

/// Nombre propuesto para la terminal.
///
/// Sale del identificador de modelo del aparato (`iPad13,4`) y no de
/// `UIDevice.name`: desde iOS 16 ese nombre devuelve un genérico —«iPhone»— a
/// menos que la app pida una autorización especial, así que no distinguiría dos
/// tablets del mismo mostrador. El cajero lo cambia si quiere; lo que importa es
/// que dos terminales no se llamen igual en el corte.
func defaultTerminalName() -> String {
    var info = utsname()
    uname(&info)
    let model = withUnsafeBytes(of: &info.machine) { buffer -> String in
        String(decoding: buffer.prefix { $0 != 0 }, as: UTF8.self)
    }
    let clean = model.trimmingCharacters(in: .whitespacesAndNewlines)
    return clean.isEmpty ? "Taquilla" : "Taquilla · \(clean)"
}
