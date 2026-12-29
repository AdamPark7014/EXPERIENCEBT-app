import SwiftUI

struct PosCashUiState: Equatable, Sendable {
    var loadingReports = false
    var reports: [PosZReport] = []
    var reportsError: String?
    var reportsForbidden = false
    var reportsOffline = false
    var retiro: PosResultado?
    var cierre: PosResultado?
}

/// El resultado de lo que se acaba de tocar; se pinta junto a su botón, no arriba de la pantalla.
struct PosResultado: Equatable, Sendable {
    let texto: String
    let esError: Bool
}

struct PosResultadoView: View {
    let aviso: PosResultado

    var body: some View {
        Text(aviso.texto)
            .font(.subheadline)
            .foregroundStyle(aviso.esError ? EbtColors.danger : EbtColors.success)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, EbtDimens.gapSmall)
    }
}

/// Historial de cortes. El resumen en vivo vive en el estado del turno.
final class PosCashViewModel: ObservableObject {

    @Published private(set) var state = PosCashUiState()

    private let repository = PosRepository()
    private var loaded = false

    @MainActor
    func loadReports(organizationId: String?, force: Bool = false) async {
        if loaded && !force { return }
        loaded = true
        state.loadingReports = true
        state.reportsError = nil
        state.reportsForbidden = false
        state.reportsOffline = false
        do {
            let reports = try await repository.zReports(organizationId: organizationId)
            state.loadingReports = false
            state.reports = reports
        } catch {
            state.loadingReports = false
            state.reportsForbidden = error.isForbidden
            state.reportsOffline = error.isOffline
            state.reportsError = (error.isForbidden || error.isOffline) ? nil : error.toUserMessage()
        }
    }

    func avisarRetiro(_ texto: String, esError: Bool) {
        state.retiro = PosResultado(texto: texto, esError: esError)
    }

    func avisarCierre(_ error: String?) {
        state.cierre = error.map { PosResultado(texto: $0, esError: true) }
    }
}

/// Caja: lo que hay, lo que sale y el cierre.
///
/// El cierre pide conteo real y PIN de gerente. El PIN se valida contra el
/// servidor ANTES de cerrar, para que un dedo mal puesto no deje el turno a
/// medias.
struct PosCashScreen: View {

    @Environment(\.ancho) private var ancho

    @ObservedObject var shift: PosShiftViewModel
    @StateObject private var viewModel = PosCashViewModel()

    @State private var dropAmount = ""
    @State private var dropNote = ""
    @State private var counted = ""
    @State private var managerPin = ""
    @State private var confirmClose = false

