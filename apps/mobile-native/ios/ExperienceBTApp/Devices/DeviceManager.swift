import Foundation

/// Una impresora vista por el sistema.
///
/// `address` es el identificador que el sistema le da al periférico: en iOS es
/// el UUID que asigna CoreBluetooth, no la MAC —Apple no la expone—, y es
/// estable para un mismo iPhone y una misma impresora, que es justo lo que hace
/// falta para reconectar sola. `saved` distingue la que este equipo ya recuerda
/// de la que se acaba de ver.
struct PrinterDevice: Identifiable, Equatable, Hashable, Sendable {
    let address: String
    let name: String
    var saved: Bool
    /// Solo en las de red: qué tipo de impresora es.
    var profile: PrinterProfile?
    /// Identificador en el servidor, si se comparte con los demás equipos.
    var serverId: String?

    var id: String { address }
    var isNetwork: Bool { NetworkAddress(address) != nil }
    var isEscPos: Bool { profile?.isEscPos ?? true }
}

/// Estado del enlace con la impresora. La interfaz lo pinta tal cual.
enum PrinterState: Equatable, Sendable {
    case idle
    case scanning
    case connecting(PrinterDevice)
    case connected(PrinterDevice)
    case failed(PrinterError)

    var device: PrinterDevice? {
        switch self {
        case .connecting(let device), .connected(let device): return device
        default: return nil
        }
    }

    var isConnected: Bool {
        if case .connected = self { return true }
        return false
    }
}

/// Errores tipados: la pantalla decide qué ofrecer según el caso (encender el
/// Bluetooth, dar permiso, reintentar), no adivina leyendo un texto.
enum PrinterError: Error, Equatable, Sendable {
    case notSupported
    case bluetoothOff
    case permissionDenied
    case noDevices
    case notConnected
    case serviceMissing
    case connectionFailed(String?)
    case writeFailed(String?)
    case wifiOff
    case noNetworkDevices
    case unreachable
    case coverOpen
    case paperOut
    case paperOutMidJob
    case cutMidJob

    var message: String {
        switch self {
        case .notSupported:
            return "Este dispositivo no tiene Bluetooth disponible."
        case .bluetoothOff:
            return "El Bluetooth está apagado. Enciéndelo para imprimir."
        case .permissionDenied:
            return "Falta el permiso de Bluetooth. Actívalo en Ajustes › ExperienceBT."
        case .noDevices:
            return "No se encontró ninguna impresora cerca. Enciéndela y acércala al equipo."
        case .notConnected:
            return "No hay impresora conectada."
        case .serviceMissing:
            return "La impresora se conectó pero no expone un canal de escritura compatible. Revisa que sea una térmica ESC/POS por Bluetooth de baja energía."
        case .connectionFailed(let detail):
            return detail ?? "No se pudo conectar con la impresora."
        case .writeFailed(let detail):
            return detail ?? "Se perdió la conexión mientras se imprimía."
        case .wifiOff:
            return "Conéctate al mismo Wi-Fi que la impresora."
        case .noNetworkDevices:
            return "No se encontró ninguna impresora en este Wi-Fi. Si acabas de dar el permiso de red local, busca otra vez; si no, revisa que esté encendida o escribe su dirección."
        case .unreachable:
            return "La impresora no contesta. Revisa que esté encendida, en este mismo Wi-Fi, y que Ajustes › Privacidad › Red local esté activo para esta app."
        case .coverOpen:
            return "La impresora tiene la tapa abierta."
        case .paperOut:
            return "La impresora no tiene papel."
        case .paperOutMidJob:
            return "Se acabó el papel. Revisa qué boletos salieron antes de repetir."
        case .cutMidJob:
            return "Se cortó la conexión con la impresora. Revisa qué boletos salieron antes de repetir."
        }
    }
}

/// Capa de dispositivos, separada de la interfaz a propósito: la pantalla no
/// sabe si detrás hay Bluetooth o red, solo pide descubrir, conectar e imprimir.
/// El día que entre una impresora USB, se implementa esto y nada más.
/// Espejo de `DeviceManager.kt`.
///
/// Frente a Android falta `pair`: en iOS no existe un emparejado previo que la
/// app pueda disparar. El sistema negocia el vínculo —y pide el PIN si la
/// impresora lo exige— durante la propia conexión, así que aquí conectar y
/// emparejar son el mismo gesto y la interfaz no ofrece un botón que no haría
/// nada.
protocol DeviceManager: AnyObject {
    var state: PrinterState { get }
    var devices: [PrinterDevice] { get }

    /// Impresora conectada ahora mismo, si la hay.
    func connectedDevice() -> PrinterDevice?

    /// La guardada primero; luego las que se vean cerca.
    ///
    /// Las cuatro operaciones largas van atadas al hilo principal: CoreBluetooth
    /// entrega ahí sus devoluciones y ahí vive el estado que la pantalla observa.
    @MainActor
    func discover(saved: PrinterDevice?) async -> Result<[PrinterDevice], PrinterError>

    @MainActor
    func connect(_ device: PrinterDevice) async -> Result<Void, PrinterError>

    func disconnect()

    /// Comandos ya armados en el lenguaje de la impresora.
    @MainActor
    func print(_ data: Data) async -> Result<Void, PrinterError>

    @MainActor
    func printReceipt(_ doc: ReceiptDoc, paper: PaperWidth) async -> Result<Void, PrinterError>

    @MainActor
    func printTest(paper: PaperWidth, terminalName: String?, issuedAt: String?) async -> Result<Void, PrinterError>
}
