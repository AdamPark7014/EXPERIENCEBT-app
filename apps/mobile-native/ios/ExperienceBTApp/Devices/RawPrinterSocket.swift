import Foundation
import Network

/// Dirección guardada de una impresora de red: `tcp://192.168.1.50:9100`. Las Bluetooth guardan su UUID.
struct NetworkAddress: Equatable, Sendable, CustomStringConvertible {
    static let defaultPort = 9100
    private static let scheme = "tcp://"

    let host: String
    var port = NetworkAddress.defaultPort

    var description: String { "\(Self.scheme)\(host):\(port)" }

    init(host: String, port: Int = NetworkAddress.defaultPort) {
        self.host = host
        self.port = port
    }

    init?(_ address: String) {
        guard address.hasPrefix(Self.scheme),
              let colon = address.lastIndex(of: ":"),
              let port = Int(address[address.index(after: colon)...]) else { return nil }
        self.init(host: String(address[..<colon].dropFirst(Self.scheme.count)), port: port)
    }

    /// Solo direcciones de la red local: el servidor rechaza cualquier otra.
    static func isLocalIp(_ value: String) -> Bool {
        let parts = value.split(separator: ".", omittingEmptySubsequences: false).map { Int($0) ?? -1 }
        guard parts.count == 4, parts.allSatisfy({ (0...255).contains($0) }) else { return false }
        return parts[0] == 10
            || (parts[0] == 172 && (16...31).contains(parts[1]))
            || (parts[0] == 192 && parts[1] == 168)
            || (parts[0] == 169 && parts[1] == 254)
    }
}

/// Espera una respuesta o el límite de tiempo, lo que llegue primero, y contesta una sola vez.
private final class OneShot<Value: Sendable>: @unchecked Sendable {
    private let lock = NSLock()
    private var continuation: CheckedContinuation<Value, Never>?

    init(_ continuation: CheckedContinuation<Value, Never>) {
        self.continuation = continuation
    }

    func finish(_ value: Value) {
        lock.lock()
        let waiting = continuation
        continuation = nil
        lock.unlock()
        waiting?.resume(returning: value)
    }
}

/// Entrega bytes a una impresora por el puerto 9100, el que usan casi todas las térmicas de red.
///
/// Una conexión por trabajo, que se cierra al terminar: muchas atienden a un solo equipo a la vez, y dejarla
/// abierta le quitaría la impresora a la otra ventanilla. Espejo de `RawPrinterSocket.kt`.
final class RawPrinterSocket: @unchecked Sendable {

    private static let queue = DispatchQueue(label: "mx.experiencebt.impresora")

    private let connection: NWConnection

    private init(_ address: NetworkAddress) {
        let parameters = NWParameters.tcp
        // Por la red local aunque ese Wi-Fi no tenga internet y el teléfono esté usando sus datos.
        parameters.prohibitedInterfaceTypes = [.cellular]
        connection = NWConnection(
            host: NWEndpoint.Host(address.host),
            port: NWEndpoint.Port(rawValue: UInt16(clamping: address.port)) ?? 9100,
            using: parameters
        )
    }

    /// Solo pregunta si alguien atiende ahí: es lo que usa la búsqueda.
    static func answers(_ address: NetworkAddress, seconds: Double) async -> Bool {
        let socket = RawPrinterSocket(address)
        defer { socket.connection.cancel() }
        return await socket.open(seconds: seconds)
    }

    /// Confirma que contesta y, si habla ESC/POS, que tiene papel y la tapa cerrada.
    static func check(_ address: NetworkAddress, escPos: Bool) async -> Result<Void, PrinterError> {
        let socket = RawPrinterSocket(address)
        defer { socket.connection.cancel() }
        guard await socket.open(seconds: 4) else { return .failure(.unreachable) }
        guard escPos else { return .success(()) }
        return await socket.ready().map { _ in () }
    }

    static func print(_ address: NetworkAddress, _ data: Data, escPos: Bool) async -> Result<Void, PrinterError> {
        let socket = RawPrinterSocket(address)
        defer { socket.connection.cancel() }
        guard await socket.open(seconds: 4) else { return .failure(.unreachable) }

        var reportsStatus = false
        if escPos {
            switch await socket.ready() {
            case .success(let reports): reportsStatus = reports
            case .failure(let error): return .failure(error)
            }
        }
        // GS r 1: se contesta en su turno, cuando ya salió todo lo anterior.
        let job = reportsStatus ? data + Data([0x1D, 0x72, 1]) : data
        guard await socket.send(job, seconds: 30) else { return .failure(.cutMidJob) }
        if reportsStatus, let paper = await socket.readByte(seconds: 4), paper & 0x0C != 0 {
            return .failure(.paperOutMidJob)
        }
        // Cerrar de golpe con datos en camino puede cortar el final del boleto.
        await socket.finish()
        return .success(())
    }

    // MARK: Estado

    /// `true` si la impresora informa su estado; muchas baratas no contestan y se imprime igual.
    private func ready() async -> Result<Bool, PrinterError> {
        guard let offline = await query(2) else { return .success(false) }
        if offline & 0x04 != 0 { return .failure(.coverOpen) }
        let paper = await query(4)
        if offline & 0x20 != 0 || (paper ?? 0) & 0x60 != 0 { return .failure(.paperOut) }
        return .success(true)
    }

    /// DLE EOT n: estado en tiempo real. Los bits fijos descartan una respuesta que no lo sea.
    private func query(_ n: UInt8) async -> UInt8? {
        guard await send(Data([0x10, 0x04, n]), seconds: 2),
              let status = await readByte(seconds: 0.7),
              status & 0x93 == 0x12 else { return nil }
        return status
    }

    // MARK: Conexión

    private func open(seconds: Double) async -> Bool {
        await wait(seconds, otherwise: false) { [connection] done in
            connection.stateUpdateHandler = { state in
                switch state {
                case .ready: done(true)
                case .failed, .cancelled: done(false)
                // `.waiting`: puede ser el aviso de permiso de red local; decide el límite de tiempo.
                default: break
                }
            }
            connection.start(queue: Self.queue)
        }
    }

    private func send(_ data: Data, seconds: Double) async -> Bool {
        await wait(seconds, otherwise: false) { [connection] done in
            connection.send(content: data, completion: .contentProcessed { done($0 == nil) })
        }
    }

    private func readByte(seconds: Double) async -> UInt8? {
        await wait(seconds, otherwise: nil) { [connection] done in
            connection.receive(minimumIncompleteLength: 1, maximumLength: 1) { data, _, _, _ in done(data?.first) }
        }
    }

    private func finish() async {
        _ = await wait(2, otherwise: false) { [connection] done in
            connection.send(
                content: nil,
                contentContext: .finalMessage,
                isComplete: true,
                completion: .contentProcessed { done($0 == nil) }
            )
        }
        _ = await readByte(seconds: 0.5)
    }

    private func wait<Value: Sendable>(
        _ seconds: Double,
        otherwise fallback: Value,
        _ start: (@escaping @Sendable (Value) -> Void) -> Void
    ) async -> Value {
        await withCheckedContinuation { continuation in
            let shot = OneShot(continuation)
            start { shot.finish($0) }
            Self.queue.asyncAfter(deadline: .now() + seconds) { shot.finish(fallback) }
        }
    }
}
