package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.data.cliente.Cartelera
import org.json.JSONObject
import java.time.Duration
import java.time.Instant

/**
 * Tipos de cuenta, con los mismos nombres que el panel (`packages/shared/src/roles.ts`). Las de trabajo abren los
 * módulos de su puesto (`EquipoVista`, módulo `:equipo`); el comprador y el artista no tienen nada de trabajo.
 */
enum class Puesto(val clave: String, val nombre: String) {
    Comprador("CUSTOMER", "Comprador"),
    Artista("ARTIST", "Artista"),
    Acceso("SCANNER", "Acceso"),
    Taquilla("TAQUILLA", "Taquilla"),
    Recinto("VENUE_MANAGER", "Encargado del recinto"),
    Organizador("PROMOTER", "Organizador"),
    Administrador("ADMIN", "Administrador del cliente"),
    Plataforma("SUPER_ADMIN", "Administración de ExperienceBT"),
    ;

    val trabaja: Boolean get() = this != Comprador && this != Artista

    companion object {
        fun de(clave: String?): Puesto = entries.firstOrNull { it.clave.equals(clave?.trim(), ignoreCase = true) } ?: Comprador
    }
}

data class EventoTrabajo(val titulo: String, val inicia: Instant?, val termina: Instant?, val estacion: String?, val cliente: String?, val zona: String? = null, val imagen: String? = null) {
    fun vigente(ahora: Instant): Boolean = (termina ?: inicia?.plus(Duration.ofHours(12)))?.isAfter(ahora) ?: true
}

/** Lo que una cuenta de trabajo tiene asignado (`GET /mobile/bootstrap`). */
data class Trabajo(val cliente: String?, val eventos: List<EventoTrabajo>) {
    /** Los que faltan o están corriendo, el más próximo primero. */
    fun vigentes(ahora: Instant): List<EventoTrabajo> = eventos.filter { it.vigente(ahora) }.sortedBy { it.inicia ?: Instant.MAX }

    companion object {
        /** `host`: contra el que se completan los carteles que llegan sin dominio. */
        fun leer(o: JSONObject, host: String = ""): Trabajo {
            val org = o.optJSONObject("organization")
            val arr = o.optJSONArray("events")
            return Trabajo(
                cliente = org?.optJSONObject("tenantTheme")?.optStringOrNull("displayName") ?: org?.optStringOrNull("name"),
                eventos = (0 until (arr?.length() ?: 0)).mapNotNull { i ->
                    val e = arr!!.optJSONObject(i) ?: return@mapNotNull null
                    if (e.optString("status").uppercase() == "CANCELLED") return@mapNotNull null
                    EventoTrabajo(
                        titulo = e.optStringOrNull("title") ?: return@mapNotNull null,
                        zona = e.optStringOrNull("timezone"),
                        imagen = e.optStringOrNull("image")?.takeIf { host.isNotBlank() || !it.startsWith("/") }?.let { Cartelera.absoluta(it, host) },
                        inicia = instante(e, "startsAt"), termina = instante(e, "endsAt"),
                        estacion = e.optStringOrNull("station"), cliente = e.optJSONObject("organization")?.optStringOrNull("name"),
                    )
                },
            )
        }

        private fun instante(o: JSONObject, k: String): Instant? = o.optStringOrNull(k)?.let { runCatching { Instant.parse(it) }.getOrNull() }
    }
}
