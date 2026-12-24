package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant

/**
 * Tipos de cuenta, con los mismos nombres que el panel (`packages/shared/src/roles.ts`). Las de trabajo llevan lo que
 * su puesto abre en el panel; el comprador y el artista no tienen nada de trabajo.
 */
enum class Puesto(val clave: String, val nombre: String, val herramientas: List<Herramienta> = emptyList()) {
    Comprador("CUSTOMER", "Comprador"),
    Artista("ARTIST", "Artista"),
    Acceso("SCANNER", "Acceso", listOf(Herramienta.Escanear)),
    Taquilla("TAQUILLA", "Taquilla", listOf(Herramienta.Escanear)),
    Recinto("VENUE_MANAGER", "Encargado del recinto", listOf(Herramienta.Eventos, Herramienta.Aforo)),
    Organizador("PROMOTER", "Organizador", listOf(Herramienta.Eventos, Herramienta.Ventas, Herramienta.Reportes, Herramienta.Aforo)),
    Administrador("ADMIN", "Administrador del cliente", listOf(Herramienta.Eventos, Herramienta.Ventas, Herramienta.Reportes, Herramienta.Aforo)),
    Plataforma("SUPER_ADMIN", "Administración de ExperienceBT", listOf(Herramienta.Clientes, Herramienta.Eventos, Herramienta.Cuentas, Herramienta.Recintos)),
    ;

    val trabaja: Boolean get() = herramientas.isNotEmpty()

    companion object {
        fun de(clave: String?): Puesto = entries.firstOrNull { it.clave.equals(clave?.trim(), ignoreCase = true) } ?: Comprador
    }
}

/** Una sección del panel (`admin.experiencebt.com.mx`). */
enum class Herramienta(val titulo: String, val ruta: String, /** Permiso que la abre; null si basta el puesto. */ val permiso: String? = null) {
    Eventos("Eventos", "/events"),
    Ventas("Órdenes", "/orders", "order:read"),
    Reportes("Reportes", "/reports", "analytics:read"),
    Aforo("Aforo", "/access/reports", "analytics:read"),
    Escanear("Escanear", "/scanner", "ticket:scan"),
    Clientes("Clientes", "/clients"),
    Cuentas("Cuentas", "/accounting"),
    Recintos("Recintos", "/recintos"),
    ;

    val url: String get() = PANEL + ruta

    companion object {
        const val PANEL = "https://admin.experiencebt.com.mx"
    }
}

data class EventoTrabajo(val titulo: String, val inicia: Instant?, val termina: Instant?, val estacion: String?, val cliente: String?) {
    fun vigente(ahora: Instant): Boolean = (termina ?: inicia?.plus(Duration.ofHours(12)))?.isAfter(ahora) ?: true
}

/** Lo que una cuenta de trabajo tiene asignado (`GET /mobile/bootstrap`). Sin dinero: eso se ve en el panel. */
data class Trabajo(val cliente: String?, val eventos: List<EventoTrabajo>, /** Taquilla web del cliente. */ val taquilla: String? = null, val permisos: Set<String> = emptySet()) {
    /** Los que faltan o están corriendo, el más próximo primero. */
    fun vigentes(ahora: Instant): List<EventoTrabajo> = eventos.filter { it.vigente(ahora) }.sortedBy { it.inicia ?: Instant.MAX }

    /** Lo que esta cuenta sí puede abrir: su puesto, menos lo que le quitaron. En un evento basta con tenerlo en alguno. */
    fun puede(h: Herramienta): Boolean = h.permiso == null || h.permiso in permisos

    companion object {
        fun leer(o: JSONObject): Trabajo {
            val org = o.optJSONObject("organization")
            val arr = o.optJSONArray("events")
            val permisos = buildSet {
                addAll(textos(o.optJSONArray("permissions")))
                for (i in 0 until (arr?.length() ?: 0)) addAll(textos(arr!!.optJSONObject(i)?.optJSONArray("permissions")))
            }
            return Trabajo(
                permisos = permisos,
                cliente = org?.optJSONObject("tenantTheme")?.optStringOrNull("displayName") ?: org?.optStringOrNull("name"),
                taquilla = org?.optJSONObject("hosts")?.optStringOrNull("boxoffice")?.takeIf { it.endsWith(".experiencebt.com.mx") }?.let { "https://$it" },
                eventos = (0 until (arr?.length() ?: 0)).mapNotNull { i ->
                    val e = arr!!.optJSONObject(i) ?: return@mapNotNull null
                    if (e.optString("status").uppercase() == "CANCELLED") return@mapNotNull null
                    EventoTrabajo(
                        titulo = e.optStringOrNull("title") ?: return@mapNotNull null,
                        inicia = instante(e, "startsAt"), termina = instante(e, "endsAt"),
                        estacion = e.optStringOrNull("station"), cliente = e.optJSONObject("organization")?.optStringOrNull("name"),
                    )
                },
            )
        }

        private fun textos(a: JSONArray?): List<String> = (0 until (a?.length() ?: 0)).map { a!!.optString(it) }

        private fun instante(o: JSONObject, k: String): Instant? = o.optStringOrNull(k)?.let { runCatching { Instant.parse(it) }.getOrNull() }
    }
}
