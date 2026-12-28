import Foundation

/// Tipo de impresora (`GET taquilla/printing/profiles`): qué lenguaje habla y qué papel usa.
/// Espejo de `Printing.kt`.
struct PrinterProfile: Codable, Equatable, Hashable, Identifiable, Sendable {
    let id: String
    let name: String
    let language: String
    let paperMm: Int
    let columns: Int

    /// Lo único que el teléfono sabe armar solo cuando el servidor no contesta.
    var isEscPos: Bool { language == "escpos" }

    /// Los dos genéricos, para configurar una impresora aunque no haya internet.
    static let basicos = [
        PrinterProfile(id: "escpos-80", name: "Térmica de 80 mm (la más común)", language: "escpos", paperMm: 80, columns: 42),
        PrinterProfile(id: "escpos-58", name: "Térmica de 58 mm", language: "escpos", paperMm: 58, columns: 32)
    ]
}

/// Impresora de red que otro equipo de la organización ya dio de alta.
struct SharedPrinter: Decodable, Sendable {
    let id: String
    let name: String
    let host: String
    let port: Int
    let profileId: String
}

struct SavePrinterRequest: Encodable, Sendable {
    let organizationId: String?
    let name: String
    let host: String
    let port: Int
    let profileId: String
}

struct RenderTestRequest: Encodable, Sendable {
    let organizationId: String?
    let printerId: String?
    let profileId: String
}

struct RenderTicketsRequest: Encodable, Sendable {
    let orderId: String
    let printerId: String?
    let profileId: String
    let withReceipt: Bool
}

struct ConfirmPrintRequest: Encodable, Sendable {
    let orderId: String
    let printerId: String?
}

/// Lo que hay que mandarle a la impresora. `JSONDecoder` ya convierte el base64 a `Data`.
struct RenderedPrint: Decodable, Sendable {
    let data: Data
}
