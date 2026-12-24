package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.cliente.Hosts

/**
 * Lo único fijo que queda del catálogo (ronda 9 §1.1): qué cliente trae esta build y dónde está su copia
 * empaquetada. Todo el copy (atracciones, cifras, preguntas, beneficios) vive ahora en la ficha del cliente
 * (`assets/clientes/{host}.json` sin red; `/tenant/storefront-page` con red).
 */
object Catalogo {
    /** La Feria de Puebla: el cliente 1. */
    const val HOST_FERIA = "feriapuebla.experiencebt.com.mx"

    /** Slug del evento de la Feria, por si la ficha aún no dice cuál es el principal. */
    const val SLUG_FERIA = "feria-puebla-2027"

    /** App ExperienceBT: eventos de todos los clientes. Si no, la app de un solo cliente. */
    val marketplace: Boolean get() = BuildConfig.MODO == "marketplace"

    /** Host de un enlace viejo que no dice de qué cliente es: entonces solo existía la Feria. */
    val hostSinDecir: String get() = if (marketplace) HOST_FERIA else hostFijo

    /** Host del cliente de esta build (`HOST_FIJO` del flavor); la Feria si el flavor no fija uno. En la app ExperienceBT, el de la plataforma. */
    val hostFijo: String get() = BuildConfig.HOST_FIJO.ifBlank { HOST_FERIA }

    /** Dominios propios del cliente (fuera de `*.experiencebt.com.mx`) que la build acepta. */
    val hostsExtra: List<String> get() = BuildConfig.HOSTS_EXTRA.split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }

    /** Copia empaquetada del cliente de [host] dentro de `assets/`. */
    fun copiaEmpaquetada(host: String): String = "clientes/${host.lowercase()}.json"

    fun permitido(host: String?): Boolean = Hosts.permitido(host, hostsExtra + hostFijo)
}
