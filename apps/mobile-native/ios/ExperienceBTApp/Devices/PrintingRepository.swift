import Foundation

/// Qué contestó el servidor cuando se le pidió un trabajo de impresión.
enum PrintJob: Sendable {
    case ready(Data)
    /// Dijo que no, con su motivo (compra cancelada, sin permiso): no se imprime por otro lado.
    case rejected(String)
    /// Sin internet, lento o sin esta función todavía: el teléfono arma el recibo si puede.
    case unavailable
}

/// Espejo de `PrintingRepository.kt`.
struct PrintingRepository: Sendable {

    /// Con fila esperando, más vale el recibo armado aquí que un boleto perfecto en medio minuto.
    private static let limit: UInt64 = 8_000_000_000

    func profiles() async -> [PrinterProfile] {
        guard let list = try? await limited({ try await PrintingApi.profiles() }), !list.isEmpty else {
            return PrinterProfile.basicos
        }
        return list
    }

    /// Las que ya dio de alta otro equipo. Vacía si el servidor no contesta: se puede buscar o escribir.
    func shared(organizationId: String?, profiles: [PrinterProfile]) async -> [PrinterDevice] {
        let list = (try? await limited { try await PrintingApi.printers(organizationId: organizationId) }) ?? []
        return list.compactMap { printer in
            guard let profile = profiles.first(where: { $0.id == printer.profileId }) else { return nil }
            return PrinterDevice(
                address: NetworkAddress(host: printer.host, port: printer.port).description,
                name: printer.name,
                saved: true,
                profile: profile,
                serverId: printer.id
            )
        }
    }

    /// Comparte la impresora con los demás equipos; sin internet se queda solo en este.
    func share(organizationId: String?, device: PrinterDevice) async -> PrinterDevice {
        guard let address = NetworkAddress(device.address), let profile = device.profile else { return device }
        let body = SavePrinterRequest(
            organizationId: organizationId,
            name: device.name,
            host: address.host,
            port: address.port,
            profileId: profile.id
        )
        var shared = device
        shared.serverId = (try? await limited { try await PrintingApi.savePrinter(body) })?.id
        return shared
    }

    func test(organizationId: String?, device: PrinterDevice) async -> PrintJob {
        guard let profile = device.profile else { return .unavailable }
        let body = RenderTestRequest(organizationId: organizationId, printerId: device.serverId, profileId: profile.id)
        return await job { try await PrintingApi.renderTest(body) }
    }

    func tickets(orderId: String, device: PrinterDevice, withReceipt: Bool) async -> PrintJob {
        guard let profile = device.profile else { return .unavailable }
        let body = RenderTicketsRequest(
            orderId: orderId,
            printerId: device.serverId,
            profileId: profile.id,
            withReceipt: withReceipt
        )
        return await job { try await PrintingApi.renderTickets(body) }
    }

    func confirm(orderId: String, device: PrinterDevice) async {
        try? await PrintingApi.confirm(ConfirmPrintRequest(orderId: orderId, printerId: device.serverId))
    }

    private func job(_ call: @escaping @Sendable () async throws -> RenderedPrint) async -> PrintJob {
        do {
            return .ready(try await limited(call).data)
        } catch {
            guard let code = (error as? ApiError)?.httpCode, [400, 401, 403].contains(code) else { return .unavailable }
            return .rejected(error.toUserMessage())
        }
    }

    private func limited<Value: Sendable>(_ call: @escaping @Sendable () async throws -> Value) async throws -> Value {
        try await withThrowingTaskGroup(of: Value.self) { group in
            group.addTask { try await call() }
            group.addTask {
                try await Task.sleep(nanoseconds: Self.limit)
                throw CancellationError()
            }
            defer { group.cancelAll() }
            guard let value = try await group.next() else { throw CancellationError() }
            return value
        }
    }
}
