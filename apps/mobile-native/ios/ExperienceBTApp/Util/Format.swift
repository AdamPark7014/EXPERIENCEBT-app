import Foundation

/// Formato de fechas, dinero y estados. Espejo de `Format.kt`.
///
/// Todo en es-MX y en hora de Ciudad de México: la app se opera en la puerta de
/// un recinto mexicano, y una función que empieza "20:00" no puede pintarse en
/// la zona del teléfono de quien lo mira.
enum EbtFormat {

    static let locale = Locale(identifier: "es_MX")
    static let timeZone = TimeZone(identifier: "America/Mexico_City") ?? .current

    /// La zona del evento (`timezone`); vacía o desconocida, centro de México.
    static func huso(_ id: String?) -> TimeZone { id.flatMap { TimeZone(identifier: $0) } ?? timeZone }

    private static func formatter(_ pattern: String, _ zona: TimeZone = timeZone) -> DateFormatter {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = zona
        formatter.dateFormat = pattern
        return formatter
    }

    private static let eventDateFormatter = formatter("EEE d MMM · HH:mm")
    private static let dayFormatter = formatter("d MMM yyyy")
    private static let dayShortFormatter = formatter("d MMM")
    private static let timeFormatter = formatter("HH:mm")

    /// Los de otras ciudades se guardan por patrón y zona: crearlos en cada renglón traba la lista.
    private static let deOtraZona = NSCache<NSString, DateFormatter>()
    private static func enZona(_ base: DateFormatter, _ id: String?) -> DateFormatter {
        let zona = huso(id)
        guard zona != timeZone, let patron = base.dateFormat else { return base }
        let clave = "\(patron)|\(zona.identifier)" as NSString
        if let hecho = deOtraZona.object(forKey: clave) { return hecho }
        let nuevo = formatter(patron, zona)
        deOtraZona.setObject(nuevo, forKey: clave)
        return nuevo
    }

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
    static func eventDate(_ iso: String?, en zona: String? = nil) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return capitalizedFirst(enZona(eventDateFormatter, zona).string(from: date))
    }

    /// Días de calendario que faltan, en hora de México: mañana a primera hora es 1.
    static func diasHasta(_ fecha: Date, desde ahora: Date = Date(), en zona: String? = nil) -> Int {
        var calendario = Self.calendario
        calendario.timeZone = huso(zona)
        return calendario.dateComponents([.day], from: calendario.startOfDay(for: ahora), to: calendario.startOfDay(for: fecha)).day ?? 0
    }

    static let calendario: Calendar = {
        var calendario = Calendar(identifier: .gregorian)
        calendario.timeZone = timeZone
        calendario.locale = locale
        return calendario
    }()

    private static let fechaLargaFormatter = formatter("EEEE d 'de' MMMM, HH:mm")
    private static let diaLargoFormatter = formatter("EEEE d MMM")
    private static let mesFormatter = formatter("MMMM")

    /// "Viernes 15 de enero, 10:00"
    static func fechaLarga(_ fecha: Date, en zona: String? = nil) -> String { capitalizedFirst(enZona(fechaLargaFormatter, zona).string(from: fecha)) }

    /// "Hoy", "Ayer" o "Viernes 18 dic"
    static func diaRelativo(_ fecha: Date) -> String {
        switch diasHasta(fecha) {
        case 0: return "Hoy"
        case -1: return "Ayer"
        default: return capitalizedFirst(diaLargoFormatter.string(from: fecha))
        }
    }

    /// "diciembre"
    static func mes(_ fecha: Date = Date()) -> String { mesFormatter.string(from: fecha) }

    static func diaCorto(_ fecha: Date) -> String { dayShortFormatter.string(from: fecha) }

    /// "9 sep 2026"
    static func day(_ iso: String?) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return dayFormatter.string(from: date)
    }

    /// "9 sep"
    static func dayShort(_ iso: String?, en zona: String? = nil) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return enZona(dayShortFormatter, zona).string(from: date)
    }

    /// "20:00"
    static func time(_ iso: String?, en zona: String? = nil) -> String? {
        guard let date = parseDate(iso) else { return nil }
        return enZona(timeFormatter, zona).string(from: date)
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

    /// Para ejes y espacios chicos: 41000 → «41 mil», 1630200 → «1.6 M».
    static func corto(_ n: Double) -> String {
        if n >= 999_500 { return String(format: "%.1f M", n / 1_000_000) }
        if n >= 10_000 { return String(format: "%.0f mil", n / 1_000) }
        return int(Int(n))
    }

    /// Cifra grande sin centavos cuando son ceros: «$858,050».
    static func moneyCorto(_ amount: Double?, currency: String? = "MXN") -> String {
        let texto = money(amount, currency: currency)
        return texto.hasSuffix(".00") ? String(texto.dropLast(3)) : texto
    }

    static func duracion(_ minutos: Int) -> String {
        let h = minutos / 60, m = minutos % 60
        if h == 0 { return "\(m) minutos" }
        if m == 0 { return h == 1 ? "1 hora" : "\(h) horas" }
        return "\(h) h \(m) min"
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

    /// Lo que se dice de un evento en las listas: publicado no es lo mismo que a la venta.
    static func eventStatusLabel(_ event: EventCard, status: String? = nil) -> String {
        let status = status ?? event.status
        guard normalized(status) == "LIVE", let sale = event.sale else { return eventStatusLabel(status) }
        switch normalized(sale.state) {
        case "ANNOUNCED": return dayShort(event.salesStartAt, en: event.timezone).map { "Venta el \($0)" } ?? "Anunciado"
        case "PRESALE": return "Preventa"
        case "CLOSED": return "Venta cerrada"
        case "PAST": return "Terminado"
        case "PAUSED": return "Venta en pausa"
        default: return sale.canPurchase ? "A la venta" : "Sin venta en línea"
        }
    }

    /// Verde solo cuando de verdad se puede comprar.
    static func eventTone(_ event: EventCard, status: String? = nil) -> EbtTone {
        let status = status ?? event.status
        guard normalized(status) == "LIVE", let sale = event.sale, !sale.canPurchase else { return statusTone(status) }
        return .neutral
    }

    /// Folio como se dice en voz alta: los largos se quedan en sus primeros ocho caracteres, igual que en el panel.
    static func folio(_ publicId: String) -> String {
        publicId.count > 14 ? String(publicId.prefix(8)).uppercased() : publicId
    }

    static func roleName(_ role: String?) -> String {
        let raw = normalized(role)
        switch raw {
        case "": return "—"
        case "SUPER_ADMIN": return "Administración de ExperienceBT"
        case "ADMIN": return "Administrador del cliente"
        case "VENUE_MANAGER": return "Encargado del recinto"
        case "PROMOTER": return "Organizador"
        case "TAQUILLA": return "Taquilla"
        case "SCANNER": return "Acceso"
        case "CUSTOMER": return "Comprador"
        case "ARTIST": return "Artista"
        default: return capitalizedFirst(raw.lowercased().replacingOccurrences(of: "_", with: " "))
        }
    }

    static func paymentMethodLabel(_ method: String?) -> String {
        let raw = normalized(method)
        switch raw {
        case "": return "—"
        case "CARD": return "Tarjeta"
        case "CASH": return "Efectivo"
        case "BANK_TRANSFER": return "Transferencia"
        case "PAYPAL": return "PayPal"
        case "APPLE_PAY": return "Apple Pay"
        case "GOOGLE_PAY": return "Google Pay"
        case "CLIP": return "Clip"
        case "LOCAL_PAYMENT": return "Pago local"
        case "CRYPTO": return "Criptomoneda"
        default: return raw
        }
    }

    /// «MX» → «México».
    static func pais(_ codigo: String?) -> String? {
        guard let codigo, codigo.count == 2 else { return codigo }
        return Locale(identifier: "es_MX").localizedString(forRegionCode: codigo) ?? codigo
    }

    static func timeZoneLabel(_ id: String?) -> String {
        guard let id, !id.isEmpty else { return "Sin definir" }
        switch id {
        case "America/Mexico_City": return "Centro de México"
        case "America/Cancun": return "Quintana Roo"
        case "America/Tijuana": return "Baja California"
        case "America/Hermosillo": return "Sonora"
        case "America/Mazatlan": return "Pacífico"
        default: return (id.components(separatedBy: "/").last ?? id).replacingOccurrences(of: "_", with: " ")
        }
    }

    private static let auditNouns: [String: String] = [
        "order": "Orden", "event": "Evento", "user": "Usuario", "role": "Rol", "ticket": "Boleto",
        "payment": "Pago", "pos": "Taquilla", "session": "Turno", "terminal": "Terminal", "domains": "Dominio",
        "domain": "Dominio", "access": "Acceso", "zone": "Zona", "layout": "Plano", "venue": "Recinto",
        "inventory": "Inventario", "hold": "Apartado", "pricing": "Precios", "fraud": "Fraude", "flag": "Señal",
        "platform": "Plataforma", "client": "Cliente", "organization": "Cliente", "organizer": "Organizador", "refund": "Reembolso",
        "payout": "Liquidación", "gateway": "Pasarela", "offer": "Tipo de boleto", "venuelayout": "Plano", "eventlayout": "Plano",
        "accesszone": "Zona", "possession": "Turno", "posterminal": "Terminal",
    ]

    private static let auditVerbs: [String: String] = [
        "create": "alta", "created": "alta", "update": "cambio", "updated": "cambio", "delete": "baja",
        "remove": "baja", "removed": "baja", "deleted": "baja", "publish": "publicación", "published": "publicación",
        "login": "entrada", "logout": "salida", "refund": "reembolso", "cancel": "cancelación", "cancelled": "cancelación",
        "completed": "completado", "failed": "falló", "reversed": "reversa", "start": "inicio", "end": "cierre",
        "init": "alta", "save": "guardado", "saved": "guardado", "released": "liberado", "checkout": "venta",
        "void": "anulación", "exchange": "cambio de boleto", "approved": "aprobado", "rejected": "rechazado", "register": "alta",
        "resolved": "resuelto", "sync": "sincronización", "set": "asignado", "requested": "solicitado", "applied": "aplicado",
        "generated": "generado", "handoff": "relevo", "fulfill": "entrega",
    ]

    /// «order.refund» → «Orden: reembolso». Lo que no conoce se enseña tal cual, sin esconderlo.
    static func auditActionLabel(_ action: String) -> String {
        let parts = action.lowercased().components(separatedBy: CharacterSet(charactersIn: "._ ")).filter { !$0.isEmpty }
        guard let last = parts.last else { return "Acción" }
        let verb = parts.count > 1 ? auditVerbs[last] : nil
        let subjects = verb == nil ? parts : Array(parts.dropLast())
        let names = subjects.map { auditNouns[$0] ?? $0 }
        let what = ([capitalizedFirst(names[0])] + names.dropFirst().map { $0.lowercased() }).joined(separator: " · ")
        guard let verb else { return what }
        return what + ": " + verb
    }

    static func auditEntityLabel(_ type: String?) -> String? {
        guard let type, !type.isEmpty else { return nil }
        return auditNouns[type.lowercased().replacingOccurrences(of: "_", with: "")] ?? type
    }

    /// Icono de la entidad auditada, el mismo de su módulo.
    static func auditIcon(_ type: String?) -> String {
        switch (type ?? "").lowercased().replacingOccurrences(of: "_", with: "") {
        case "order", "payment", "refund": return "mod-ventas"
        case "event", "offer": return "mod-eventos"
        case "user": return "mod-equipo"
        case "role": return "mod-escudo"
        case "ticket", "hold", "inventory": return "mod-boletos"
        case "payout", "gateway": return "mod-pago"
        case "pos", "session", "possession", "terminal", "posterminal": return "mod-taquilla"
        case "access": return "mod-accesos"
        case "zone", "accesszone", "venue", "layout", "venuelayout", "eventlayout": return "mod-llegar"
        case "client", "organization", "organizer", "platform": return "mod-clientes"
        case "domain", "domains": return "mod-pagina"
        default: return "mod-reloj"
        }
    }

    private static func normalized(_ status: String?) -> String {
        (status ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    }
}
