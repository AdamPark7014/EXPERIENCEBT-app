package mx.experiencebt.mobile.core.scan

/**
 * Que hacer con cada codigo que ve la camara. Sin Android ni corrutinas: la regla se prueba sola.
 *
 *  - Un codigo distinto SIEMPRE se atiende, aunque el veredicto anterior siga en pantalla.
 *  - El mismo codigo se filtra [ventanaMs] desde la ultima vez que se vio (uno a uno: dos codigos a la vez en cuadro
 *    no se turnan para volver a pasar), y tambien mientras su propia peticion no tenga respuesta.
 *  - Una sola peticion a la vez. Lo leido mientras tanto espera formado y sale en cuanto hay respuesta: asi un
 *    veredicto nunca alcanza a otro y ninguna lectura se pierde.
 */
class ScanGate<T>(private val ventanaMs: Long = 2_000L, private val cupo: Int = 12) {

    enum class Paso { ENVIAR, ESPERAR, REPETIDO, NADA }

    private class Visto(var ultima: Long, var contado: Boolean = false)

    private val vistos = HashMap<String, Visto>()
    private val espera = ArrayDeque<Pair<String, T>>()
    private var enCurso: String? = null

    /**
     * Con [Paso.ENVIAR] quien llama manda [lectura] ya y al terminar pide [siguiente]. [tecleado]: la persona lo pidio
     * a proposito, no se filtra por repetido (salvo que ese mismo codigo siga sin respuesta).
     */
    @Synchronized
    fun leer(codigo: String, ahora: Long, lectura: T, tecleado: Boolean = false): Paso {
        val visto = vistos[codigo]
        val sinRespuesta = codigo == enCurso || espera.any { it.first == codigo }
        val reciente = visto != null && ahora - visto.ultima < ventanaMs
        if (sinRespuesta || (reciente && !tecleado)) {
            val v = visto ?: Visto(ahora).also { vistos[codigo] = it }
            v.ultima = ahora
            // Sigue frente a la camara: se cuenta una vez por rafaga.
            if (v.contado) return Paso.NADA
            v.contado = true
            return Paso.REPETIDO
        }
        // Fila llena: no se da por visto, la camara lo vuelve a leer enseguida.
        if (enCurso != null && espera.size >= cupo) return Paso.NADA
        vistos.entries.removeAll { ahora - it.value.ultima >= ventanaMs }
        vistos[codigo] = Visto(ahora)
        if (enCurso != null) {
            espera.addLast(codigo to lectura)
            return Paso.ESPERAR
        }
        enCurso = codigo
        return Paso.ENVIAR
    }

    /** Ya hay respuesta de la que iba en curso. Devuelve la que sigue, o null si no hay nadie formado. */
    @Synchronized
    fun siguiente(ahora: Long): T? {
        // El filtro corre desde que se ve el veredicto, no desde que se leyo: con red lenta no reenvia el mismo boleto.
        enCurso?.let { codigo -> vistos.getOrPut(codigo) { Visto(ahora) }.ultima = ahora }
        val proxima = espera.removeFirstOrNull()
        enCurso = proxima?.first
        return proxima?.second
    }

    /** Cambio la zona o el sentido: el mismo boleto vuelve a contar. */
    @Synchronized
    fun olvidar() = vistos.clear()

    /** Se perdio el permiso: lo formado ya no se manda. */
    @Synchronized
    fun vaciar() = espera.clear()
}
