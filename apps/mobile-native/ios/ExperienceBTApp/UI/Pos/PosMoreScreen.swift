import SwiftUI

struct PosMoreUiState: Equatable, Sendable {
    var searching = false
    var busyAddress: String?
    var printing = false
    var message: String?
    var messageIsError = false
    /// Wi-Fi o Bluetooth: qué impresoras se buscan y se enseñan.
    var wifi = PosSessionStore.printer()?.isNetwork ?? true
    var profiles = PrinterProfile.basicos
    /// Las de red que ya dio de alta otro equipo de la organización.
    var shared: [PrinterDevice] = []
}

/// Lo que se está escribiendo en la hoja de alta de una impresora de red.
struct PrinterDraft: Identifiable, Equatable, Sendable {
    let id = UUID()
    var host = ""
    var name = ""
    var profileId = PrinterProfile.basicos[0].id
    var saving = false
    var error: String?

    var cleanHost: String { host.trimmingCharacters(in: .whitespacesAndNewlines) }
    var hostValid: Bool { NetworkAddress.isLocalIp(cleanHost) }
}

/// Impresora, terminal y cuenta.
///
/// El descubrimiento y la conexión viven aquí y no en la venta: se configuran
/// una vez por dispositivo y después la impresora se reconecta sola al imprimir.
final class PosMoreViewModel: ObservableObject {

    @Published private(set) var state = PosMoreUiState()
    /// `nil` = hoja cerrada. La edita la propia hoja.
    @Published var draft: PrinterDraft?

    private let printer = PrinterHub.shared
    private let printing = PrintingRepository()
    private var organizationId: String?

    func setWifi(_ wifi: Bool) {
        guard !state.searching else { return }
        state.wifi = wifi
        state.message = nil
    }

    /// Tipos de impresora y las que ya están dadas de alta; sin internet quedan los dos genéricos.
    @MainActor
    func loadShared(organizationId: String?) async {
        self.organizationId = organizationId
        let profiles = await printing.profiles()
        state.profiles = profiles
        state.shared = await printing.shared(organizationId: organizationId, profiles: profiles)
    }

    /// Abre el alta: vacía para escribir la dirección, o con la de una impresora encontrada.
    func startDraft(_ device: PrinterDevice? = nil) {
        state.message = nil
        draft = PrinterDraft(host: device.flatMap { NetworkAddress($0.address)?.host } ?? "")
    }

    /// Se guarda solo si la impresora contesta; luego se comparte con los demás equipos.
    @MainActor
    func saveDraft() async {
        guard let current = draft, !current.saving, current.hostValid,
              let profile = state.profiles.first(where: { $0.id == current.profileId }) else { return }
        let name = current.name.trimmingCharacters(in: .whitespacesAndNewlines)
        let device = PrinterDevice(
            address: NetworkAddress(host: current.cleanHost).description,
            name: name.isEmpty ? "Impresora \(current.cleanHost)" : String(name.prefix(80)),
            saved: true,
            profile: profile
        )
        draft?.saving = true
        draft?.error = nil
        if case .failure(let error) = await printer.connect(device) {
            draft?.saving = false
            draft?.error = error.message
            return
        }
        PosSessionStore.savePrinter(device)
        let shared = await printing.share(organizationId: organizationId, device: device)
        PosSessionStore.savePrinter(shared)
        state.shared = state.shared.filter { $0.address != shared.address } + [shared]
        state.message = shared.serverId == nil
            ? "Impresora lista en este equipo."
            : "Impresora lista. Los demás equipos de la taquilla ya la pueden usar."
        state.messageIsError = false
        draft = nil
    }

