import Foundation

/*
 * Formas reales que devuelve la API de plataforma. Espejo de `PlatformModels.kt`.
 *
 * Ninguno de estos endpoints tiene DTO tipado: responden objetos ad hoc. Aquí se
 * leen con `JsonMaps` y se convierten en tipos de pantalla. Todo campo es
 * opcional: si la API no lo manda, la interfaz pinta un guion, nunca un número
 * inventado.
 */

// MARK: - Inicio

struct ChannelSlice: Identifiable, Equatable, Sendable {
    let channel: String
    let orders: Int?
    let revenue: Double?
    var id: String { channel }
}

struct RecentOrder: Identifiable, Equatable, Sendable {
    let publicId: String
    let status: String?
    let channel: String?
    let total: Double?
    let eventTitle: String?
    let createdAt: String?
    var id: String { publicId }
}

/// `GET admin/platform/overview`: cifras del día más totales del cliente.
struct PlatformOverview: Equatable, Sendable {
    let ordersToday: Int?
    let revenueToday: Double?
    let activeEvents: Int?
    let totalEvents: Int?
    let totalVenues: Int?
    let totalUsers: Int?
    let activeHolds: Int?
    let fraudFlags: Int?
    let terminals: Int?
    let channels: [ChannelSlice]
    let recentOrders: [RecentOrder]

    init(_ body: JsonObject) {
        ordersToday = JsonMaps.int(body, "ordersToday")
        revenueToday = JsonMaps.num(body, "revenueToday")
        activeEvents = JsonMaps.int(body, "activeEvents")
        totalEvents = JsonMaps.int(body, "totalEvents")
        totalVenues = JsonMaps.int(body, "totalVenues")
        totalUsers = JsonMaps.int(body, "totalUsers")
        activeHolds = JsonMaps.int(body, "activeHolds")
        fraudFlags = JsonMaps.int(body, "fraudFlags")
        terminals = JsonMaps.int(body, "taquillaTerminals")
        channels = JsonMaps.list(body, "channelBreakdown").map { row in
            ChannelSlice(
                channel: JsonMaps.optionalStr(row, "channel") ?? "Sin canal",
                orders: JsonMaps.int(row, "orders"),
                revenue: JsonMaps.num(row, "revenue")
            )
        }
        recentOrders = JsonMaps.list(body, "recentOrders").compactMap { row in
            guard let publicId = JsonMaps.optionalStr(row, "publicId") else { return nil }
            return RecentOrder(
                publicId: publicId,
                status: JsonMaps.optionalStr(row, "status"),
                channel: JsonMaps.optionalStr(row, "channel"),
                total: JsonMaps.num(row, "totalAmount"),
                eventTitle: JsonMaps.optionalStr(row, "eventTitle"),
                createdAt: JsonMaps.optionalStr(row, "createdAt")
            )
        }
    }
}

// MARK: - Alertas

struct PlatformAlert: Identifiable, Equatable, Sendable {
    let id: String
    let severity: String
    let title: String
    let explanation: String?
    let suggestedAction: String?
    let entityLabel: String?

    private init(id: String, de otra: PlatformAlert, entityLabel: String) {
        self.id = id
        severity = otra.severity
        title = otra.title
        explanation = otra.explanation
        suggestedAction = otra.suggestedAction
        self.entityLabel = entityLabel
    }

    /// Entre los avisos de todos hace falta decir de qué cliente es cada uno.
    func de(_ cliente: PlatformClient) -> PlatformAlert {
        PlatformAlert(id: "\(cliente.id)-\(id)", de: self, entityLabel: [cliente.name, entityLabel].joinedNonEmpty() ?? cliente.name)
    }

    init?(_ row: JsonObject) {
        guard let title = JsonMaps.optionalStr(row, "title") else { return nil }
        id = JsonMaps.optionalStr(row, "id") ?? title
        severity = JsonMaps.optionalStr(row, "severity") ?? "info"
        self.title = title
        explanation = JsonMaps.optionalStr(row, "explanation")
        suggestedAction = JsonMaps.optionalStr(row, "suggestedAction")
        entityLabel = JsonMaps.optionalStr(row, "entityLabel")
    }
}

// MARK: - Clientes

