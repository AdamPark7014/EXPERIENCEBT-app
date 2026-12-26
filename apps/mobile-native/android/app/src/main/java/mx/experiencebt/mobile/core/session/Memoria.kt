package mx.experiencebt.mobile.core.session

import java.util.concurrent.ConcurrentHashMap

/**
 * Lo último que se vio, solo en memoria: volver a una pantalla la pinta al instante y la red la actualiza después.
 * Se borra al salir de la sesión, para que la siguiente persona no vea lo de la anterior.
 */
object Memoria {
    private val vistos = ConcurrentHashMap<String, Any>()

    fun guardar(clave: String, valor: Any) {
        vistos[clave] = valor
    }

    @Suppress("UNCHECKED_CAST")
    fun <T : Any> leer(clave: String): T? = vistos[clave] as T?

    fun olvidar() = vistos.clear()
}
