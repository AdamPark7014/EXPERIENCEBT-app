package mx.experiencebt.mobile.access

import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.EventCard

/**
 * Las cuatro experiencias de la app. Un mismo login abre una u otra segun el
 * perfil; el operador de plataforma las tiene todas.
 */
enum class Surface(
    val key: String,
    val title: String,
    val tagline: String,
) {
    /** Consola de plataforma: todos los clientes, todos los eventos. */
    PLATFORM("platform", "Plataforma", "Clientes, eventos y operación de ExperienceBT"),
    /** Hub de organizador: mis eventos, cada uno con su consola. */
    EVENTS("events", "Mis eventos", "Ventas, fechas, canales, accesos y equipo"),
    /** Control de acceso en puerta. */
    ACCESS("access", "Control de acceso", "Escanear, validar y ver aforo en vivo"),
    /** Taquilla. */
    POS("pos", "Taquilla", "Vender, entrega de boletos, corte de caja e impresora"),
}

/** Donde aterriza el usuario nada mas entrar. */
sealed class Landing {
    data object Platform : Landing()
    data object EventsHub : Landing()
    /** Un solo evento y un solo oficio: directo a la operacion. */
    data class Access(val eventId: String) : Landing()
    data class Pos(val eventId: String) : Landing()
    /** Un solo evento con varios modulos: directo a sus modulos. */
    data class Event(val eventId: String) : Landing()
    /** Varios eventos pero un solo oficio: elige evento y entra a ese oficio. */
    data class PickEventFor(val surface: Surface) : Landing()
    data object Nothing : Landing()
}

/**
 * Orden de decision (el primero que aplica, manda):
 *   0. Comprador o artista → nada: su sitio es la app ExperienceBT, no esta.
 *   1. Equipo de ExperienceBT → consola de plataforma.
 *   2. SCANNER → acceso; TAQUILLA → taquilla. Con un evento, directo; con
 *      varios, primero elige.
 *   3. Cualquier otro rol: con un evento, sus modulos; con varios, hub de eventos.
 *   4. Sin eventos → pantalla "sin asignaciones" (nunca una pantalla en blanco).
 *
 * Los permisos DENTRO de cada evento no se deciden aqui: los trae cada
 * `EventCard.permissions` y los filtra `ModuleCatalog`.
 */
object SurfaceResolver {

    /** Cuentas sin puesto de trabajo: el comprador y el artista. */
    fun isPublic(boot: BootstrapResponse): Boolean = boot.user.role in setOf("CUSTOMER", "ARTIST")

    fun surfaces(boot: BootstrapResponse): List<Surface> {
        if (isPublic(boot)) return emptyList()
        if (boot.isPlatformOperator) return Surface.entries
        val out = linkedSetOf<Surface>()
        val events = boot.events
        when (boot.user.role) {
            "SCANNER" -> if (events.any { it.can("ticket:scan") }) out += Surface.ACCESS
            "TAQUILLA" -> {
                if (events.any { it.can("order:write") }) out += Surface.POS
                if (events.any { it.can("ticket:scan") }) out += Surface.ACCESS
            }
            else -> {
                if (events.isNotEmpty()) out += Surface.EVENTS
                if (events.any { it.can("order:write") }) out += Surface.POS
                if (events.any { it.can("ticket:scan") }) out += Surface.ACCESS
            }
        }
        return out.toList()
    }

    fun landing(boot: BootstrapResponse): Landing {
        if (boot.isPlatformOperator) return Landing.Platform
        val events = boot.events
        if (events.isEmpty() || isPublic(boot)) return Landing.Nothing
        return when (boot.user.role) {
            "SCANNER" -> single(events.filter { it.can("ticket:scan") }, Surface.ACCESS)
            "TAQUILLA" -> single(events.filter { it.can("order:write") }, Surface.POS)
            else -> events.singleOrNull()?.let { Landing.Event(it.id) } ?: Landing.EventsHub
        }
    }

    private fun single(candidates: List<EventCard>, surface: Surface): Landing = when {
        candidates.isEmpty() -> Landing.Nothing
        candidates.size == 1 -> when (surface) {
            Surface.ACCESS -> Landing.Access(candidates.first().id)
            Surface.POS -> Landing.Pos(candidates.first().id)
            else -> Landing.EventsHub
        }
        else -> Landing.PickEventFor(surface)
    }

    /** Eventos en los que este usuario puede operar la superficie dada. */
    fun eventsFor(boot: BootstrapResponse, surface: Surface): List<EventCard> = when (surface) {
        Surface.ACCESS -> boot.events.filter { it.can("ticket:scan") }
        Surface.POS -> boot.events.filter { it.can("order:write") }
        Surface.EVENTS, Surface.PLATFORM -> boot.events
    }
}
