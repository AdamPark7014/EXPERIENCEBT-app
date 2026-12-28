import Foundation

/// Contrato de `GET mobile/bootstrap`: todo lo que la app necesita nada mas
/// entrar. Se guarda en disco para que el segundo arranque no espere a la red.
struct BootstrapResponse: Codable, Equatable, Sendable {
    let user: BootstrapUser
    let permissions: [String]
    let isPlatformOperator: Bool
    let organization: OrganizationCard?
    var events: [EventCard]
    let app: AppInfo?

    enum CodingKeys: String, CodingKey {
        case user, permissions, isPlatformOperator, organization, events, app
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        user = try container.decode(BootstrapUser.self, forKey: .user)
        permissions = container.value(.permissions, or: [])
        isPlatformOperator = container.value(.isPlatformOperator, or: false)
        organization = container.value(OrganizationCard.self, .organization)
        events = container.value(.events, or: [])
        app = container.value(AppInfo.self, .app)
    }

    func can(_ permission: String) -> Bool { permissions.contains(permission) }
}

struct BootstrapUser: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let email: String
    let firstName: String?
    let lastName: String?
    let role: String
    let organizationId: String?
    let eventScoped: Bool

    enum CodingKeys: String, CodingKey {
        case id, email, firstName, lastName, role, organizationId, eventScoped
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        email = container.value(.email, or: "")
        firstName = container.trimmed(.firstName)
        lastName = container.trimmed(.lastName)
        role = container.value(.role, or: "")
        organizationId = container.trimmed(.organizationId)
        eventScoped = container.value(.eventScoped, or: false)
    }

    var displayName: String {
        let name = [firstName, lastName].joinedNonEmpty(separator: " ")
        return name ?? email
    }
}

struct AppInfo: Codable, Equatable, Sendable {
    let apiVersion: String?
    let minSupportedVersion: String?

    enum CodingKeys: String, CodingKey {
        case apiVersion, minSupportedVersion
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        apiVersion = container.trimmed(.apiVersion)
        minSupportedVersion = container.trimmed(.minSupportedVersion)
    }
}

struct OrganizationCard: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    let slug: String
    let logoUrl: String?
    let timezone: String?
    let currency: String?
    let tenantTheme: TenantTheme?
    let hosts: Hosts?

    enum CodingKeys: String, CodingKey {
        case id, name, slug, logoUrl, timezone, currency, tenantTheme, hosts
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        name = container.value(.name, or: "")
        slug = container.value(.slug, or: "")
        logoUrl = container.trimmed(.logoUrl)
        timezone = container.trimmed(.timezone)
        currency = container.trimmed(.currency)
        tenantTheme = container.value(TenantTheme.self, .tenantTheme)
        hosts = container.value(Hosts.self, .hosts)
    }
}

struct TenantTheme: Codable, Equatable, Sendable {
    let primaryColor: String?
    let secondaryColor: String?
    let accentColor: String?
    let logoUrl: String?
    let wordmark: String?
    let displayName: String?
    let dataBrand: String?
    let themeColor: String?
    let customDomain: String?
    let subdomain: String?

    enum CodingKeys: String, CodingKey {
        case primaryColor, secondaryColor, accentColor, logoUrl, wordmark
        case displayName, dataBrand, themeColor, customDomain, subdomain
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        primaryColor = container.trimmed(.primaryColor)
        secondaryColor = container.trimmed(.secondaryColor)
        accentColor = container.trimmed(.accentColor)
        logoUrl = container.trimmed(.logoUrl)
        wordmark = container.trimmed(.wordmark)
        displayName = container.trimmed(.displayName)
        dataBrand = container.trimmed(.dataBrand)
        themeColor = container.trimmed(.themeColor)
        customDomain = container.trimmed(.customDomain)
        subdomain = container.trimmed(.subdomain)
    }
}

/// Los cinco hosts de un cliente mas la URL publica ya compuesta.
///
/// En Kotlin son obligatorios; aqui llevan cadena vacia por omision para que un
/// cliente a medio configurar no tumbe el bootstrap entero.
struct Hosts: Codable, Equatable, Sendable {
    let storefront: String
    let boxoffice: String
    let manager: String
    let admin: String
    let access: String
    let publicUrl: String

    enum CodingKeys: String, CodingKey {
        case storefront, boxoffice, manager, admin, access, publicUrl
    }

