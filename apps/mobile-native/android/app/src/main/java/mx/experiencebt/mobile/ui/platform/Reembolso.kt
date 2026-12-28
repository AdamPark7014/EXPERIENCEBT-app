package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.util.formatInt
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.util.folio
import mx.experiencebt.mobile.ui.util.formatMoney

/*
 * El reembolso, igual en la consola y dentro de un evento. La regla es de Adam: se devuelve todo menos el cargo por
 * servicio, y todo si el evento se cancela o se cobro sin entregar boleto. La cuenta la hace la API (`refundOptions`);
 * aqui solo se ensena. Espejo de `Reembolso.swift`.
 */

private const val LO_PIDIO = "CUSTOMER_REQUEST"
private const val SIN_BOLETO = "TICKET_NOT_RECEIVED"
private const val CANCELADO = "EVENT_CANCELLED"

/** Lo que la API guarda como motivo, en palabras. Lo que alguien escribio a mano se queda como esta. */
internal fun motivoReembolso(motivo: String?): String? = when (motivo?.trim()?.uppercase()) {
    null, "" -> null
    LO_PIDIO -> "Lo pidió el comprador"
    SIN_BOLETO -> "Se cobró sin entregar boletos"
    CANCELADO -> "Evento cancelado"
    else -> motivo.trim()
}

/** Lo que se devolveria de una orden. Sin [monto], la API todavia no dice cuanto y no se promete nada. */
data class OpcionesReembolso(
    val disponible: Boolean,
    val pendiente: Boolean,
    val monto: Double? = null,
    val cargo: Double = 0.0,
    val montoConCargo: Double? = null,
    val motivoFijo: String? = null,
) {
    companion object {
        fun de(orden: Map<String, Any?>): OpcionesReembolso {
            val pedido = JsonMaps.list(orden, "refunds").any { JsonMaps.str(it, "status").uppercase() in setOf("PENDING", "PROCESSING") }
            if ("refundOptions" !in orden) {
                val cobrada = JsonMaps.str(orden, "status").uppercase() in setOf("COMPLETED", "PARTIALLY_REFUNDED")
                return OpcionesReembolso(disponible = cobrada && !pedido, pendiente = pedido)
            }
            val o = JsonMaps.map(orden, "refundOptions")
            val monto = JsonMaps.num(o, "amount")
            val conCargo = JsonMaps.num(o, "amountWithFee")
            val pendiente = pedido || JsonMaps.bool(o, "pending") == true
            return OpcionesReembolso(
                disponible = !pendiente && maxOf(monto ?: 0.0, conCargo ?: 0.0) > 0,
                pendiente = pendiente, monto = monto, cargo = JsonMaps.num(o, "keptFee") ?: 0.0, montoConCargo = conCargo,
                motivoFijo = JsonMaps.str(o, "forcedReason").ifBlank { null },
            )
        }
    }
}

/** Por que no hay boton. `null` si no hay nada que explicar. */
internal fun OpcionesReembolso.aviso(): String? = when {
    pendiente -> "Ya hay un reembolso en camino. El estado cambia cuando el banco responde."
    else -> null
}

