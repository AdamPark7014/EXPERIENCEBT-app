import Foundation

/// Formato de fechas, dinero y estados. Espejo de `Format.kt`.
///
/// Todo en es-MX y en hora de Ciudad de México: la app se opera en la puerta de
/// un recinto mexicano, y una función que empieza "20:00" no puede pintarse en
/// la zona del teléfono de quien lo mira.
enum EbtFormat {

    static let locale = Locale(identifier: "es_MX")
    static let timeZone = TimeZone(identifier: "America/Mexico_City") ?? .current

    private static func formatter(_ pattern: String) -> DateFormatter {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = timeZone
        formatter.dateFormat = pattern
        return formatter
    }

    private static let eventDateFormatter = formatter("EEE d MMM · HH:mm")
    private static let dayFormatter = formatter("d MMM yyyy")
    private static let timeFormatter = formatter("HH:mm")

    private static let isoFractional: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private static let isoPlain: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter
    }()

    /// La API manda a veces `2026-09-09T20:00:00` sin zona; se interpreta como
    /// hora local del recinto, que es lo que el organizador escribió.
    private static let naiveFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
        return formatter
    }()

    private static let dateOnlyFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    // MARK: Fechas

    static func parseDate(_ iso: String?) -> Date? {
        guard let iso else { return nil }
        let clean = iso.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty { return nil }
        return isoFractional.date(from: clean)
            ?? isoPlain.date(from: clean)
            ?? naiveFormatter.date(from: clean)
            ?? dateOnlyFormatter.date(from: clean)
    }

    /// "Mié 9 sep · 20:00"
    static func eventDate(_ iso: String?) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return capitalizedFirst(eventDateFormatter.string(from: date))
    }

    /// "9 sep 2026"
    static func day(_ iso: String?) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return dayFormatter.string(from: date)
    }

    /// "20:00"
    static func time(_ iso: String?) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return timeFormatter.string(from: date)
    }

    static func time(_ date: Date) -> String {
        timeFormatter.string(from: date)
    }

    private static func capitalizedFirst(_ text: String) -> String {
        guard let first = text.first else { return text }
        return String(first).uppercased() + text.dropFirst()
    }

    // MARK: Numeros

    static func money(_ amount: Double?, currency: String? = "MXN") -> String {
        guard let amount else { return "—" }
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.locale = locale
        let code = currency?.trimmingCharacters(in: .whitespacesAndNewlines)
        formatter.currencyCode = (code?.isEmpty == false) ? code : "MXN"
        return formatter.string(from: NSNumber(value: amount)) ?? "—"
    }

    static func int(_ value: Int?) -> String {
        guard let value else { return "—" }
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.locale = locale
        return formatter.string(from: NSNumber(value: value)) ?? String(value)
    }

    /// Recibe una razon (0.42), devuelve "42 %".
    static func percent(_ ratio: Double?) -> String {
        guard let ratio, ratio.isFinite else { return "—" }
        return String(format: "%.0f %%", ratio * 100)
    }

    // MARK: Estados

    static func statusTone(_ status: String?) -> EbtTone {
        switch normalized(status) {
        case "PUBLISHED", "ON_SALE", "LIVE", "ACTIVE", "SOLD", "COMPLETED", "PAID":
            return .success
        case "DRAFT", "SCHEDULED", "PENDING", "HOLD":
            return .info
        case "PAUSED", "SOLD_OUT", "PARTIAL":
            return .warning
        case "CANCELLED", "CANCELED", "REFUNDED", "FAILED", "VOID":
            return .danger
        default:
            return .neutral
        }
    }

    static func statusLabel(_ status: String?) -> String {
        let raw = normalized(status)
        if raw.isEmpty { return "—" }
        switch raw {
        case "PUBLISHED": return "Publicado"
        case "ON_SALE": return "En venta"
        case "DRAFT": return "Borrador"
        case "SCHEDULED": return "Programado"
        case "SOLD_OUT": return "Agotado"
        case "CANCELLED", "CANCELED": return "Cancelado"
        case "COMPLETED": return "Completada"
        case "PAUSED": return "Pausado"
        case "PAID": return "Pagada"
        case "PENDING": return "Pendiente"
        case "REFUNDED": return "Reembolsada"
        case "FAILED": return "Fallida"
        case "VOID": return "Anulada"
        case "PARTIALLY_REFUNDED": return "Reembolso parcial"
        case "PROCESSING": return "En proceso"
        case "DISPUTED", "DISPUTE": return "En disputa"
        case "AVAILABLE": return "Disponible"
        case "HELD": return "Apartado"
        case "SOLD": return "Vendido"
        case "USED": return "Usado"
        case "TRANSFERRED": return "Transferido"
        case "RESOLD": return "Revendido"
        case "EXPIRED": return "Vencido"
        case "ACTIVE": return "Activo"
        case "RELEASED": return "Liberado"
        case "CONVERTED": return "Convertido"
        default:
            // Un estado que la API añada después no puede salir en bruto ni
            // desaparecer: se enseña legible hasta que alguien lo traduzca.
            return capitalizedFirst(raw.lowercased().replacingOccurrences(of: "_", with: " "))
        }
    }

    /// Estado de un EVENTO: comparte códigos con las órdenes, pero no las palabras.
    static func eventStatusLabel(_ status: String?) -> String {
        switch normalized(status) {
        case "LIVE": return "A la venta"
        case "COMPLETED": return "Terminado"
        case "RESCHEDULED": return "Reprogramado"
        default: return statusLabel(status)
        }
    }

    static func roleName(_ role: String?) -> String {
        let raw = normalized(role)
        switch raw {
        case "": return "—"
        case "SUPER_ADMIN": return "Operación de plataforma"
        case "ADMIN": return "Administración"
        case "VENUE_MANAGER": return "Gerencia"
        case "PROMOTER": return "Organizador"
        case "TAQUILLA": return "Taquilla"
        case "SCANNER": return "Control de acceso"
        case "CUSTOMER": return "Cliente"
        case "ARTIST": return "Artista"
        default: return capitalizedFirst(raw.lowercased().replacingOccurrences(of: "_", with: " "))
        }
    }

    private static func normalized(_ status: String?) -> String {
        (status ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    }
}