    private var state: PosCashUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }
    private var summary: PosShiftSummary? { shiftState.summary }
    private var countedValue: Double? { Double(counted) }
    private var variance: Double? { countedValue.map { $0 - (summary?.expectedCash ?? 0) } }

    var body: some View {
        EbtPaneles {
            EbtSectionHeader(
                "Turno en curso",
                subtitle: "Lo que debe haber en la caja ahora."
            ) {
                EbtTextButton("Actualizar") { Task { await shift.refreshSummary() } }
            }

            summarySection
            if shiftState.pending > 0 { pendingSection }
            if ancho.doble { historySection }
        } derecha: {
            dropSection
            closeSection
            if !ancho.doble { historySection }
        }
        .task(id: shiftState.organizationId) {
            await viewModel.loadReports(organizationId: shiftState.organizationId)
        }
        .task {
            await shift.refreshSummary()
        }
    }

    // MARK: Resumen

    @ViewBuilder
    private var summarySection: some View {
        if shiftState.summaryLoading && summary == nil {
            EbtLoading("Cargando el turno…")
        } else if let summary {
            if let error = shiftState.summaryError {
                EbtChip(error, tone: .warning)
            }
            EbtCifraPrincipal(
                label: "Efectivo esperado en caja",
                value: EbtFormat.moneyCorto(summary.expectedCash),
                oscura: true,
                datos: [
                    EbtDato("Fondo", EbtFormat.moneyCorto(summary.openingCash)),
                    EbtDato("Cobrado", EbtFormat.moneyCorto(summary.cashSales)),
                    EbtDato("Retiros", EbtFormat.moneyCorto(summary.dropsTotal))
                ]
            )
            EbtCard {
                HStack(spacing: EbtDimens.gap) {
                    EbtKpi(label: "Total vendido", value: EbtFormat.moneyCorto(summary.revenue))
                    EbtKpi(label: "Con tarjeta", value: EbtFormat.moneyCorto(summary.cardSales))
                }
                HStack(spacing: EbtDimens.gap) {
                    EbtKpi(label: "Ventas", value: EbtFormat.int(summary.transactions))
                    EbtKpi(label: "Cortesías", value: EbtFormat.int(summary.compCount))
                }
            }
        } else {
            EbtCard {
                Text(shiftState.summaryError ?? "Todavía no hay datos del turno.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
                EbtPrimaryButton("Reintentar") { Task { await shift.refreshSummary() } }
                    .padding(.top, EbtDimens.gap)
            }
        }
    }

    // MARK: Cola

    private var pendingSection: some View {
        EbtCard {
            Text("\(shiftState.pending) ventas sin sincronizar")
                .font(.headline)
                .foregroundStyle(EbtColors.warning)
            Text("Se suman al resumen cuando se envíen. Hazlo antes de cerrar el turno.")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
            ForEach(shiftState.pendingSales.prefix(5)) { pending in
                VStack(alignment: .leading, spacing: 1) {
                    Text("Ref. \(pending.reference) · \(EbtFormat.time(pending.createdAt)) · \(pending.attempts) intentos")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.faint)
                    if let error = pending.lastError, !error.isEmpty {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(EbtColors.danger)
                    }
                }
                .padding(.top, EbtDimens.gapSmall)
            }
            EbtPrimaryButton(
                "Sincronizar ahora",
                isEnabled: shiftState.online,
                isLoading: shiftState.syncing
            ) {
                Task { await shift.retrySync() }
            }
            .padding(.top, EbtDimens.gap)
        }
    }

    // MARK: Retiro

    private var dropSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Retiro de efectivo", subtitle: "Saca dinero de la caja sin cerrar el turno.")
            EbtCard {
                EbtTextField(
                    "Importe a retirar",
                    text: Binding(get: { dropAmount }, set: { dropAmount = filterAmount($0) }),
                    keyboard: .decimalPad
                )
                EbtTextField(
                    "Motivo (opcional)",
                    text: $dropNote,
                    submitLabel: .done
                )
                .padding(.top, EbtDimens.gapSmall)
                EbtPrimaryButton(
                    "Registrar retiro",
                    isEnabled: !shiftState.busy,
                    isLoading: shiftState.busy
                ) {
                    Task { await registerDrop() }
                }
                .padding(.top, EbtDimens.gap)
                if let aviso = state.retiro { PosResultadoView(aviso: aviso) }
            }
        }
    }

    // MARK: Cierre Z

    private var closeSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Cierre de turno", subtitle: "Cuenta el efectivo y cierra con el PIN de gerencia.")
            EbtCard {
                EbtTextField(
                    "Efectivo contado",
                    text: Binding(get: { counted }, set: { counted = filterAmount($0) }),
                    hint: summary.map { "Esperado: \(EbtFormat.money($0.expectedCash))" },
                    keyboard: .decimalPad
                )
                if let variance {
                    EbtChip(varianceLabel(variance), tone: varianceTone(variance))
                        .padding(.top, EbtDimens.gapSmall)
                }
                EbtTextField(
                    "PIN de gerente",
                    text: Binding(get: { managerPin }, set: { managerPin = String($0.filter(\.isNumber).prefix(16)) }),
                    hint: "Obligatorio si la diferencia pasa el límite de la organización.",
                    isSecure: true,
                    keyboard: .numberPad,
                    submitLabel: .done
                )
                .padding(.top, EbtDimens.gapSmall)

                if confirmClose {
                    Text(confirmText)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.warning)
                        .padding(.top, EbtDimens.gap)
                    HStack(spacing: EbtDimens.gapSmall) {
                        EbtDangerButton("Sí, cerrar", isEnabled: !shiftState.busy) {
                            Task { await close() }
                        }
                        EbtSecondaryButton("Cancelar") { confirmClose = false }
                    }
                    .padding(.top, EbtDimens.gapSmall)
                } else {
                    EbtDangerButton("Cerrar turno", isEnabled: countedValue != nil && !shiftState.busy) {
                        confirmClose = true
                    }
                    .padding(.top, EbtDimens.gap)
                }
                if let aviso = state.cierre { PosResultadoView(aviso: aviso) }
            }
        }
    }

    private var confirmText: String {
        if shiftState.pending > 0 {
            return "Hay \(shiftState.pending) ventas sin sincronizar. Si cierras ahora, se enviarán cuando vuelva la red, pero no entrarán en este corte."
        }
        return "Se cerrará el turno con \(EbtFormat.money(countedValue)) contados. No se puede deshacer."
    }

    // MARK: Historial

    @ViewBuilder
    private var historySection: some View {
        EbtSectionHeader("Cortes anteriores", subtitle: "Turnos ya cerrados en esta organización.")
        if state.loadingReports {
            EbtLoading("Cargando cortes…")
        } else if state.reportsForbidden {
            EbtChip("Tu cuenta no puede ver los cortes anteriores.", tone: .warning)
        } else if state.reportsOffline {
            EbtChip("Sin conexión: los cortes anteriores se cargan con red.", tone: .warning)
        } else if let error = state.reportsError {
            EbtCard {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                EbtSecondaryButton("Reintentar") {
                    Task { await viewModel.loadReports(organizationId: shiftState.organizationId, force: true) }
                }
                .padding(.top, EbtDimens.gapSmall)
            }
        } else if state.reports.isEmpty {
            EbtCard {
                Text("Todavía no hay cortes cerrados.")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.muted)
            }
        } else {
            EbtCard(padding: 0) {
                ForEach(Array(state.reports.enumerated()), id: \.element.id) { index, report in
                    if index > 0 { EbtDivider() }
                    zReportRow(report)
                }
            }
        }
    }

    private func zReportRow(_ report: PosZReport) -> some View {
        var subtitle: [String] = []
        if let transactions = report.transactions { subtitle.append("\(transactions) ventas") }
        if let cash = report.closingCash { subtitle.append("contado \(EbtFormat.money(cash))") }

        var meta: [String] = []
        if let terminal = report.terminalName, !terminal.isEmpty { meta.append(terminal) }
        if let ended = report.endedAt {
            let stamp = [EbtFormat.day(ended), EbtFormat.time(ended)].compactMap { $0 }.joined(separator: " ")
            if !stamp.isEmpty { meta.append(stamp) }
        }

        return EbtRow(
            title: EbtFormat.money(report.revenue),
            subtitle: subtitle.isEmpty ? nil : subtitle.joined(separator: " · "),
            meta: meta.isEmpty ? nil : meta.joined(separator: " · ")
        ) {
            if let variance = report.variance {
                EbtChip(shortVariance(variance), tone: varianceTone(variance))
            }
        }
    }

    // MARK: Acciones

    @MainActor
    private func registerDrop() async {
        guard let amount = Double(dropAmount), amount > 0 else {
            viewModel.avisarRetiro("Escribe un importe mayor a cero.", esError: true)
            return
        }
        let error = await shift.cashDrop(amount: amount, note: dropNote)
        if error == nil {
            dropAmount = ""
            dropNote = ""
        }
        viewModel.avisarRetiro(error ?? "Retiro de \(EbtFormat.money(amount)) registrado.", esError: error != nil)
    }

    @MainActor
    private func close() async {
        guard let value = countedValue else { return }
        let outcome = await shift.closeShift(counted: value, managerPin: managerPin)
        confirmClose = false
        if outcome.error == nil {
            counted = ""
            managerPin = ""
            await viewModel.loadReports(organizationId: shiftState.organizationId, force: true)
        }
        viewModel.avisarCierre(outcome.error)
    }

    // MARK: Utilidades

    private func filterAmount(_ value: String) -> String {
        String(value.filter { $0.isNumber || $0 == "." })
    }

    private func varianceLabel(_ variance: Double) -> String {
        if variance > 0.009 { return "Sobrante de \(EbtFormat.money(variance))" }
        if variance < -0.009 { return "Faltante de \(EbtFormat.money(-variance))" }
        return "Caja cuadrada"
    }

    private func shortVariance(_ variance: Double) -> String {
        if variance > 0.009 { return "Sobran \(EbtFormat.moneyCorto(variance))" }
        if variance < -0.009 { return "Faltan \(EbtFormat.moneyCorto(-variance))" }
        return "Cuadrado"
    }

    private func varianceTone(_ variance: Double) -> EbtTone {
        if variance > 0.009 { return .info }
        if variance < -0.009 { return .danger }
        return .success
    }
}
