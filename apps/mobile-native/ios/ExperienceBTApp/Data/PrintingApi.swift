import Foundation

/// Impresoras térmicas de red. El servidor arma los comandos; el teléfono los entrega por el Wi-Fi.
/// Espejo de `PrintingApi.kt`.
enum PrintingApi {

    static func profiles() async throws -> [PrinterProfile] {
        try ApiClient.decode(await ApiClient.shared.get("taquilla/printing/profiles"))
    }

    static func printers(organizationId: String?) async throws -> [SharedPrinter] {
        try ApiClient.decode(
            await ApiClient.shared.get("taquilla/printing/printers", query: ["organizationId": organizationId])
        )
    }

    static func savePrinter(_ body: SavePrinterRequest) async throws -> SharedPrinter {
        try ApiClient.decode(await ApiClient.shared.post("taquilla/printing/printers", body: body))
    }

    static func renderTest(_ body: RenderTestRequest) async throws -> RenderedPrint {
        try ApiClient.decode(await ApiClient.shared.post("taquilla/printing/render/test", body: body))
    }

    static func renderTickets(_ body: RenderTicketsRequest) async throws -> RenderedPrint {
        try ApiClient.decode(await ApiClient.shared.post("taquilla/printing/render/tickets", body: body))
    }

    static func confirm(_ body: ConfirmPrintRequest) async throws {
        _ = try await ApiClient.shared.post("taquilla/printing/confirm", body: body)
    }
}