struct PlatformClient: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let slug: String
    let email: String?
    let country: String?
    let verified: Bool?
    let createdAt: String?
    let storefront: String?
    let boxoffice: String?
    let manager: String?
    let admin: String?
    let access: String?
    /// Color de su marca; negro si todavía no tiene.
    let primaryColor: String?

    init?(_ row: JsonObject) {
        let org = JsonMaps.object(row, "organization")
        let hosts = JsonMaps.object(row, "hosts")
        guard let id = JsonMaps.optionalStr(org, "id") else { return nil }
        self.id = id
        name = JsonMaps.optionalStr(org, "name") ?? JsonMaps.optionalStr(org, "slug") ?? id
        slug = JsonMaps.optionalStr(org, "slug") ?? ""
        email = JsonMaps.optionalStr(org, "email")
        country = JsonMaps.optionalStr(org, "country")
        verified = JsonMaps.bool(org, "verified")
        createdAt = JsonMaps.optionalStr(org, "createdAt")
        storefront = JsonMaps.optionalStr(hosts, "storefront")
        boxoffice = JsonMaps.optionalStr(hosts, "boxoffice")
        manager = JsonMaps.optionalStr(hosts, "manager")
        admin = JsonMaps.optionalStr(hosts, "admin")
        access = JsonMaps.optionalStr(hosts, "access")
        primaryColor = JsonMaps.optionalStr(JsonMaps.object(org, "tenantTheme"), "primaryColor")
    }

    var hostList: [(label: String, host: String)] {
        var rows: [(String, String)] = []
        if let storefront { rows.append(("Tienda", storefront)) }
        if let boxoffice { rows.append(("Taquilla", boxoffice)) }
        if let manager { rows.append(("Panel", manager)) }
        if let admin { rows.append(("Administración", admin)) }
        if let access { rows.append(("Acceso", access)) }
        return rows
    }
}

// MARK: - Órdenes

struct OrderRowView: Identifiable, Equatable, Sendable {
    let id: String
    let publicId: String
    let status: String?
    let channel: String?
    let total: Double?
    let currency: String?
    let buyerName: String?
    let buyerEmail: String?
    let eventId: String?
    let eventTitle: String?
    let paymentStatus: String?
    let createdAt: String?

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "id") else { return nil }
        let event = JsonMaps.object(row, "event")
        let payment = JsonMaps.object(row, "payment")
        self.id = id
        publicId = JsonMaps.optionalStr(row, "publicId") ?? id
        status = JsonMaps.optionalStr(row, "status")
        channel = JsonMaps.optionalStr(row, "channel")
        total = JsonMaps.num(row, "totalAmount")
        currency = JsonMaps.optionalStr(row, "currency")
        buyerName = JsonMaps.optionalStr(row, "buyerName")
        buyerEmail = JsonMaps.optionalStr(row, "buyerEmail")
        eventId = JsonMaps.optionalStr(event, "id")
        eventTitle = JsonMaps.optionalStr(event, "title")
        paymentStatus = JsonMaps.optionalStr(payment, "status")
        createdAt = JsonMaps.optionalStr(row, "createdAt")
    }
}

struct OrdersPage: Equatable, Sendable {
    let rows: [OrderRowView]
    let cursor: String?
    let hasMore: Bool
}

struct RefundRow: Identifiable, Equatable, Sendable {
    let id: String
    let amount: Double?
    let status: String?
    let reason: String?
    let requestedBy: String?
    let requestedAt: String?
    let processedAt: String?

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "id") else { return nil }
        self.id = id
        amount = JsonMaps.num(row, "amount")
        status = JsonMaps.optionalStr(row, "status")
        reason = JsonMaps.optionalStr(row, "reason")
        requestedBy = JsonMaps.optionalStr(row, "requestedBy")
        requestedAt = JsonMaps.optionalStr(row, "requestedAt")
        processedAt = JsonMaps.optionalStr(row, "processedAt")
    }
}

struct OrderDetailView: Identifiable, Equatable, Sendable {
    let id: String
    let publicId: String
    let status: String?
    let channel: String?
    let buyerName: String?
    let buyerEmail: String?
    let buyerPhone: String?
    let eventId: String?
    let eventTitle: String?
    let currency: String?
    let subtotal: Double?
    let fees: Double?
    let discount: Double?
    let tax: Double?
    let total: Double?
    let commission: Double?
    let paymentMethod: String?
    let paymentGateway: String?
    let paymentStatus: String?
    let paymentBrand: String?
    let paymentLastFour: String?
    let paymentError: String?
    let ticketsCount: Int
    let createdAt: String?
    let completedAt: String?
    let refundedAt: String?
    let refunds: [RefundRow]
    let reembolso: OpcionesReembolso
    let soporte: OrdenSoporte
    let fraudFlags: Int

