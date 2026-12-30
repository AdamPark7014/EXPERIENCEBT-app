import Combine
import Foundation

/// Estado del turno: terminal, cajero, caja, sincronización e impresora.
///
/// Lo comparten las cuatro pestañas porque las cuatro dependen de lo mismo: sin
/// terminal no hay venta, sin turno no hay cobro, y sin saber si hay red la
/// pantalla no puede decidir si encola o cobra.
struct PosShiftUiState: Equatable, Sendable {
    var loading = true
    var loadError: String?
    var forbidden = false
    var eventId = ""
    var eventTitle = ""
    var eventDate: String?
    var venue: String?
    var brandName = "ExperienceBT"
    var organizationId: String?
    var cashierId = ""
    var cashierName = ""
    var cashierEmail = ""
    var cashierRole = ""
    var terminal: PosTerminalInfo?
    var shift: PosShiftInfo?
    var summary: PosShiftSummary?
    var summaryLoading = false
    var summaryError: String?
    var busy = false
    var actionError: String?
    var online = true
    var pendingSales: [PosPendingSale] = []
    /// Ventas guardadas sin red que acaban de entrar: faltan sus boletos en papel.
    var registradas: [PosVentaRegistrada] = []
    var syncing = false
    var lastSyncAt: Date?
    var syncError: String?
    var printer: PrinterState = .idle
    var paper: PaperWidth = .mm58
    /// Último corte cerrado en este dispositivo, para enseñarlo al abrir el siguiente turno.
    var lastZReport: PosZReport?

    /// Solo ventas: la cola del teléfono también guarda escaneos de puerta.
    var pending: Int { pendingSales.count }
    var rechazadas: Int { pendingSales.filter(\.rejected).count }
    var hasTerminal: Bool { terminal != nil }
    var hasShift: Bool { shift != nil }
    var ready: Bool { hasTerminal && hasShift }
    var printerConnected: Bool { printer.isConnected }
}

/// Espejo de `PosShiftViewModel.kt`.
final class PosShiftViewModel: ObservableObject {

    @Published private(set) var state = PosShiftUiState()

    private let repository = PosRepository()
    private let printer = PrinterHub.shared
    private let printing = PrintingRepository()
    private var cancellables: Set<AnyCancellable> = []
    private var bound = false
    private var observing = false

    // MARK: Enlace

    @MainActor
    func bind(eventId: String, bootstrap: BootstrapResponse?) async {
        observe()
        let event = bootstrap?.events.first { $0.id == eventId }
        let allowed = bootstrap != nil && (bootstrap?.isPlatformOperator == true || event?.can("order:write") == true)

        state.loading = bootstrap == nil
        state.forbidden = bootstrap != nil && event != nil && !allowed
        state.loadError = (bootstrap != nil && event == nil) ? "Este evento ya no está en tu lista." : nil
        state.eventId = eventId
        state.eventTitle = event?.title ?? ""
        state.eventDate = EbtFormat.eventDate(event?.startsAt, en: event?.timezone)
        state.venue = venueLine(event.flatMap { $0.venue })
        state.brandName = nonBlank(event?.organization.name)
            ?? nonBlank(bootstrap?.organization?.name)
            ?? "ExperienceBT"
        state.organizationId = nonBlank(event?.organization.id)
            ?? bootstrap?.organization?.id
            ?? bootstrap?.user.organizationId
        state.cashierId = bootstrap?.user.id ?? ""
        state.cashierName = bootstrap?.user.displayName ?? ""
        state.cashierEmail = bootstrap?.user.email ?? ""
        state.cashierRole = bootstrap?.user.role ?? ""
        state.terminal = PosSessionStore.terminal()
        state.shift = PosSessionStore.shift()
        state.paper = PosSessionStore.paper()
        state.pendingSales = repository.pendingSales()
        state.online = NetworkMonitor.shared.isOnline

        guard !bound, bootstrap != nil, allowed else { return }
        bound = true
        await connectSavedPrinter()
        if state.shift != nil { await refreshSummary() }
        await autoFlush()
    }

