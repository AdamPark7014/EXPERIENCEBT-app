package mx.experiencebt.mobile.ui.platform

import android.util.Patterns
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSwitch
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/*
 * Ayudar a quien compro: mandarle otra vez sus boletos, corregirle el correo o cancelar lo que quedo sin pagar.
 * Igual en la consola y dentro de un evento, con las mismas reglas que el panel. Espejo de `OrdenSoporte.swift`.
 */

/** La taquilla guarda un correo interno cuando el comprador no da el suyo: no le dice nada a nadie. */
private const val CORREO_DE_CAJA = "@pos.boletera.local"

data class OrdenSoporte(
    val id: String,
    val nombre: String?,
    val correo: String?,
    val telefono: String?,
    /** Pagada: tiene boletos que mandar. */
    val conBoletos: Boolean,
    /** Ya entro al evento: sus boletos no se vuelven a mandar sin insistir. */
    val yaEntro: Boolean,
    val cancelable: Boolean,
) {
    companion object {
        fun de(m: Map<String, Any?>): OrdenSoporte {
            fun texto(k: String) = JsonMaps.str(m, k).ifBlank { null }
            val estado = JsonMaps.str(m, "status").uppercase()
            return OrdenSoporte(
                id = JsonMaps.str(m, "id"), nombre = texto("buyerName"), telefono = texto("buyerPhone"),
                correo = texto("buyerEmail")?.takeUnless { it.endsWith(CORREO_DE_CAJA) },
                conBoletos = estado == "COMPLETED" || estado == "PARTIALLY_REFUNDED",
                yaEntro = JsonMaps.bool(m, "emailDeliveryBlocked") == true,
                // Con `refundOptions` si se cobro: cancelarla la sacaria del dinero por devolver.
                cancelable = (estado == "PENDING" || estado == "FAILED") && JsonMaps.map(m, "refundOptions").isEmpty(),
            )
        }
    }
}

private enum class Ayuda { Reenviar, Corregir, Cancelar }

@Composable
internal fun TarjetaComprador(orden: OrdenSoporte, organizationId: String?, puede: Boolean, onCambio: () -> Unit, modifier: Modifier = Modifier) {
    var hoja by rememberSaveable { mutableStateOf<Ayuda?>(null) }
    var hecho by rememberSaveable { mutableStateOf<String?>(null) }
    val conCorreo = orden.correo != null
    EbtCard(modifier) {
        EbtSectionHeader("Comprador", trailing = { if (puede) EbtTextButton(if (conCorreo) "Corregir correo" else "Agregar correo", { hoja = Ayuda.Corregir }) })
        PlatformField("Nombre", orden.nombre ?: "Sin nombre")
        PlatformField("Correo", orden.correo ?: "No lo dejó")
        PlatformField("Teléfono", orden.telefono)
        if (orden.yaEntro) Text("Ya entró al evento: sus boletos no se reenvían solos.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, modifier = Modifier.padding(top = 6.dp))
        if (puede && conCorreo && orden.conBoletos) {
            EbtSecondaryButton("Reenviar boletos", { hoja = Ayuda.Reenviar }, Modifier.fillMaxWidth().padding(top = EbtDimens.Gap))
        }
        if (puede && orden.cancelable) {
            EbtDangerButton("Cancelar compra", { hoja = Ayuda.Cancelar }, Modifier.fillMaxWidth().padding(top = EbtDimens.Gap))
        }
        hecho?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Success, modifier = Modifier.padding(top = EbtDimens.GapSmall)) }
    }
    hoja?.let { cual ->
        HojaAyuda(cual, orden, organizationId, onCerrar = { hoja = null }) { texto ->
            hoja = null
            hecho = texto
            onCambio()
        }
    }
}

@Composable
private fun HojaAyuda(cual: Ayuda, orden: OrdenSoporte, organizationId: String?, onCerrar: () -> Unit, onHecho: (String) -> Unit) {
    val alcance = rememberCoroutineScope()
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var correo by rememberSaveable { mutableStateOf(orden.correo.orEmpty()) }
    // A quien ya entro no se le mandan de paso: eso se pide aparte.
    val puedeMandar = orden.conBoletos && !orden.yaEntro
    var mandar by rememberSaveable { mutableStateOf(puedeMandar) }
    val nuevo = correo.trim().lowercase()
    val valido = Patterns.EMAIL_ADDRESS.matcher(nuevo).matches()

    fun correr(texto: String, accion: suspend PlatformRepository.() -> Unit) {
        if (trabajando) return
        trabajando = true
        error = null
        alcance.launch {
            val r = attempt { PlatformRepository().accion() }
            trabajando = false
            if (r.isSuccess) onHecho(texto) else error = r.exceptionOrNull()?.toUserMessage()
        }
    }

    EbtHoja(
        titulo = when (cual) {
            Ayuda.Reenviar -> "Reenviar boletos"
            Ayuda.Corregir -> if (orden.correo == null) "Agregar correo" else "Corregir correo"
            Ayuda.Cancelar -> "Cancelar compra"
        },
        accion = when (cual) {
            Ayuda.Reenviar -> if (orden.yaEntro) "Reenviar de todos modos" else "Reenviar"
            Ayuda.Corregir -> if (mandar) "Guardar y enviar boletos" else "Guardar"
            Ayuda.Cancelar -> "Sí, cancelar compra"
        },
        activa = cual != Ayuda.Corregir || (valido && nuevo != orden.correo?.lowercase()),
        cargando = trabajando, peligro = cual == Ayuda.Cancelar, onCerrar = onCerrar,
        onAccion = {
            when (cual) {
                Ayuda.Reenviar -> correr("Boletos enviados a ${orden.correo}.") { reenviarBoletos(orden.id, organizationId, orden.yaEntro) }
                Ayuda.Corregir -> correr(if (mandar) "Correo guardado y boletos enviados a $nuevo." else "Correo guardado: $nuevo.") { corregirCorreo(orden.id, organizationId, nuevo, mandar) }
                Ayuda.Cancelar -> correr("Compra cancelada.") { cancelarOrden(orden.id, organizationId) }
            }
        },
    ) {
        Column {
            when (cual) {
                Ayuda.Reenviar -> Texto(
                    if (orden.yaEntro) "Esta persona ya entró al evento. Se mandan otra vez a ${orden.correo} y queda en la auditoría."
                    else "Se mandan otra vez a ${orden.correo}. Si no es su correo, corrígelo primero.",
                )
                Ayuda.Corregir -> {
                    EbtTextField(
                        correo, { correo = it.take(254) }, "Correo del comprador", Modifier.fillMaxWidth(), enabled = !trabajando,
                        error = if (correo.isNotBlank() && !valido) "Revisa el correo" else null, keyboardType = KeyboardType.Email, imeAction = ImeAction.Done,
                    )
                    if (puedeMandar) Row(
                        Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall).heightIn(min = EbtDimens.Touch).clickable(enabled = !trabajando, role = Role.Switch) { mandar = !mandar },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Enviarle ahí sus boletos", Modifier.weight(1f).padding(end = 12.dp), style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
                        EbtSwitch(mandar, onCheckedChange = null)
                    }
                }
                Ayuda.Cancelar -> Texto("Quedó sin pagar. Úsalo si la persona ya no la va a terminar; no se puede deshacer.")
            }
            error?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger, modifier = Modifier.padding(top = 8.dp)) }
        }
    }
}

@Composable
private fun Texto(t: String) = Text(t, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted)
