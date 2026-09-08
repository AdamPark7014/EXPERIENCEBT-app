package mx.experiencebt.mobile.nav

import android.content.Intent
import android.net.Uri
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Destinos de `experiencebt://`.
 *
 *   experiencebt://plataforma
 *   experiencebt://eventos
 *   experiencebt://evento/{id}                 → consola del evento
 *   experiencebt://evento/{id}/{modulo}        → modulo de la consola (ventas, acceso, …)
 *   experiencebt://evento/{id}/acceso          → control de acceso
 *   experiencebt://evento/{id}/taquilla        → taquilla
 */
sealed class DeepLink {
    data object Platform : DeepLink()
    data object EventsHub : DeepLink()
    data class Event(val eventId: String, val module: String? = null) : DeepLink()
    data class Access(val eventId: String) : DeepLink()
    data class Pos(val eventId: String) : DeepLink()

    companion object {
        fun parse(uri: Uri): DeepLink? {
            if (uri.scheme != "experiencebt") return null
            val segments = listOfNotNull(uri.host) + uri.pathSegments.filter { it.isNotBlank() }
            if (segments.isEmpty()) return null
            return when (segments[0].lowercase()) {
                "plataforma", "platform" -> Platform
                "eventos", "events" -> EventsHub
                "evento", "event" -> {
                    val id = segments.getOrNull(1) ?: return EventsHub
                    when (segments.getOrNull(2)?.lowercase()) {
                        null -> Event(id)
                        "acceso", "access", "scan" -> Access(id)
                        "taquilla", "pos", "boxoffice" -> Pos(id)
                        else -> Event(id, segments[2].lowercase())
                    }
                }
                else -> null
            }
        }
    }
}

/**
 * Guarda el destino hasta que haya sesion y el grafo este montado. La raiz lo
 * consume una sola vez; si el usuario no tiene permiso para ese evento, la
 * consola lo dira (403 de la API), no la app a ciegas.
 */
object PendingDeepLink {
    private val _pending = MutableStateFlow<DeepLink?>(null)
    val pending: StateFlow<DeepLink?> = _pending.asStateFlow()

    fun ingest(intent: Intent?) {
        val data = intent?.data ?: return
        DeepLink.parse(data)?.let { _pending.value = it }
    }

    fun consume(): DeepLink? {
        val v = _pending.value
        _pending.value = null
        return v
    }
}