    private func observe() {
        guard !observing else { return }
        observing = true

        // Con la red puesta pero lenta no hay cambio de conexión que avise: se insiste cada tanto.
        Task { @MainActor [weak self] in
            while true {
                try? await Task.sleep(nanoseconds: 20_000_000_000)
                guard let self else { return }
                await self.autoFlush()
            }
        }

        NetworkMonitor.shared.$isOnline
            .removeDuplicates()
            .sink { [weak self] online in
                Task { @MainActor in
                    guard let self else { return }
                    self.state.online = online
                    if online {
                        await self.autoFlush()
                    } else {
                        self.repository.publishStatus(.offline)
                    }
                }
            }
            .store(in: &cancellables)

        NotificationCenter.default.publisher(for: OfflineQueue.changed)
            .sink { [weak self] _ in
                Task { @MainActor in
                    guard let self else { return }
                    self.state.pendingSales = self.repository.pendingSales()
                }
            }
            .store(in: &cancellables)

        printer.$state
            .sink { [weak self] value in
                Task { @MainActor in self?.state.printer = value }
            }
            .store(in: &cancellables)
    }

    // MARK: Apertura

    @MainActor
    func createTerminal(name: String, location: String) async {
        guard !state.busy else { return }
        state.busy = true
        state.actionError = nil
        do {
            let terminal = try await repository.initTerminal(
                organizationId: state.organizationId,
                name: name.trimmingCharacters(in: .whitespacesAndNewlines),
                location: location.trimmingCharacters(in: .whitespacesAndNewlines)
            )
            PosSessionStore.saveTerminal(terminal)
            state.busy = false
            state.terminal = terminal
            state.actionError = nil
        } catch {
            state.busy = false
            state.actionError = error.toUserMessage()
        }
    }

    @MainActor
    func openShift(openingCash: Double) async {
        guard let terminal = state.terminal, !state.busy else { return }
        state.busy = true
        state.actionError = nil
        do {
            let shift = try await repository.startShift(
                terminalId: terminal.id,
                cashierId: state.cashierId,
                openingCash: openingCash
            )
            PosSessionStore.saveShift(shift)
            state.busy = false
            state.shift = shift
            state.actionError = nil
            state.lastZReport = nil
            await refreshSummary()
            await autoFlush()
        } catch {
            state.busy = false
            state.actionError = error.toUserMessage()
        }
    }

    /// La terminal se cambia sin borrar la cola: las ventas guardadas siguen ahí.
    func forgetTerminal() {
        PosSessionStore.clearTerminal()
        state.terminal = nil
        state.shift = nil
        state.summary = nil
        state.actionError = nil
    }

    func dismissActionError() {
        state.actionError = nil
    }

    func dismissZReport() {
        state.lastZReport = nil
    }

    /// Conectada o guardada: con una guardada se reconecta sola al imprimir.
    var hayImpresora: Bool { state.printerConnected || PosSessionStore.printer() != nil }

    // MARK: Caja

    @MainActor
    func refreshSummary() async {
        guard let shift = state.shift, !state.summaryLoading else { return }
        state.summaryLoading = true
        do {
            let summary = try await repository.summary(sessionId: shift.id)
            state.summaryLoading = false
            state.summary = summary
            state.summaryError = nil
        } catch {
            state.summaryLoading = false
            if error.isForbidden {
                state.summaryError = "Tu cuenta no puede ver el corte de este turno."
            } else if error.isOffline {
                state.summaryError = "Sin conexión: el resumen es el último que se pudo leer."
            } else {
                state.summaryError = error.toUserMessage()
            }
        }
    }