    init?(_ body: JsonObject) {
        guard let id = JsonMaps.optionalStr(body, "id") else { return nil }
        let event = JsonMaps.object(body, "event")
        let payment = JsonMaps.object(body, "payment")
        let items = JsonMaps.list(body, "items")
        self.id = id
        publicId = JsonMaps.optionalStr(body, "publicId") ?? id
        status = JsonMaps.optionalStr(body, "status")
        channel = JsonMaps.optionalStr(body, "channel")
        buyerName = JsonMaps.optionalStr(body, "buyerName")
        buyerEmail = JsonMaps.optionalStr(body, "buyerEmail")
        buyerPhone = JsonMaps.optionalStr(body, "buyerPhone")
        eventId = JsonMaps.optionalStr(event, "id")
        eventTitle = JsonMaps.optionalStr(event, "title")
        currency = JsonMaps.optionalStr(body, "currency")
        subtotal = JsonMaps.num(body, "subtotal")
        fees = JsonMaps.num(body, "fees")
        discount = JsonMaps.num(body, "discountAmount")
        tax = JsonMaps.num(body, "taxAmount")
        total = JsonMaps.num(body, "totalAmount")
        commission = JsonMaps.num(body, "commissionAmount")
        paymentMethod = JsonMaps.optionalStr(body, "paymentMethod") ?? JsonMaps.optionalStr(payment, "method")
        paymentGateway = JsonMaps.optionalStr(payment, "gateway")
        paymentStatus = JsonMaps.optionalStr(payment, "status")
        paymentBrand = JsonMaps.optionalStr(payment, "brand")
        paymentLastFour = JsonMaps.optionalStr(payment, "lastFourDigits")
        paymentError = JsonMaps.optionalStr(payment, "errorMessage")
        ticketsCount = items.reduce(0) { $0 + JsonMaps.list($1, "tickets").count }
        createdAt = JsonMaps.optionalStr(body, "createdAt")
        completedAt = JsonMaps.optionalStr(body, "completedAt")
        refundedAt = JsonMaps.optionalStr(body, "refundedAt")
        refunds = JsonMaps.list(body, "refunds").compactMap(RefundRow.init)
        reembolso = OpcionesReembolso(body)
        soporte = OrdenSoporte(body)
        fraudFlags = JsonMaps.list(body, "fraudFlags").count
    }
}

// MARK: - Liquidaciones

struct ChannelTotal: Identifiable, Equatable, Sendable {
    let channel: String
    let currency: String?
    let gross: Double?
    let commission: Double?
    let orders: Int?
    var id: String { channel }
}

struct PayoutRow: Identifiable, Equatable, Sendable {
    let id: String
    let periodStart: String?
    let periodEnd: String?
    let gross: Double?
    let commission: Double?
    let net: Double?
    let status: String?
    let method: String?
    let referenceId: String?
    let processedAt: String?
    let createdAt: String?
    /// Solo cuando se ven las de todos los clientes.
    var cliente: String?

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "id") else { return nil }
        self.id = id
        periodStart = JsonMaps.optionalStr(row, "periodStart")
        periodEnd = JsonMaps.optionalStr(row, "periodEnd")
        gross = JsonMaps.num(row, "grossRevenue")
        commission = JsonMaps.num(row, "commission")
        net = JsonMaps.num(row, "netAmount")
        status = JsonMaps.optionalStr(row, "status")
        method = JsonMaps.optionalStr(row, "method")
        referenceId = JsonMaps.optionalStr(row, "referenceId")
        processedAt = JsonMaps.optionalStr(row, "processedAt")
        createdAt = JsonMaps.optionalStr(row, "createdAt")
    }
}

struct PayoutsView: Equatable, Sendable {
    let byChannel: [ChannelTotal]
    let payouts: [PayoutRow]

    init(_ body: JsonObject) {
        byChannel = JsonMaps.list(body, "byChannel").map { row in
            let sum = JsonMaps.object(row, "_sum")
            return ChannelTotal(
                channel: JsonMaps.optionalStr(row, "channel") ?? "Sin canal",
                currency: JsonMaps.optionalStr(row, "currency"),
                gross: JsonMaps.num(sum, "totalAmount"),
                commission: JsonMaps.num(sum, "commissionAmount"),
                orders: JsonMaps.int(row, "_count")
            )
        }
        payouts = JsonMaps.list(body, "payouts").compactMap(PayoutRow.init)
    }

