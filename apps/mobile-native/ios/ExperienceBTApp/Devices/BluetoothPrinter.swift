import CoreBluetooth
import Foundation

/// Impresora térmica por Bluetooth de baja energía.
///
/// Implementa `DeviceManager` con CoreBluetooth: descubrir, conectar, buscar una
/// característica escribible y mandar el documento ESC/POS en trozos.
///
/// Tres decisiones que hay que conocer antes de tocar este archivo:
///
///  1. **El gestor central se crea tarde.** Instanciar `CBCentralManager` es lo
///     que dispara el diálogo de permiso de Bluetooth; hacerlo al arrancar la
///     app le pediría permiso a un escáner de puerta que no va a imprimir nunca.
///     Se crea la primera vez que alguien busca o conecta.
///  2. **Trozos de 180 bytes con respuesta.** El MTU típico de estas impresoras
///     ronda los 20-247 bytes y muchas descartan en silencio lo que pasa de su
///     tamaño. Escribir con respuesta y esperar el acuse por trozo es más lento
///     que disparar sin confirmar, pero es la diferencia entre un recibo
///     completo y medio boleto.
///  3. **Todo corre en el hilo principal.** El gestor se crea con `queue: nil`,
///     así que las devoluciones de CoreBluetooth llegan al principal, que es
///     donde vive el estado publicado.
final class BluetoothPrinter: NSObject, ObservableObject, DeviceManager {

    static let shared = BluetoothPrinter()

    @Published private(set) var state: PrinterState = .idle
    @Published private(set) var devices: [PrinterDevice] = []

    private var central: CBCentralManager?
    private var seen: [UUID: CBPeripheral] = [:]

    private var target: CBPeripheral?
    private var writeCharacteristic: CBCharacteristic?
    private var currentDevice: PrinterDevice?

    private var powerWaiters: [CheckedContinuation<Void, Never>] = []
    private var connectWaiter: CheckedContinuation<Result<Void, PrinterError>, Never>?
    private var serviceWaiter: CheckedContinuation<Result<Void, PrinterError>, Never>?
    private var writeWaiter: CheckedContinuation<Result<Void, PrinterError>, Never>?
    private var pendingServices = 0

    private static let scanSeconds: UInt64 = 6_000_000_000
    private static let powerTimeout: UInt64 = 4_000_000_000
    private static let connectTimeout: UInt64 = 12_000_000_000
    private static let writeTimeout: UInt64 = 8_000_000_000
    private static let chunkSize = 180

    private override init() {
        super.init()
    }

    // MARK: DeviceManager

    func connectedDevice() -> PrinterDevice? {
        guard state.isConnected else { return nil }
        return currentDevice
    }

    @MainActor
    func discover(saved: PrinterDevice?) async -> Result<[PrinterDevice], PrinterError> {
        let manager = ensureCentral()
        if let failure = await waitForPower(manager) { return .failure(failure) }

        // Buscar no puede tirar una conexión ya viva: si la impresora está
        // conectada, al terminar la búsqueda se vuelve a ese estado.
        let previous = state
        state = .scanning
        seen.removeAll()
        var found: [String: PrinterDevice] = [:]

        // La guardada primero: si sigue al alcance, el cajero la reconecta sin
        // esperar a que termine la búsqueda.
        if let saved, let uuid = UUID(uuidString: saved.address),
           let peripheral = manager.retrievePeripherals(withIdentifiers: [uuid]).first {
            seen[uuid] = peripheral
            found[saved.address] = PrinterDevice(
                address: saved.address,
                name: peripheral.name ?? saved.name,
                saved: true
            )
        }

        manager.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
        try? await Task.sleep(nanoseconds: Self.scanSeconds)
        manager.stopScan()

        for (uuid, peripheral) in seen {
            let key = uuid.uuidString
            guard let name = peripheral.name?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty else {
                // Sin nombre no hay forma de que el cajero sepa cuál es la suya;
                // una lista de identificadores anónimos no ayuda a nadie.
                continue
            }
            if found[key] == nil {
                found[key] = PrinterDevice(address: key, name: name, saved: saved?.address == key)
            }
        }

        let list = found.values.sorted { left, right in
            if left.saved != right.saved { return left.saved }
            return left.name.localizedCaseInsensitiveCompare(right.name) == .orderedAscending
        }
        devices = list
        state = previous.isConnected ? previous : .idle
        return list.isEmpty ? .failure(.noDevices) : .success(list)
    }