    /// - Returns: el mensaje de error, o nil si el retiro quedó registrado.
    @MainActor
    func cashDrop(amount: Double, note: String?) async -> String? {
        guard let shift = state.shift else { return "No hay turno abierto." }
        guard !state.busy else { return nil }
        state.busy = true
        var failure: String?
        do {
            try await repository.cashDrop(sessionId: shift.id, cashierId: state.cashierId, amount: amount, note: note)
        } catch {
            failure = error.toUserMessage()
        }
        state.busy = false
        if failure == nil { await refreshSummary() }
        return failure
    }

    /// Cierre Z. El PIN se verifica antes de tocar el turno: si está mal, el
    /// cajero corrige y vuelve a intentar con la caja todavía abierta.
    @MainActor
    func closeShift(counted: Double, managerPin: String) async -> (report: PosZReport?, error: String?) {
        guard let shift = state.shift else { return (nil, "No hay turno abierto.") }
        guard !state.busy else { return (nil, nil) }
        guard state.pending == 0 else {
            return (nil, "Resuelve primero las ventas guardadas: con el turno cerrado el sistema ya no las acepta.")
        }
        state.busy = true

        if !managerPin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            do {
                try await repository.verifyManagerPin(managerPin, organizationId: state.organizationId)
            } catch {
                state.busy = false
                return (nil, error.toUserMessage())
            }
        }

