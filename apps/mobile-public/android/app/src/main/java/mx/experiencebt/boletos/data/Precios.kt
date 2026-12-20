package mx.experiencebt.boletos.data

import org.json.JSONObject
import kotlin.math.abs

/**
 * Total real de una compra, tal como lo calcula la API (`POST /pricing/calculate-cart`, montos en cadena):
 * `total = subtotal + cargos + iva − descuento`. Es lo único que la app enseña como «Total» y en «Pagar $N».
 */
data class Desglose(
    val cantidad: Int,
    val subtotal: Double,
    val cargos: Double,
    val iva: Double,
    val descuento: Double,
    val total: Double,
) {
    /** Hay algo más que el precio de los boletos: se enseña la lista «Resumen» bajo la tarjeta del boleto. */
    val conExtras: Boolean get() = cargos > 0.004 || iva > 0.004 || descuento > 0.004

    /** El total de la orden creada no coincide con el que se enseñó (tolerancia de un centavo). */
    fun difiereDe(otro: Double): Boolean = abs(total - otro) > 0.01

    companion object {
        fun deApi(o: JSONObject, cantidad: Int): Desglose = Desglose(
            cantidad = cantidad,
            subtotal = o.monto("subtotal"),
            cargos = o.monto("fees"),
            iva = o.monto("taxes"),
            descuento = o.monto("discount"),
            total = o.monto("total"),
        )
    }
}

/** Monto que la API manda como cadena («50.00») o número; 0 si no viene. */
internal fun JSONObject.monto(key: String): Double =
    if (!has(key) || isNull(key)) 0.0 else optString(key).toDoubleOrNull() ?: 0.0

/** Igual que [monto], pero null si el campo no viene. */
internal fun JSONObject.montoONull(key: String): Double? =
    if (!has(key) || isNull(key)) null else optString(key).toDoubleOrNull()