    @MainActor
    func connect(_ device: PrinterDevice) async -> Result<Void, PrinterError> {
        guard let uuid = UUID(uuidString: device.address) else {
            return .failure(.connectionFailed("El identificador de esa impresora ya no es válido. Búscala otra vez."))
        }
        let manager = ensureCentral()
        if let failure = await waitForPower(manager) { return .failure(failure) }

        let peripheral = seen[uuid] ?? manager.retrievePeripherals(withIdentifiers: [uuid]).first
        guard let peripheral else {
            return .failure(.connectionFailed("Ya no se ve esa impresora. Enciéndela y vuelve a buscar."))
        }

        disconnectInternal(resetState: false)
        seen[uuid] = peripheral
        target = peripheral
        currentDevice = device
        peripheral.delegate = self
        state = .connecting(device)

        let connected = await withCheckedContinuation { (continuation: CheckedContinuation<Result<Void, PrinterError>, Never>) in
            connectWaiter = continuation
            manager.connect(peripheral, options: nil)
            armTimeout(Self.connectTimeout) { [weak self] in
                self?.finishConnect(.failure(.connectionFailed("La impresora no respondió a tiempo.")))
            }
        }
        if case .failure(let error) = connected {
            state = .failed(error)
            return .failure(error)
        }

        pendingServices = 0
        writeCharacteristic = nil
        let ready = await withCheckedContinuation { (continuation: CheckedContinuation<Result<Void, PrinterError>, Never>) in
            serviceWaiter = continuation
            peripheral.discoverServices(nil)
            armTimeout(Self.connectTimeout) { [weak self] in
                self?.finishServices(.failure(.serviceMissing))
            }
        }
        if case .failure(let error) = ready {
            manager.cancelPeripheralConnection(peripheral)
            state = .failed(error)
            return .failure(error)
        }

        let resolved = PrinterDevice(address: device.address, name: peripheral.name ?? device.name, saved: true)
        currentDevice = resolved
        state = .connected(resolved)
        return .success(())
    }

    func disconnect() {
        disconnectInternal(resetState: true)
    }

    @MainActor
    func printReceipt(_ doc: ReceiptDoc, paper: PaperWidth) async -> Result<Void, PrinterError> {
        await send(ReceiptLayout.render(doc, paper: paper))
    }

    @MainActor
    func printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?) async -> Result<Void, PrinterError> {
        await send(ReceiptLayout.renderTest(paper: paper, terminalName: terminalName, issuedAt: issuedAt))
    }

    // MARK: Envío

    @MainActor
    private func send(_ payload: Data) async -> Result<Void, PrinterError> {
        guard let peripheral = target,
              let characteristic = writeCharacteristic,
              peripheral.state == .connected else {
            return .failure(.notConnected)
        }
        let withResponse = characteristic.properties.contains(.write)
        let type: CBCharacteristicWriteType = withResponse ? .withResponse : .withoutResponse
        let maximum = peripheral.maximumWriteValueLength(for: type)
        let limit = max(min(Self.chunkSize, maximum), 20)

        var offset = 0
        while offset < payload.count {
            let end = min(offset + limit, payload.count)
            let chunk = payload.subdata(in: offset..<end)
            if withResponse {
                let result = await writeChunk(peripheral, characteristic, chunk)
                if case .failure = result { return result }
            } else {
                // Sin acuse no hay control de flujo: se pacea a mano para no
                // desbordar el buffer de la impresora y perder líneas.
                peripheral.writeValue(chunk, for: characteristic, type: .withoutResponse)
                try? await Task.sleep(nanoseconds: 20_000_000)
            }
            offset = end
        }
        return .success(())
    }

    @MainActor
    private func writeChunk(
        _ peripheral: CBPeripheral,
        _ characteristic: CBCharacteristic,
        _ chunk: Data
    ) async -> Result<Void, PrinterError> {
        await withCheckedContinuation { (continuation: CheckedContinuation<Result<Void, PrinterError>, Never>) in
            writeWaiter = continuation
            peripheral.writeValue(chunk, for: characteristic, type: .withResponse)
            armTimeout(Self.writeTimeout) { [weak self] in
                self?.finishWrite(.failure(.writeFailed("La impresora dejó de confirmar los datos.")))
            }
        }
    }

    // MARK: Infraestructura

    private func ensureCentral() -> CBCentralManager {
        if let central { return central }
        let manager = CBCentralManager(delegate: self, queue: nil)
        central = manager
        return manager
    }

    /// Espera a que el radio esté listo. Devuelve el error si no va a estarlo.
    @MainActor
    private func waitForPower(_ manager: CBCentralManager) async -> PrinterError? {
        if let failure = powerFailure(manager.state) { return failure }
        if manager.state == .poweredOn { return nil }
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            powerWaiters.append(continuation)
            armTimeout(Self.powerTimeout) { [weak self] in
                self?.releasePowerWaiters()
            }
        }
        if let failure = powerFailure(manager.state) { return failure }
        return manager.state == .poweredOn ? nil : .bluetoothOff
    }

    private func powerFailure(_ value: CBManagerState) -> PrinterError? {
        switch value {
        case .unauthorized: return .permissionDenied
        case .unsupported: return .notSupported
        case .poweredOff: return .bluetoothOff
        default: return nil
        }
    }

    private func releasePowerWaiters() {
        let waiters = powerWaiters
        powerWaiters.removeAll()
        for waiter in waiters { waiter.resume() }
    }

    private func finishConnect(_ result: Result<Void, PrinterError>) {
        guard let waiter = connectWaiter else { return }
        connectWaiter = nil
        waiter.resume(returning: result)
    }

    private func finishServices(_ result: Result<Void, PrinterError>) {
        guard let waiter = serviceWaiter else { return }
        serviceWaiter = nil
        waiter.resume(returning: result)
    }

    private func finishWrite(_ result: Result<Void, PrinterError>) {
        guard let waiter = writeWaiter else { return }
        writeWaiter = nil
        waiter.resume(returning: result)
    }

    /// Corta la espera si CoreBluetooth no contesta. Las funciones `finish…` son
    /// idempotentes, así que un vencimiento tardío no reanuda dos veces.
    private func armTimeout(_ nanoseconds: UInt64, _ action: @escaping () -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + .nanoseconds(Int(nanoseconds))) {
            action()
        }
    }

    private func disconnectInternal(resetState: Bool) {
        finishWrite(.failure(.notConnected))
        if let peripheral = target {
            peripheral.delegate = nil
            central?.cancelPeripheralConnection(peripheral)
        }
        target = nil
        writeCharacteristic = nil
        if resetState {
            currentDevice = nil
            state = .idle
        }
    }

    /// Primera característica que sirva para mandar bytes. Se prefiere la que
    /// acepta escritura con respuesta: es la única que confirma que la impresora
    /// recibió el trozo.
    private func pickWritable(_ characteristics: [CBCharacteristic]) -> CBCharacteristic? {
        characteristics.first { $0.properties.contains(.write) }
            ?? characteristics.first { $0.properties.contains(.writeWithoutResponse) }
    }
}