    init(
        storefront: String = "",
        boxoffice: String = "",
        manager: String = "",
        admin: String = "",
        access: String = "",
        publicUrl: String = ""
    ) {
        self.storefront = storefront
        self.boxoffice = boxoffice
        self.manager = manager
        self.admin = admin
        self.access = access
        self.publicUrl = publicUrl
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        storefront = container.value(.storefront, or: "")
        boxoffice = container.value(.boxoffice, or: "")
        manager = container.value(.manager, or: "")
        admin = container.value(.admin, or: "")
        access = container.value(.access, or: "")
        publicUrl = container.value(.publicUrl, or: "")
    }
}

struct EventSale: Codable, Equatable, Sendable {
    let state: String
    let canPurchase: Bool

    enum CodingKeys: String, CodingKey { case state, canPurchase }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        state = container.value(.state, or: "")
        canPurchase = container.value(.canPurchase, or: true)
    }
}

/// Lo que la cartelera pública sabe de un evento y la lista del equipo puede no traer.
struct EventoPublico: Decodable, Sendable {
    let id: String
    let image: String?
    let bannerImage: String?
    let sale: EventSale?
    let salesStartAt: String?
    let tenant: ClientePublico?
}

/// El cliente según la cartelera pública.
struct ClientePublico: Decodable, Sendable {
    let logoUrl: String?
    let brand: MarcaCliente?
}

/// Los colores del cliente, «#1a0b3b».
struct MarcaCliente: Codable, Equatable, Hashable, Sendable {
    var primary: String?
    var secondary: String?
    var accent: String?
}

struct EventCard: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let slug: String
    let title: String
    let status: String
    let startsAt: String?
    let endsAt: String?
    var image: String?
    /// Si la venta está abierta hoy; `status` solo dice si el evento está publicado.
    var sale: EventSale?
    var salesStartAt: String?
    let venue: VenueRef?
    var organization: OrgRef
    let station: String?
    /// Permisos efectivos DENTRO de este evento. Lo que decide que modulos se ven.
    let permissions: [String]
    let hosts: Hosts
    /// Zona horaria del evento: sus horas se dicen en la de su ciudad.
    let timezone: String?

    enum CodingKeys: String, CodingKey {
        case id, slug, title, status, timezone, startsAt, endsAt, image, sale, salesStartAt
        case venue, organization, station, permissions, hosts
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        slug = container.value(.slug, or: "")
        title = container.value(.title, or: "Evento sin título")
        status = container.value(.status, or: "")
        startsAt = container.trimmed(.startsAt)
        endsAt = container.trimmed(.endsAt)
        timezone = container.trimmed(.timezone)
        image = container.trimmed(.image)
        sale = container.value(EventSale.self, .sale)
        salesStartAt = container.trimmed(.salesStartAt)
        venue = container.value(VenueRef.self, .venue)
        organization = container.value(OrgRef.self, .organization) ?? OrgRef(id: "", name: "", slug: "")
        station = container.trimmed(.station)
        permissions = container.value(.permissions, or: [])
        hosts = container.value(.hosts, or: Hosts())
    }

    func can(_ permission: String) -> Bool { permissions.contains(permission) }

    /// Rellena lo que no vino con lo último que se supo del mismo evento.
    mutating func completar(con previo: EventCard) {
        if image == nil { image = previo.image }
        if sale == nil { (sale, salesStartAt) = (previo.sale, previo.salesStartAt) }
        organization.logoUrl = organization.logoUrl ?? previo.organization.logoUrl
        organization.brand = organization.brand ?? previo.organization.brand
    }

    /// La cartelera ya trae la foto heredada y la venta al momento.
    mutating func actualizar(con publico: EventoPublico) {
        image = publico.image ?? publico.bannerImage ?? image
        if let venta = publico.sale { (sale, salesStartAt) = (venta, publico.salesStartAt) }
        organization.logoUrl = publico.tenant?.logoUrl ?? organization.logoUrl
        organization.brand = publico.tenant?.brand ?? organization.brand
    }
}

struct VenueRef: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    let city: String?

    enum CodingKeys: String, CodingKey { case id, name, city }

    init(id: String, name: String, city: String? = nil) {
        self.id = id
        self.name = name
        self.city = city
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = container.value(.id, or: "")
        name = container.value(.name, or: "")
        city = container.trimmed(.city)
    }
}

struct OrgRef: Codable, Equatable, Identifiable, Sendable {
    let id: String
    let name: String
    let slug: String
    var logoUrl: String?
    var brand: MarcaCliente?

    enum CodingKeys: String, CodingKey { case id, name, slug, logoUrl, brand }

    init(id: String, name: String, slug: String) {
        self.id = id
        self.name = name
        self.slug = slug
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = container.value(.id, or: "")
        name = container.value(.name, or: "")
        slug = container.value(.slug, or: "")
        logoUrl = container.trimmed(.logoUrl)
        brand = container.value(MarcaCliente.self, .brand)
    }
}