        do {
            let report = try await repository.endShift(
                sessionId: shift.id,
                cashierId: state.cashierId,
                closingCashCounted: counted,
                managerPin: managerPin
            )
            PosSessionStore.clearShift()
            state.busy = false
            state.shift = nil
            state.summary = nil
            state.lastZReport = report
            return (report, nil)
        } catch {
            state.busy = false
            return (nil, error.toUserMessage())
        }
    }

    // MARK: Sincronización

    @MainActor
    func retrySync(forzar: Bool = true) async {
        guard let terminal = state.terminal, !state.syncing else { return }
        state.syncing = true
        state.syncError = nil
        let outcome = await repository.flushPending(terminalId: terminal.id, forzar: forzar)
        state.syncing = false
        state.pendingSales = repository.pendingSales()
        state.registradas += outcome.registradas
        state.lastSyncAt = Date()
        state.syncError = outcome.lastError
        if outcome.sent > 0 { await refreshSummary() }
    }

    @MainActor
    private func autoFlush() async {
        guard state.terminal != nil, state.online, repository.pendingSales().contains(where: { !$0.rejected }) else { return }
        await retrySync(forzar: false)
    }

    @MainActor
    func descartarVenta(_ id: String) {
        repository.descartar(id: id)
        state.pendingSales = repository.pendingSales()
        state.syncError = nil
    }

    /// Ya se imprimió (o se dejó para después): sale del aviso.
    @MainActor
    func quitarRegistradas(_ ids: Set<String>) {
        state.registradas.removeAll { ids.contains($0.orderId) }
    }

    // MARK: Impresora

    @MainActor
    func connectSavedPrinter() async {
        guard let saved = PosSessionStore.printer(), !state.printerConnected else { return }
        _ = await printer.connect(saved)
    }

    func setPaper(_ paper: PaperWidth) {
        PosSessionStore.savePaper(paper)
        state.paper = paper
    }

    @MainActor
    func printSale(_ sale: PosSale) async -> String? {
        let local = { self.repository.receiptDoc(sale: sale, context: self.printContext(), issuedAt: self.issuedNow()) }
        guard let orderId = sale.orderId, !sale.pending else { return await printDoc(local()) }
        return await printTickets(orderId: orderId, withReceipt: true) { await self.printDoc(local()) }
    }

    /// Reimpresión desde will call o desde un código leído con la cámara.
    @MainActor
    func printOrder(orderId: String) async -> String? {
        await printTickets(orderId: orderId, withReceipt: false) {
            do {
                let receipt = try await self.repository.receipt(orderId: orderId, terminalId: self.state.terminal?.id)
                return await self.printDoc(self.repository.receiptDoc(
                    receipt: receipt,
                    context: self.printContext(),
                    issuedAt: self.issuedNow()
                ))
            } catch {
                return error.toUserMessage(fallback: "No se pudo obtener el recibo.")
            }
        }
    }

    @MainActor
    func printTest() async -> String? {
        let local: @MainActor () async -> String? = {
            await self.send {
                await self.printer.printTest(
                    paper: self.state.paper,
                    terminalName: self.state.terminal?.name,
                    issuedAt: self.issuedNow()
                )
            }
        }
        guard let device = PosSessionStore.printer(), device.isNetwork else { return await local() }
        let job = await printing.test(organizationId: state.organizationId, device: device)
        return await sendJob(job, to: device, otherwise: local)
    }

    /// En una impresora de red los boletos los arma el servidor, en el lenguaje de esa impresora y con un
    /// corte por persona. Si no contesta, el teléfono imprime el recibo que sabe armar solo.
    @MainActor
    private func printTickets(
        orderId: String,
        withReceipt: Bool,
        otherwise local: @MainActor () async -> String?
    ) async -> String? {
        guard let device = PosSessionStore.printer(), device.isNetwork else { return await local() }
        let job = await printing.tickets(orderId: orderId, device: device, withReceipt: withReceipt)
        let error = await sendJob(job, to: device, otherwise: local)
        if error == nil, case .ready = job {
            Task { [printing] in await printing.confirm(orderId: orderId, device: device) }
        }
        return error
    }

    @MainActor
    private func sendJob(
        _ job: PrintJob,
        to device: PrinterDevice,
        otherwise local: @MainActor () async -> String?
    ) async -> String? {
        switch job {
        case .ready(let data):
            return await send { await self.printer.print(data) }
        case .rejected(let message):
            return message
        case .unavailable:
            guard device.isEscPos else {
                return "Esta impresora necesita internet para armar el boleto. Revisa la conexión e intenta de nuevo."
            }
            return await local()
        }
    }

    @MainActor
    private func printDoc(_ doc: ReceiptDoc) async -> String? {
        await send { await self.printer.printReceipt(doc, paper: self.state.paper) }
    }

    /// Imprime y, si la impresora no estaba conectada, la conecta y repite una vez.
    @MainActor
    private func send(_ print: @MainActor () async -> Result<Void, PrinterError>) async -> String? {
        let result = await print()
        guard needsReconnect(result) else { return errorOf(result) }
        if let error = await reconnect() { return error }
        return errorOf(await print())
    }

    /// Reintenta con la impresora guardada; devuelve el error si tampoco pudo.
    @MainActor
    private func reconnect() async -> String? {
        guard let saved = PosSessionStore.printer() else {
            return "No hay impresora conectada. Configúrala en la pestaña Ajustes."
        }
        return errorOf(await printer.connect(saved))
    }

    private func needsReconnect(_ result: Result<Void, PrinterError>) -> Bool {
        if case .failure(.notConnected) = result { return true }
        return false
    }

    private func errorOf(_ result: Result<Void, PrinterError>) -> String? {
        if case .failure(let error) = result { return error.message }
        return nil
    }

    private func printContext() -> PosPrintContext {
        PosPrintContext(
            brandName: state.brandName,
            eventTitle: state.eventTitle,
            eventDate: state.eventDate,
            venue: state.venue,
            terminalName: state.terminal?.name,
            cashierName: state.cashierName
        )
    }

    private func issuedNow() -> String {
        EbtFormat.eventDate(ISO8601DateFormatter().string(from: Date())) ?? ""
    }

    private func nonBlank(_ value: String?) -> String? {
        let clean = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return clean.isEmpty ? nil : clean
    }

    /// «Auditorio Nacional · Ciudad de México», con lo que haya.
    private func venueLine(_ venue: VenueRef?) -> String? {
        guard let venue else { return nil }
        var parts: [String] = []
        if let name = nonBlank(venue.name) { parts.append(name) }
        if let city = nonBlank(venue.city) { parts.append(city) }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}
