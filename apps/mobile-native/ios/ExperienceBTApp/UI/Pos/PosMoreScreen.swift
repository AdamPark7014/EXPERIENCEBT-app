import SwiftUI

struct PosMoreUiState: Equatable, Sendable {
    var searching = false
    var busyAddress: String?
    var printing = false
    var message: String?
    var messageIsError = false
}

/// Impresora, terminal y cuenta.
///
/// El descubrimiento y la conexión viven aquí y no en la venta: se configuran
/// una vez por dispositivo y después la impresora se reconecta sola al imprimir.
final class PosMoreViewModel: ObservableObject {

    @Published private(set) var state = PosMoreUiState()

    private let printer = BluetoothPrinter.shared

    @MainActor
    func discover() async {
        guard !state.searching else { return }
        state.searching = true
        state.message = nil
        let result = await printer.discover(saved: PosSessionStore.printer())
        state.searching = false
        switch result {
        case .success(let found):
            state.message = "Se encontraron \(found.count) impresoras."
            state.messageIsError = false
        case .failure(let error):
            state.message = error.message
            state.messageIsError = true
        }
    }

    @MainActor
    func connect(_ device: PrinterDevice) async {
        guard state.busyAddress == nil else { return }
        state.busyAddress = device.address
        state.message = nil
        let result = await printer.connect(device)
        state.busyAddress = nil
        switch result {
        case .success:
            PosSessionStore.savePrinter(device)
            state.message = "Impresora conectada y guardada."
            state.messageIsError = false
        case .failure(let error):
            state.message = error.message
            state.messageIsError = true
        }
    }

    func disconnect() {
        printer.disconnect()
        state.message = "Impresora desconectada."
        state.messageIsError = false
    }

    /// Olvidar la impresora: el siguiente recibo no intentará reconectar solo.
    func forget() {
        printer.disconnect()
        PosSessionStore.savePrinter(nil)
        state.message = "Impresora olvidada en este dispositivo."
        state.messageIsError = false
    }

    func startPrinting() {
        state.printing = true
        state.message = nil
    }

    func finishPrinting(_ error: String?) {
        state.printing = false
        state.message = error ?? "Prueba enviada a la impresora."
        state.messageIsError = error != nil
    }
}

struct PosMoreScreen: View {

    @ObservedObject var shift: PosShiftViewModel
    let onExit: () -> Void
    let onLogout: () -> Void

    @StateObject private var viewModel = PosMoreViewModel()
    @ObservedObject private var printer = BluetoothPrinter.shared

    @State private var confirmTerminal = false
    @State private var confirmLogout = false

