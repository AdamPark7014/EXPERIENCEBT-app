package mx.experiencebt.mobile.core.pos

import java.util.UUID

/*
 * La cuenta del cobro, sin pantalla ni red. Todo en centavos enteros: con decimales, 3 x 33.10 no da 99.30 y un pago
 * exacto se leeria como «falta un centavo».
 */

fun aCentavos(pesos: Double): Long = Math.round(pesos * 100)

/** Con cuanto paga en efectivo. */
sealed interface PosRecibido {
    /** Lo justo: sigue al total aunque cambie la cantidad. */
    data object Exacto : PosRecibido
    data class Billete(val pesos: Int) : PosRecibido
    /** Lo tecleado, tal cual: "", "150", "150.5". */
    data class Otro(val texto: String = "") : PosRecibido
}

data class PosCobro(
    val total: Long,
    val metodo: String,
    val recibido: PosRecibido = PosRecibido.Exacto,
    val tarjeta4: String = "",
    val autorizacion: String = "",
    val pinGerente: String = "",
) {
    /** Null mientras no se ha tecleado nada. */
    val recibidoCentavos: Long?
        get() = when (recibido) {
            PosRecibido.Exacto -> total
            is PosRecibido.Billete -> recibido.pesos * 100L
            is PosRecibido.Otro -> recibido.texto.toDoubleOrNull()?.let(::aCentavos)
        }

    /** Lo que se regresa; null si todavia no alcanza. */
    val cambio: Long? get() = recibidoCentavos?.minus(total)?.takeIf { it >= 0 }
    val falta: Long? get() = recibidoCentavos?.let { total - it }?.takeIf { it > 0 }

    val completo: Boolean
        get() = when (metodo) {
            PosPayment.CASH -> cambio != null
            PosPayment.CARD -> tarjeta4.length == 4 && autorizacion.isNotBlank()
            PosPayment.COMP -> pinGerente.isNotBlank()
            else -> true
        }
}

/** Los dos billetes que mas probablemente entrega: el siguiente cien y el siguiente quinientos o mil. */
fun billetesPara(total: Long): List<Int> {
    if (total <= 0) return emptyList()
    val sobre = { paso: Long -> ((total / (paso * 100) + 1) * paso).toInt() }
    return listOfNotNull(50.takeIf { total < 5_000 }, sobre(100), sobre(500), sobre(1_000)).distinct().take(2)
}

/**
 * La clave con la que el servidor reconoce una venta ya registrada.
 *
 * Si el cobro fallo sin saber si entro (el servidor trono o contesto algo ilegible) y el cajero vuelve a cobrar LO
 * MISMO, va con la misma clave: si la primera si entro, no nace una segunda orden. Si cambio algo, o el servidor dijo
 * claramente que no, es otra venta.
 */
class PosClaveDeVenta(private val nueva: () -> String = { UUID.randomUUID().toString() }) {
    private var firma: Any? = null
    private var clave: String? = null

    fun para(venta: Any): String {
        clave?.takeIf { firma == venta }?.let { return it }
        return nueva().also {
            firma = venta
            clave = it
        }
    }

    /** `http` null = no hubo respuesta que leer. Devuelve si es seguro que la venta NO quedo. */
    fun fallo(http: Int?): Boolean {
        val seguro = http != null && http in 400..499 && http != 408 && http != 409 && http != 429
        if (seguro) cerrar()
        return seguro
    }

    fun cerrar() {
        firma = null
        clave = null
    }
}
