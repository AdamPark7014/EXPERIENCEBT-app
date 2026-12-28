import Foundation

/// Impresora térmica por la red local (Wi-Fi o cable).
///
/// «Conectada» aquí es «contestó la última vez»: cada impresión abre y cierra su propia conexión
/// (ver `RawPrinterSocket`). Espejo de `NetworkPrinter.kt`.
final class NetworkPrinter: ObservableObject, DeviceManager {

    static let shared = NetworkPrinter()

    @Published private(set) var state: PrinterState = .idle
    @Published private(set) var devices: [PrinterDevice] = []

    private var current: PrinterDevice?

    private static let scanParallel = 48

    private init() {}

    func connectedDevice() -> PrinterDevice? { current }

    /// Pregunta a cada dirección de la red si atiende el puerto 9100. Tarda unos cinco segundos.
    @MainActor
    func discover(saved: PrinterDevice?) async -> Result<[PrinterDevice], PrinterError> {
        guard let own = Self.localIp(), let dot = own.lastIndex(of: ".") else { return .failure(.wifiOff) }
        let hosts = (1...254).map { "\(own[..<dot]).\($0)" }.filter { $0 != own }

        let found = await withTaskGroup(of: String?.self) { group -> Set<String> in
            var pending = hosts.makeIterator()
            func scanNext() {
                guard let host = pending.next() else { return }
                group.addTask {
                    await RawPrinterSocket.answers(NetworkAddress(host: host), seconds: 0.8) ? host : nil
                }
            }
            for _ in 0..<Self.scanParallel { scanNext() }
            var answered: Set<String> = []
            while let host = await group.next() {
                if let host { answered.insert(host) }
                scanNext()
            }
            return answered
        }
        devices = hosts.filter(found.contains).map { host in
            let address = NetworkAddress(host: host).description
            return PrinterDevice(address: address, name: "Impresora \(host)", saved: saved?.address == address)
        }
        return devices.isEmpty ? .failure(.noNetworkDevices) : .success(devices)
    }

    @MainActor
    func connect(_ device: PrinterDevice) async -> Result<Void, PrinterError> {
        state = .connecting(device)
        guard let address = NetworkAddress(device.address) else { return settle(device, .failure(.unreachable)) }
        return settle(device, await RawPrinterSocket.check(address, escPos: device.isEscPos))
    }

    func disconnect() {
        current = nil
        state = .idle
    }

    @MainActor
    func print(_ data: Data) async -> Result<Void, PrinterError> {
        guard let device = current, let address = NetworkAddress(device.address) else { return .failure(.notConnected) }
        return settle(device, await RawPrinterSocket.print(address, data, escPos: device.isEscPos))
    }

    /// Manda el papel de la impresora, no el que esté elegido para la Bluetooth.
    @MainActor
    func printReceipt(_ doc: ReceiptDoc, paper: PaperWidth) async -> Result<Void, PrinterError> {
        let width = PaperWidth.of(current?.profile?.paperMm ?? paper.millimeters)
        return await print(ReceiptLayout.render(doc, paper: width, columns: current?.profile?.columns))
    }

    @MainActor
    func printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?) async -> Result<Void, PrinterError> {
        let width = PaperWidth.of(current?.profile?.paperMm ?? paper.millimeters)
        return await print(ReceiptLayout.renderTest(
            paper: width,
            terminalName: terminalName,
            issuedAt: issuedAt,
            columns: current?.profile?.columns
        ))
    }

    @MainActor
    private func settle(_ device: PrinterDevice, _ result: Result<Void, PrinterError>) -> Result<Void, PrinterError> {
        switch result {
        case .success:
            var ready = device
            ready.saved = true
            current = ready
            state = .connected(ready)
        case .failure(let error):
            current = nil
            state = .failed(error)
        }
        return result
    }

    /// La dirección de este equipo en el Wi-Fi o por cable (`en0`, `en1`…); los datos celulares son `pdp_ip`.
    private static func localIp() -> String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0, let first = list else { return nil }
        defer { freeifaddrs(list) }
        for item in sequence(first: first, next: { $0.pointee.ifa_next }) {
            guard let address = item.pointee.ifa_addr, address.pointee.sa_family == UInt8(AF_INET),
                  String(cString: item.pointee.ifa_name).hasPrefix("en") else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let size = socklen_t(address.pointee.sa_len)
            guard getnameinfo(address, size, &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
            let ip = String(cString: host)
            if NetworkAddress.isLocalIp(ip) { return ip }
        }
        return nil
    }
}
