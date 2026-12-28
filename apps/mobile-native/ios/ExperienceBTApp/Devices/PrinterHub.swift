import Combine
import Foundation

/// La impresora del equipo, sea Bluetooth o de red: manda a cada una con su canal según su dirección.
/// Solo una está en uso a la vez. Espejo de `PrinterHub.kt`.
final class PrinterHub: ObservableObject, DeviceManager {

    static let shared = PrinterHub()

    @Published private(set) var state: PrinterState = .idle

    private let bluetooth = BluetoothPrinter.shared
    private let network = NetworkPrinter.shared
    private var usesNetwork = false
    private var cancellables: Set<AnyCancellable> = []

    private var active: DeviceManager { usesNetwork ? network : bluetooth }
    var devices: [PrinterDevice] { active.devices }

    private init() {
        bluetooth.$state.sink { [weak self] value in
            if self?.usesNetwork == false { self?.state = value }
        }.store(in: &cancellables)
        network.$state.sink { [weak self] value in
            if self?.usesNetwork == true { self?.state = value }
        }.store(in: &cancellables)
    }

    func connectedDevice() -> PrinterDevice? { active.connectedDevice() }

    @MainActor
    func discover(saved: PrinterDevice?) async -> Result<[PrinterDevice], PrinterError> {
        await active.discover(saved: saved)
    }

    @MainActor
    func connect(_ device: PrinterDevice) async -> Result<Void, PrinterError> {
        if usesNetwork != device.isNetwork {
            active.disconnect()
            usesNetwork = device.isNetwork
        }
        return await active.connect(device)
    }

    func disconnect() { active.disconnect() }

    @MainActor
    func print(_ data: Data) async -> Result<Void, PrinterError> { await active.print(data) }

    @MainActor
    func printReceipt(_ doc: ReceiptDoc, paper: PaperWidth) async -> Result<Void, PrinterError> {
        await active.printReceipt(doc, paper: paper)
    }

    @MainActor
    func printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?) async -> Result<Void, PrinterError> {
        await active.printTest(paper: paper, terminalName: terminalName, issuedAt: issuedAt)
    }
}