    private var state: PosMoreUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                printerSection
                if let message = state.message { messageCard(message) }
                if !printer.devices.isEmpty { deviceList }
                paperCard
                terminalSection
                accountSection
                EbtSecondaryButton("Salir de taquilla", action: onExit)
                EbtVerPublico()
                logoutSection
            }
            .padding(EbtDimens.gutter)
            .columna(860)
        }
    }

    // MARK: Impresora

    private var printerSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Impresora", subtitle: "Térmica Bluetooth de 58 o 80 mm.")
            EbtCard {
                EbtEyebrow("Estado")
                Text(printerStateLabel)
                    .font(.headline)
                    .foregroundStyle(shiftState.printerConnected ? EbtColors.paper : EbtColors.muted)
                if let device = shiftState.printer.device, shiftState.printerConnected {
                    Text(device.address)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.faint)
                }
                HStack(spacing: EbtDimens.gapSmall) {
                    EbtPrimaryButton("Buscar", isLoading: state.searching) {
                        Task { await viewModel.discover() }
                    }
                    EbtSecondaryButton("Imprimir prueba", isEnabled: !state.printing) {
                        Task { await runTestPrint() }
                    }
                }
                .padding(.top, EbtDimens.gap)
                if shiftState.printerConnected {
                    HStack(spacing: EbtDimens.gapSmall) {
                        EbtSecondaryButton("Desconectar") { viewModel.disconnect() }
                        EbtSecondaryButton("Olvidar") { viewModel.forget() }
                    }
                    .padding(.top, EbtDimens.gapSmall)
                }
                Text("iOS no permite emparejar desde la app: al conectar, el sistema pide el PIN si la impresora lo exige.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
                    .padding(.top, EbtDimens.gapSmall)
            }
        }
    }

    private var printerStateLabel: String {
        switch shiftState.printer {
        case .connected(let device): return device.name
        case .connecting: return "Conectando…"
        case .scanning: return "Buscando impresoras…"
        case .failed(let error): return error.message
        case .idle: return "Sin impresora conectada"
        }
    }

    private func messageCard(_ message: String) -> some View {
        EbtCard {
            Text(message)
                .font(.subheadline)
                .foregroundStyle(state.messageIsError ? EbtColors.danger : EbtColors.success)
        }
    }

    private var deviceList: some View {
        EbtCard(padding: 0) {
            ForEach(Array(printer.devices.enumerated()), id: \.element.id) { index, device in
                if index > 0 { EbtDivider() }
                EbtRow(
                    title: device.name,
                    subtitle: device.address,
                    meta: device.saved ? "Guardada en este equipo" : "Encontrada cerca"
                ) {
                    EbtTextButton(state.busyAddress == device.address ? "Conectando…" : "Conectar") {
                        Task { await viewModel.connect(device) }
                    }
                }
            }
        }
    }

    private var paperCard: some View {
        EbtCard {
            EbtEyebrow("Ancho del papel")
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(PaperWidth.allCases) { paper in
                    if shiftState.paper == paper {
                        EbtSelectedButton(paper.label) { shift.setPaper(paper) }
                    } else {
                        EbtSecondaryButton(paper.label) { shift.setPaper(paper) }
                    }
                }
            }
            .padding(.top, EbtDimens.gapSmall)
            Text("Elige el ancho del rollo que tiene puesto tu impresora.")
                .font(.footnote)
                .foregroundStyle(EbtColors.faint)
                .padding(.top, EbtDimens.gapSmall)
        }
    }

    // MARK: Terminal

    private var terminalSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Terminal", subtitle: "Este dispositivo dentro de la organización.")
            EbtCard {
                Text(shiftState.terminal?.name.isEmpty == false ? (shiftState.terminal?.name ?? "") : "Sin terminal")
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                Text(shiftState.terminal?.location ?? "")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                EbtChip(shiftState.brandName, tone: .neutral)
                    .padding(.top, EbtDimens.gapSmall)

                if confirmTerminal {
                    Text("Se borrará la terminal guardada en este dispositivo y se pedirá darla de alta otra vez. Las ventas guardadas sin conexión no se pierden.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.warning)
                        .padding(.top, EbtDimens.gap)
                    HStack(spacing: EbtDimens.gapSmall) {
                        EbtDangerButton("Sí, cambiar") {
                            confirmTerminal = false
                            shift.forgetTerminal()
                        }
                        EbtSecondaryButton("Cancelar") { confirmTerminal = false }
                    }
                    .padding(.top, EbtDimens.gapSmall)
                } else {
                    EbtSecondaryButton("Cambiar de terminal", isEnabled: !shiftState.hasShift) {
                        confirmTerminal = true
                    }
                    .padding(.top, EbtDimens.gap)
                    if shiftState.hasShift {
                        Text("Cierra el turno antes de cambiar de terminal.")
                            .font(.footnote)
                            .foregroundStyle(EbtColors.faint)
                    }
                }
            }
        }
    }

    // MARK: Cuenta

    private var accountSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Tu cuenta")
            EbtCard {
                Text(shiftState.cashierName.isEmpty ? "Cajero" : shiftState.cashierName)
                    .font(.headline)
                    .foregroundStyle(EbtColors.paper)
                if !shiftState.cashierEmail.isEmpty {
                    Text(shiftState.cashierEmail)
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
                HStack(spacing: EbtDimens.gapSmall) {
                    if !shiftState.cashierRole.isEmpty {
                        EbtChip(shiftState.cashierRole, tone: .neutral)
                    }
                    EbtChip(
                        shiftState.online ? "En línea" : "Sin conexión",
                        tone: shiftState.online ? .success : .warning
                    )
                }
                .padding(.top, EbtDimens.gapSmall)
            }
        }
    }

    @ViewBuilder
    private var logoutSection: some View {
        if confirmLogout {
            EbtCard {
                Text(shiftState.pending > 0
                     ? "Hay \(shiftState.pending) ventas sin sincronizar. Quedan guardadas en el equipo, pero solo se envían con la sesión iniciada."
                     : "Se cerrará la sesión en este dispositivo. El turno abierto no se cierra solo.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.warning)
                HStack(spacing: EbtDimens.gapSmall) {
                    EbtDangerButton("Sí, salir", action: onLogout)
                    EbtSecondaryButton("Cancelar") { confirmLogout = false }
                }
                .padding(.top, EbtDimens.gapSmall)
            }
        } else {
            EbtDangerButton("Cerrar sesión") { confirmLogout = true }
        }
    }

    @MainActor
    private func runTestPrint() async {
        viewModel.startPrinting()
        let error = await shift.printTest()
        viewModel.finishPrinting(error)
    }
}