/** Cuanto se devuelve y por que. El monto cambia con el motivo antes de confirmar. */
@Composable
internal fun HojaReembolso(
    opciones: OpcionesReembolso, publicId: String, moneda: String?, cargando: Boolean, error: String?,
    onCerrar: () -> Unit, onConfirmar: (Map<String, String>) -> Unit,
) {
    var motivo by rememberSaveable { mutableStateOf(LO_PIDIO) }
    var texto by rememberSaveable { mutableStateOf("") }
    val conMonto = opciones.monto != null
    val elegido = opciones.motivoFijo ?: motivo
    val conCargo = elegido != LO_PIDIO
    val monto = if (opciones.motivoFijo == null && conCargo) opciones.montoConCargo else opciones.monto
    val limpio = texto.trim()
    val cuanto = monto?.let { formatMoney(it, moneda) }

    EbtHoja(
        titulo = "Reembolsar ${folio(publicId)}",
        accion = if (cuanto != null) "Devolver $cuanto" else "Pedir reembolso",
        activa = if (conMonto) (monto ?: 0.0) > 0 else limpio.length in 3..120,
        cargando = cargando, peligro = true, onCerrar = onCerrar,
        onAccion = {
            // Una API que no manda `refundOptions` tampoco conoce `reasonCode`: solo recibe el texto.
            onConfirmar(if (conMonto) buildMap { put("reasonCode", elegido); if (limpio.isNotEmpty()) put("notes", limpio) } else mapOf("reason" to limpio))
        },
    ) {
        Column {
            if (cuanto != null) {
                EbtCifraPrincipal(
                    label = "Se devuelve", value = cuanto, oscura = true,
                    detalle = when {
                        elegido == CANCELADO -> "Todo, también el cargo: el evento se canceló"
                        conCargo -> "Todo, también el cargo: no hubo boletos"
                        opciones.cargo > 0 -> "El cargo por servicio de ${formatMoney(opciones.cargo, moneda)} no se devuelve"
                        else -> "Esta compra no tuvo cargo por servicio"
                    },
                )
            }
            if (conMonto && opciones.motivoFijo == null) {
                Column(Modifier.padding(top = 12.dp)) {
                    Motivo("Lo pidió el comprador", "Todo menos el cargo por servicio", motivo == LO_PIDIO, !cargando) { motivo = LO_PIDIO }
                    Motivo("Se cobró sin entregar boletos", "Todo, también el cargo", motivo == SIN_BOLETO, !cargando) { motivo = SIN_BOLETO }
                }
            }
            EbtTextField(
                texto, { texto = it.take(if (conMonto) 500 else 120) }, if (conMonto) "Nota (opcional)" else "Motivo",
                Modifier.fillMaxWidth().padding(top = 12.dp), singleLine = !conMonto, enabled = !cargando,
                hint = "Queda en la auditoría a tu nombre.",
            )
            if (error != null) Text(error, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger, modifier = Modifier.padding(top = 8.dp))
        }
    }
}

@Composable
private fun Motivo(nombre: String, detalle: String, puesto: Boolean, activo: Boolean, onElegir: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 60.dp).selectable(selected = puesto, enabled = activo, role = Role.RadioButton, onClick = onElegir),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(puesto, onClick = null, modifier = Modifier.size(28.dp), colors = RadioButtonDefaults.colors(selectedColor = EbtColors.Paper, unselectedColor = EbtColors.Muted))
        Column(Modifier.weight(1f).padding(start = 12.dp)) {
            Text(nombre, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            Text(detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
    }
}

/** Dinero de alguien que ya pago y espera a una persona. Va antes que cualquier otro pendiente. */
data class PorDevolver(val titulo: String, val linea: String, val urgente: Boolean = true, val orden: String? = null, val evento: String? = null)

/** `GET admin/platform/money-waiting`: cobros sin boleto, eventos cancelados sin devolver y reembolsos por hacer en el banco. */
internal fun parsePorDevolver(m: Map<String, Any?>): List<PorDevolver> = buildList {
    JsonMaps.list(m, "unfulfilled").forEach { o ->
        add(PorDevolver(JsonMaps.str(o, "eventTitle"), "Se cobraron ${formatMoney(JsonMaps.num(o, "amount"), "MXN")} sin entregar boletos", orden = JsonMaps.str(o, "orderId")))
    }
    JsonMaps.list(m, "cancelled").forEach { e ->
        val n = JsonMaps.int(e, "orders") ?: 0
        val faltan = if (n == 1) "falta devolver 1 compra" else "faltan devolver ${formatInt(n)} compras"
        add(PorDevolver(JsonMaps.str(e, "eventTitle"), "Evento cancelado: $faltan", evento = JsonMaps.str(e, "eventId")))
    }
    val banco = JsonMaps.map(m, "atBank")
    val n = JsonMaps.int(banco, "orders") ?: 0
    if (n > 0) add(PorDevolver(if (n == 1) "1 reembolso por hacer en el banco" else "${formatInt(n)} reembolsos por hacer en el banco", formatMoney(JsonMaps.num(banco, "amount"), "MXN"), urgente = false))
}
