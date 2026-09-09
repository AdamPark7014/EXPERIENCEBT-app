package mx.experiencebt.mobile.core.team

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.OrgRef

/**
 * De que organizacion se habla y quien puede escribir.
 *
 * La API exige `organizationId` explicito a las cuentas de plataforma
 * (`TenantScopeService.resolve`), asi que la app tiene que resolverlo antes de
 * llamar: del evento si venimos de su consola, de la organizacion del usuario
 * si la tiene, y si no, de la que el operador haya elegido.
 */
object TeamScope {

    /** Permiso que la API exige para toda escritura de equipo y roles. */
    const val MANAGE = "role:write"

    fun canManage(boot: BootstrapResponse?): Boolean =
        boot != null && (boot.isPlatformOperator || boot.permissions.contains(MANAGE))

    /** Organizaciones sobre las que este usuario puede trabajar. */
    fun organizations(boot: BootstrapResponse?): List<OrgRef> {
        if (boot == null) return emptyList()
        boot.organization?.let { return listOf(OrgRef(it.id, it.name, it.slug)) }
        return boot.events.map { it.organization }.distinctBy { it.id }.sortedBy { it.name.lowercase() }
    }

    /**
     * Organizacion en la que operar: la del evento, la del usuario, la ultima
     * elegida, o la primera disponible. Null solo si no hay ninguna.
     */
    fun resolveOrganizationId(boot: BootstrapResponse?, eventId: String?): String? {
        val fromEvent = eventId?.let { id -> boot?.events?.firstOrNull { it.id == id } }?.organization?.id
        if (fromEvent != null) return fromEvent
        boot?.organization?.id?.let { return it }
        val options = organizations(boot)
        val remembered = TeamOrgSelection.current.value
        if (remembered != null && options.any { it.id == remembered }) return remembered
        return options.firstOrNull()?.id
    }

    fun eventsOf(boot: BootstrapResponse?, organizationId: String?): List<EventCard> =
        boot?.events.orEmpty().filter { organizationId == null || it.organization.id == organizationId }

    fun organizationName(boot: BootstrapResponse?, organizationId: String?): String? {
        if (organizationId == null) return boot?.organization?.name
        return organizations(boot).firstOrNull { it.id == organizationId }?.name ?: boot?.organization?.name
    }
}

/**
 * Organizacion elegida a mano por un operador de plataforma. Vive en memoria del
 * proceso porque las firmas de las pantallas de detalle no la reciben y sin ella
 * un editor de roles no sabria a que cliente pertenece lo que edita.
 */
object TeamOrgSelection {
    private val _current = MutableStateFlow<String?>(null)
    val current: StateFlow<String?> = _current.asStateFlow()

    fun select(organizationId: String?) {
        _current.value = organizationId?.takeIf { it.isNotBlank() }
    }
}
