package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/**
 * Contrato de `GET /mobile/bootstrap`: todo lo que la app necesita nada mas
 * entrar. Se guarda en disco para que el segundo arranque no espere a la red.
 */
@JsonClass(generateAdapter = false)
data class BootstrapResponse(
    val user: BootstrapUser,
    val permissions: List<String> = emptyList(),
    val isPlatformOperator: Boolean = false,
    val organization: OrganizationCard? = null,
    val events: List<EventCard> = emptyList(),
    val app: AppInfo? = null,
)

@JsonClass(generateAdapter = false)
data class BootstrapUser(
    val id: String,
    val email: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val role: String,
    val organizationId: String? = null,
    val eventScoped: Boolean = false,
) {
    val displayName: String
        get() = listOfNotNull(firstName, lastName).joinToString(" ").ifBlank { email }
}

@JsonClass(generateAdapter = false)
data class AppInfo(
    val apiVersion: String? = null,
    val minSupportedVersion: String? = null,
)

@JsonClass(generateAdapter = false)
data class OrganizationCard(
    val id: String,
    val name: String,
    val slug: String,
    val logoUrl: String? = null,
    val timezone: String? = null,
    val currency: String? = null,
    val tenantTheme: TenantTheme? = null,
    val hosts: Hosts? = null,
)

@JsonClass(generateAdapter = false)
data class TenantTheme(
    val primaryColor: String? = null,
    val secondaryColor: String? = null,
    val accentColor: String? = null,
    val logoUrl: String? = null,
    val wordmark: String? = null,
    val displayName: String? = null,
    val dataBrand: String? = null,
    val themeColor: String? = null,
    val customDomain: String? = null,
    val subdomain: String? = null,
)

/** Los cinco hosts de un cliente mas la URL publica ya compuesta. */
@JsonClass(generateAdapter = false)
data class Hosts(
    val storefront: String,
    val boxoffice: String,
    val manager: String,
    val admin: String,
    val access: String,
    val publicUrl: String,
)

@JsonClass(generateAdapter = false)
data class EventCard(
    val id: String,
    val slug: String,
    val title: String,
    val status: String,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val image: String? = null,
    /** Si la venta esta abierta hoy; `status` solo dice si el evento esta publicado. */
    val sale: EventSale? = null,
    val salesStartAt: String? = null,
    val venue: VenueRef? = null,
    val organization: OrgRef,
    val station: String? = null,
    /** Permisos efectivos DENTRO de este evento. Lo que decide que modulos se ven. */
    val permissions: List<String> = emptyList(),
    val hosts: Hosts,
    /** Zona horaria del evento: sus horas se dicen en la de su ciudad. */
    val timezone: String? = null,
) {
    fun can(permission: String): Boolean = permissions.contains(permission)

    /** Rellena lo que no vino con lo ultimo que se supo del mismo evento. */
    fun completar(previo: EventCard?): EventCard = if (previo == null) this else copy(
        image = image ?: previo.image,
        sale = sale ?: previo.sale,
        timezone = timezone ?: previo.timezone,
        salesStartAt = if (sale == null) previo.salesStartAt else salesStartAt,
        organization = organization.copy(logoUrl = organization.logoUrl ?: previo.organization.logoUrl, brand = organization.brand ?: previo.organization.brand),
    )

    /** La cartelera ya trae la foto heredada y la venta al momento. */
    fun actualizar(publico: EventoPublico?): EventCard = if (publico == null) this else copy(
        image = publico.image ?: publico.bannerImage ?: image,
        sale = publico.sale ?: sale,
        salesStartAt = if (publico.sale != null) publico.salesStartAt else salesStartAt,
        organization = organization.copy(logoUrl = publico.tenant?.logoUrl ?: organization.logoUrl, brand = publico.tenant?.brand ?: organization.brand),
    )
}

@JsonClass(generateAdapter = false)
data class EventSale(val state: String = "", val canPurchase: Boolean = true)

/** Lo que la cartelera publica sabe de un evento y la lista del equipo puede no traer. */
@JsonClass(generateAdapter = false)
data class EventoPublico(
    val id: String,
    val image: String? = null,
    val bannerImage: String? = null,
    val sale: EventSale? = null,
    val salesStartAt: String? = null,
    val tenant: ClientePublico? = null,
)

@JsonClass(generateAdapter = false)
data class VenueRef(val id: String, val name: String, val city: String? = null)

@JsonClass(generateAdapter = false)
data class OrgRef(val id: String, val name: String, val slug: String, val logoUrl: String? = null, val brand: MarcaCliente? = null)

/** Los colores del cliente, «#1a0b3b». */
@JsonClass(generateAdapter = false)
data class MarcaCliente(val primary: String? = null, val secondary: String? = null, val accent: String? = null)

/** El cliente segun la cartelera publica. */
@JsonClass(generateAdapter = false)
data class ClientePublico(val logoUrl: String? = null, val brand: MarcaCliente? = null)
