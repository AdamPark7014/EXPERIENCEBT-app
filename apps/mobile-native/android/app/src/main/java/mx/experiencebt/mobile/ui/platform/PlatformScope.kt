package mx.experiencebt.mobile.ui.platform

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import mx.experiencebt.mobile.core.model.EventCard

/**
 * Cliente sobre el que trabaja la consola ahora mismo.
 *
 * Vive fuera de las pantallas porque lo comparten cinco: Inicio, Ordenes,
 * Liquidaciones, Reportes y Auditoria. Cambiarlo en una lo cambia en todas, que
 * es justo lo que espera quien opera la plataforma: "ensename lo de este
 * cliente" y todo el tablero le sigue.
 *
 * `null` significa "sin cliente elegido": vale para lo que la API resuelve sola
 * (cuando el token ya trae organizacion) y es lo que dispara el aviso de
 * "elige un cliente" cuando no.
 */
object PlatformScope {

    private val _orgs = MutableStateFlow<List<ScopeOrg>>(emptyList())
    val orgs: StateFlow<List<ScopeOrg>> = _orgs.asStateFlow()

    /** Lo que se escribio en el buscador de modulos y se busca en Ventas. */
    private var ventaBuscada: String? = null
    fun buscarVenta(texto: String) { ventaBuscada = texto }
    fun tomarBusqueda(): String? = ventaBuscada.also { ventaBuscada = null }

    private val _selected = MutableStateFlow<String?>(null)
    val selected: StateFlow<String?> = _selected.asStateFlow()

    private var boundUserId: String? = null

    /**
     * Ata el alcance a la cuenta que abrio la consola. Si entra otra persona en
     * el mismo dispositivo, no hereda el cliente que dejo elegido la anterior.
     */
    fun bind(userId: String?) {
        if (userId == boundUserId) return
        boundUserId = userId
        _orgs.value = emptyList()
        _selected.value = null
    }

    /** Semilla offline: las organizaciones que ya vienen en el bootstrap. */
    fun seed(events: List<EventCard>) {
        if (events.isEmpty()) return
        merge(events.map { ScopeOrg(it.organization.id, it.organization.name) })
    }

    /** Lista real de clientes, cuando `admin/platform/clients` ya respondio. */
    fun merge(incoming: List<ScopeOrg>) {
        if (incoming.isEmpty()) return
        val byId = LinkedHashMap<String, ScopeOrg>()
        _orgs.value.forEach { byId[it.id] = it }
        incoming.forEach { byId[it.id] = it }
        _orgs.value = byId.values.sortedBy { it.name.lowercase() }
    }

    fun select(organizationId: String?) {
        _selected.value = organizationId
    }

    fun nameOf(organizationId: String?): String? =
        organizationId?.let { id -> _orgs.value.firstOrNull { it.id == id }?.name }

    /** Al cerrar sesion: la siguiente cuenta no hereda el alcance de la anterior. */
    fun reset() {
        boundUserId = null
        _orgs.value = emptyList()
        _selected.value = null
    }
}
