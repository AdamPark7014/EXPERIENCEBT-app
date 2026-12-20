package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.cliente.Hosts

/**
 * Lo único fijo que queda del catálogo (ronda 9 §1.1): qué cliente trae esta build y dónde está su copia
 * empaquetada. Todo el copy (atracciones, cifras, preguntas, beneficios) vive ahora en la ficha del cliente
 * (`assets/clientes/{host}.json` sin red; `/tenant/storefront-page` con red).
 */
object Catalogo {
    /** La Feria de Puebla: el cliente 1 y el que traen las dos builds mientras no exista la API de marketplace. */
    const val HOST_FERIA = "feriapuebla.experiencebt.com.mx"

    /** Slug del evento de la Feria, por si la ficha aún no dice cuál es el principal. */
    const val SLUG_FERIA = "feria-puebla-2027"

    /** Host del cliente de esta build (`HOST_FIJO` del flavor); la Feria si el flavor no fija uno. */
    val hostFijo: String get() = BuildConfig.HOST_FIJO.ifBlank { HOST_FERIA }

    /** Dominios propios del cliente (fuera de `*.experiencebt.com.mx`) que la build acepta. */
    val hostsExtra: List<String> get() = BuildConfig.HOSTS_EXTRA.split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }

    /** Copia empaquetada del cliente de [host] dentro de `assets/`. */
    fun copiaEmpaquetada(host: String): String = "clientes/${host.lowercase()}.json"

    fun permitido(host: String?): Boolean = Hosts.permitido(host, hostsExtra + hostFijo)
}
