import Foundation

/// Respuestas de eventos, metricas y reportes.
///
/// La API devuelve objetos ad hoc sin envoltorio; se modelan los campos que la
/// app pinta y el resto queda como `AnyJSON` para leerlo con `JsonMaps`.
struct EventHub: Codable, Equatable, Sendable {
    let event: JsonObject?
    let inventory: JsonObject?
    let channels: [JsonObject]?
    let config: JsonObject?

    enum CodingKeys: String, CodingKey { case event, inventory, channels, config }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        event = container.value(JsonObject.self, .event)
        inventory = container.value(JsonObject.self, .inventory)
        channels = container.value([JsonObject].self, .channels)
        config = container.value(JsonObject.self, .config)
    }
}

struct EventSchedule: Codable, Equatable, Sendable {
    let eventId: String?
    let startsAt: String?
    let endsAt: String?
    let status: String?
    let windows: JsonObject?
    let phases: [JsonObject]?
    let conflicts: [JsonObject]?

    enum CodingKeys: String, CodingKey {
        case eventId, startsAt, endsAt, status, windows, phases, conflicts
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        eventId = container.trimmed(.eventId)
        startsAt = container.trimmed(.startsAt)
        endsAt = container.trimmed(.endsAt)
        status = container.trimmed(.status)
        windows = container.value(JsonObject.self, .windows)
        phases = container.value([JsonObject].self, .phases)
        conflicts = container.value([JsonObject].self, .conflicts)
    }
}

struct ExecutiveMetrics: Codable, Equatable, Sendable {
    let revenue: Double?
    let ordersCount: Int?
    let ticketsSold: Int?
    let capacity: Int?
    let occupancyRate: Double?
    let refunds: Double?
    let netRevenue: Double?
    let avgTicket: Double?

    enum CodingKeys: String, CodingKey {
        case revenue, ordersCount, ticketsSold, capacity
        case occupancyRate, refunds, netRevenue, avgTicket
    }

    /// La API manda cada cifra en `kpis.<nombre>.value`; con los nombres planos no se leía ninguna.
    private struct Cifra: Decodable { let value: Double? }
    private enum Grupo: String, CodingKey { case kpis }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let kpis = (try? decoder.container(keyedBy: Grupo.self))?.value([String: Cifra].self, .kpis) ?? [:]
        func entero(_ nombre: String) -> Int? { kpis[nombre]?.value.map { Int($0.rounded()) } }
        revenue = kpis["grossRevenue"]?.value ?? container.value(Double.self, .revenue)
        ordersCount = entero("ordersCompleted") ?? container.value(Int.self, .ordersCount)
        ticketsSold = entero("ticketsSold") ?? container.value(Int.self, .ticketsSold)
        capacity = entero("capacity") ?? container.value(Int.self, .capacity)
        occupancyRate = kpis["occupancyRate"]?.value ?? container.value(Double.self, .occupancyRate)
        refunds = kpis["refunds"]?.value ?? container.value(Double.self, .refunds)
        netRevenue = kpis["netRevenue"]?.value ?? container.value(Double.self, .netRevenue)
        avgTicket = kpis["averageTicketPrice"]?.value ?? container.value(Double.self, .avgTicket)
    }
}

struct AccessLive: Codable, Equatable, Sendable {
    let insideNow: Int?
    let entriesToday: Int?
    let exitsToday: Int?
    let reentriesToday: Int?
    let denialRate: Double?
    let byZone: [ZoneOccupancy]?
    let feed: [JsonObject]?
    let latency: JsonObject?

    enum CodingKeys: String, CodingKey {
        case insideNow, entriesToday, exitsToday, reentriesToday
        case denialRate, byZone, feed, latency
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        insideNow = container.value(Int.self, .insideNow)
        entriesToday = container.value(Int.self, .entriesToday)
        exitsToday = container.value(Int.self, .exitsToday)
        reentriesToday = container.value(Int.self, .reentriesToday)
        denialRate = container.value(Double.self, .denialRate)
        byZone = container.value([ZoneOccupancy].self, .byZone)
        feed = container.value([JsonObject].self, .feed)
        latency = container.value(JsonObject.self, .latency)
    }
}

struct ZoneOccupancy: Codable, Equatable, Identifiable, Hashable, Sendable {
    let zoneId: String?
    let name: String?
    let inside: Int?
    let capacity: Int?

    /// Estable entre recargas: `ForEach` no puede depender de un UUID nuevo
    /// en cada lectura o la lista se repinta entera.
    var id: String { zoneId ?? name ?? "zona-sin-identificador" }

    enum CodingKeys: String, CodingKey { case zoneId, name, inside, capacity }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        zoneId = container.trimmed(.zoneId)
        name = container.trimmed(.name)
        inside = container.value(Int.self, .inside)
        capacity = container.value(Int.self, .capacity)
    }
}

struct OrderRow: Codable, Equatable, Identifiable, Hashable, Sendable {
    let id: String
    let publicId: String?
    let status: String?
    let total: Double?
    let currency: String?
    let buyerName: String?
    let buyerEmail: String?
    let channel: String?
    let createdAt: String?
    let eventTitle: String?
    let ticketsCount: Int?

    enum CodingKeys: String, CodingKey {
        case id, publicId, status, total, currency, buyerName
        case buyerEmail, channel, createdAt, eventTitle, ticketsCount
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        publicId = container.trimmed(.publicId)
        status = container.trimmed(.status)
        total = container.value(Double.self, .total)
        currency = container.trimmed(.currency)
        buyerName = container.trimmed(.buyerName)
        buyerEmail = container.trimmed(.buyerEmail)
        channel = container.trimmed(.channel)
        createdAt = container.trimmed(.createdAt)
        eventTitle = container.trimmed(.eventTitle)
        ticketsCount = container.value(Int.self, .ticketsCount)
    }
}

struct ChannelHealth: Codable, Equatable, Identifiable, Hashable, Sendable {
    let channel: String?
    let name: String?
    let allocated: Int?
    let sold: Int?
    let remaining: Int?
    let status: String?

    var id: String { channel ?? name ?? "canal-sin-identificador" }

    enum CodingKeys: String, CodingKey {
        case channel, name, allocated, sold, remaining, status
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        channel = container.trimmed(.channel)
        name = container.trimmed(.name)
        allocated = container.value(Int.self, .allocated)
        sold = container.value(Int.self, .sold)
        remaining = container.value(Int.self, .remaining)
        status = container.trimmed(.status)
    }
}

struct ClientCard: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    let slug: String
    let email: String?
    let logoUrl: String?
    let eventsCount: Int?
    let tenantTheme: TenantTheme?

    enum CodingKeys: String, CodingKey {
        case id, name, slug, email, logoUrl, eventsCount, tenantTheme
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        name = container.value(.name, or: "Cliente")
        slug = container.value(.slug, or: "")
        email = container.trimmed(.email)
        logoUrl = container.trimmed(.logoUrl)
        eventsCount = container.value(Int.self, .eventsCount)
        tenantTheme = container.value(TenantTheme.self, .tenantTheme)
    }
}