    /// Todos los clientes: los canales se suman (por moneda) y las liquidaciones van de la más nueva a la más vieja.
    init(juntando partes: [(cliente: String, vista: PayoutsView)]) {
        var porCanal: [String: ChannelTotal] = [:]
        var todas: [PayoutRow] = []
        for parte in partes {
            for fila in parte.vista.byChannel {
                let clave = fila.channel + " " + (fila.currency ?? "")
                let previa = porCanal[clave]
                let bruto: Double = (previa?.gross ?? 0) + (fila.gross ?? 0)
                let comision: Double = (previa?.commission ?? 0) + (fila.commission ?? 0)
                let ordenes: Int = (previa?.orders ?? 0) + (fila.orders ?? 0)
                porCanal[clave] = ChannelTotal(channel: fila.channel, currency: fila.currency, gross: bruto, commission: comision, orders: ordenes)
            }
            for var fila in parte.vista.payouts {
                fila.cliente = parte.cliente
                todas.append(fila)
            }
        }
        byChannel = porCanal.values.sorted { ($0.gross ?? 0) > ($1.gross ?? 0) }
        payouts = todas.sorted { ($0.createdAt ?? "") > ($1.createdAt ?? "") }
    }
}

// MARK: - Reportes

extension ExecutiveMetrics {
    /// El total de varios clientes. El promedio se recalcula; la ocupación no se puede sumar.
    init(sumando partes: [ExecutiveMetrics]) {
        func suma(_ campo: (ExecutiveMetrics) -> Double?) -> Double? {
            let hay = partes.compactMap(campo)
            return hay.isEmpty ? nil : hay.reduce(0, +)
        }
        func cuenta(_ campo: (ExecutiveMetrics) -> Int?) -> Int? {
            let hay = partes.compactMap(campo)
            return hay.isEmpty ? nil : hay.reduce(0, +)
        }
        let ingresos = suma(\.revenue), boletos = cuenta(\.ticketsSold)
        revenue = ingresos
        ordersCount = cuenta(\.ordersCount)
        ticketsSold = boletos
        capacity = cuenta(\.capacity)
        occupancyRate = nil
        refunds = suma(\.refunds)
        netRevenue = suma(\.netRevenue)
        avgTicket = ingresos.flatMap { total in boletos.map { $0 > 0 ? total / Double($0) : 0 } }
    }
}

struct SalesPaceRow: Identifiable, Equatable, Sendable {
    let eventId: String
    let title: String
    let status: String?
    let startsAt: String?
    let daysUntilEvent: Int?
    let capacity: Int?
    let sold: Int?
    let occupancyPercent: Double?
    let remaining: Int?
    let grossRevenue: Double?
    let paceDelta: Double?
    let riskLevel: String?

    var id: String { eventId }

    init?(_ row: JsonObject) {
        guard let eventId = JsonMaps.optionalStr(row, "eventId") else { return nil }
        self.eventId = eventId
        title = JsonMaps.optionalStr(row, "title") ?? eventId
        status = JsonMaps.optionalStr(row, "status")
        startsAt = JsonMaps.optionalStr(row, "startsAt")
        daysUntilEvent = JsonMaps.int(row, "daysUntilEvent")
        capacity = JsonMaps.int(row, "totalCapacity")
        sold = JsonMaps.int(row, "ticketsSold")
        occupancyPercent = JsonMaps.num(row, "occupancyPercent")
        remaining = JsonMaps.int(row, "remainingCapacity")
        grossRevenue = JsonMaps.num(row, "grossRevenue")
        paceDelta = JsonMaps.num(row, "paceDelta")
        riskLevel = JsonMaps.optionalStr(row, "riskLevel")
    }
}

// MARK: - Auditoría

struct AuditEntry: Identifiable, Equatable, Sendable {
    let id: String
    let action: String
    let entityType: String?
    let entityId: String?
    let userName: String?
    let createdAt: String?

    init?(_ row: JsonObject) {
        guard let id = JsonMaps.optionalStr(row, "id") else { return nil }
        self.id = id
        action = JsonMaps.optionalStr(row, "action") ?? "—"
        entityType = JsonMaps.optionalStr(row, "entityType")
        entityId = JsonMaps.optionalStr(row, "entityId")
        userName = JsonMaps.optionalStr(row, "userName")
        createdAt = JsonMaps.optionalStr(row, "createdAt")
    }
}