// MARK: - CBCentralManagerDelegate

extension BluetoothPrinter: CBCentralManagerDelegate {

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        releasePowerWaiters()
        if central.state != .poweredOn {
            finishConnect(.failure(powerFailure(central.state) ?? .bluetoothOff))
            finishServices(.failure(powerFailure(central.state) ?? .bluetoothOff))
            finishWrite(.failure(.notConnected))
            target = nil
            writeCharacteristic = nil
            currentDevice = nil
            state = powerFailure(central.state).map { PrinterState.failed($0) } ?? .idle
        }
    }

    func centralManager(
        _ central: CBCentralManager,
        didDiscover peripheral: CBPeripheral,
        advertisementData: [String: Any],
        rssi RSSI: NSNumber
    ) {
        seen[peripheral.identifier] = peripheral
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard peripheral.identifier == target?.identifier else { return }
        finishConnect(.success(()))
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        guard peripheral.identifier == target?.identifier else { return }
        finishConnect(.failure(.connectionFailed(error?.localizedDescription)))
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        guard peripheral.identifier == target?.identifier else { return }
        finishConnect(.failure(.connectionFailed(error?.localizedDescription)))
        finishServices(.failure(.connectionFailed(error?.localizedDescription)))
        finishWrite(.failure(.writeFailed(error?.localizedDescription)))
        target = nil
        writeCharacteristic = nil
        if error != nil {
            state = .failed(.connectionFailed(error?.localizedDescription))
        } else if state.isConnected {
            state = .idle
        }
    }
}

// MARK: - CBPeripheralDelegate

extension BluetoothPrinter: CBPeripheralDelegate {

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard peripheral.identifier == target?.identifier else { return }
        if let error {
            finishServices(.failure(.connectionFailed(error.localizedDescription)))
            return
        }
        let services = peripheral.services ?? []
        guard !services.isEmpty else {
            finishServices(.failure(.serviceMissing))
            return
        }
        pendingServices = services.count
        for service in services {
            peripheral.discoverCharacteristics(nil, for: service)
        }
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard peripheral.identifier == target?.identifier else { return }
        pendingServices = max(pendingServices - 1, 0)
        if writeCharacteristic == nil, let candidate = pickWritable(service.characteristics ?? []) {
            writeCharacteristic = candidate
            finishServices(.success(()))
            return
        }
        if pendingServices == 0 && writeCharacteristic == nil {
            finishServices(.failure(.serviceMissing))
        }
    }

    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral.identifier == target?.identifier else { return }
        if let error {
            finishWrite(.failure(.writeFailed(error.localizedDescription)))
        } else {
            finishWrite(.success(()))
        }
    }
}