    @MainActor
    func discover() async {
        guard !state.searching else { return }
        state.searching = true
        state.message = nil
        let channel: DeviceManager = state.wifi ? NetworkPrinter.shared : BluetoothPrinter.shared
        let result = await channel.discover(saved: PosSessionStore.printer())
        state.searching = false
        switch result {
        case .success(let found):
            state.message = found.count == 1 ? "Se encontró 1 impresora." : "Se encontraron \(found.count) impresoras."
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
    @ObservedObject private var bluetooth = BluetoothPrinter.shared
    @ObservedObject private var network = NetworkPrinter.shared

    @State private var confirmTerminal = false
    @State private var confirmLogout = false

    private var state: PosMoreUiState { viewModel.state }
    private var shiftState: PosShiftUiState { shift.state }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) {
                printerSection
                if let message = state.message { messageCard(message) }
                if state.wifi {
                    deviceList(state.shared, action: "Usar") { device in Task { await viewModel.connect(device) } }
                    deviceList(newNetworkDevices, action: "Configurar") { viewModel.startDraft($0) }
                } else {
                    deviceList(bluetooth.devices, action: "Conectar") { device in Task { await viewModel.connect(device) } }
                    paperCard
                }
                terminalSection
                accountSection
                EbtSecondaryButton("Salir de taquilla", action: onExit)
                EbtVerPublico()
                logoutSection
            }
            .padding(EbtDimens.gutter)
            .columna(860)
        }
        .task(id: shiftState.organizationId) { await viewModel.loadShared(organizationId: shiftState.organizationId) }
        .sheet(item: $viewModel.draft) { _ in
            PrinterSheet(viewModel: viewModel)
        }
    }

    private var newNetworkDevices: [PrinterDevice] {
        let known = Set(state.shared.map(\.address))
        return network.devices.filter { !known.contains($0.address) }
    }

    // MARK: Impresora

    private var printerSection: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gap) {
            EbtSectionHeader("Impresora", subtitle: "Imprime los boletos desde este equipo, sin computadora.")
            EbtSegmentos(
                opciones: [(valor: true, nombre: "Wi-Fi"), (valor: false, nombre: "Bluetooth")],
                elegida: Binding(get: { state.wifi }, set: { viewModel.setWifi($0) })
            )
            EbtCard {
                EbtEyebrow("Estado")
                Text(printerStateLabel)
                    .font(.headline)
                    .foregroundStyle(shiftState.printerConnected ? EbtColors.paper : EbtColors.muted)
                if let device = shiftState.printer.device, shiftState.printerConnected {
                    Text(printerDetail(device))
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
                Text(state.wifi
                     ? "El teléfono y la impresora van en el mismo Wi-Fi."
                     : "iOS no permite emparejar desde la app: al conectar, el sistema pide el PIN si la impresora lo exige.")
                    .font(.footnote)
                    .foregroundStyle(EbtColors.faint)
                    .padding(.top, EbtDimens.gapSmall)
                if state.wifi {
                    EbtTextButton("Escribir la dirección de la impresora") { viewModel.startDraft() }
                }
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

    @ViewBuilder
    private func deviceList(
        _ devices: [PrinterDevice],
        action: String,
        onPick: @escaping (PrinterDevice) -> Void
    ) -> some View {
        if !devices.isEmpty {
            EbtCard(padding: 0) {
                ForEach(Array(devices.enumerated()), id: \.element.id) { index, device in
                    if index > 0 { EbtDivider() }
                    EbtRow(
                        title: device.name,
                        subtitle: printerDetail(device),
                        meta: state.wifi ? nil : (device.saved ? "Guardada en este equipo" : "Encontrada cerca")
                    ) {
                        EbtTextButton(state.busyAddress == device.address ? "Conectando…" : action) { onPick(device) }
                    }
                }
            }
        }
    }

    private func printerDetail(_ device: PrinterDevice) -> String {
        [NetworkAddress(device.address)?.host ?? device.address, device.profile?.name]
            .compactMap { $0 }
            .joined(separator: " · ")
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
                     ? "Quedan ventas guardadas sin enviar (\(shiftState.pending)). Siguen en este teléfono, pero solo se envían con la sesión iniciada."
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

/// Alta de una impresora de red.
private struct PrinterSheet: View {

    @ObservedObject var viewModel: PosMoreViewModel

    private var draft: PrinterDraft { viewModel.draft ?? PrinterDraft() }

    private func field(_ path: WritableKeyPath<PrinterDraft, String>) -> Binding<String> {
        Binding(
            get: { draft[keyPath: path] },
            set: {
                viewModel.draft?[keyPath: path] = $0
                viewModel.draft?.error = nil
            }
        )
    }

    var body: some View {
        EbtHoja(
            titulo: "Impresora por Wi-Fi",
            accion: "Conectar y guardar",
            activa: draft.hostValid,
            cargando: draft.saving,
            error: draft.error,
            onAccion: { Task { await viewModel.saveDraft() } },
            onCerrar: { viewModel.draft = nil },
            contenido: {
                EbtTextField(
                    "Dirección IP",
                    text: field(\.host),
                    hint: "Viene en la hoja que imprime al encenderla con el botón de avance apretado. Ejemplo: 192.168.1.50",
                    isEnabled: !draft.saving,
                    keyboard: .numbersAndPunctuation
                )
                EbtTextField(
                    "Nombre (opcional)",
                    text: field(\.name),
                    hint: "Por ejemplo: Taquilla norte",
                    isEnabled: !draft.saving,
                    submitLabel: .done
                )
                EbtEyebrow("Tipo de impresora")
                VStack(spacing: 0) {
                    ForEach(viewModel.state.profiles) { profile in
                        profileRow(profile)
                    }
                }
                .disabled(draft.saving)
            }
        )
    }

    private func profileRow(_ profile: PrinterProfile) -> some View {
        let selected = profile.id == draft.profileId
        return Button {
            viewModel.draft?.profileId = profile.id
        } label: {
            HStack(spacing: EbtDimens.gapSmall) {
                Image(systemName: selected ? "largecircle.fill.circle" : "circle")
                    .foregroundStyle(selected ? EbtColors.silver : EbtColors.muted)
                Text(profile.name)
                    .foregroundStyle(EbtColors.paper)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: EbtDimens.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
