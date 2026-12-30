package mx.experiencebt.mobile.ui.pos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import mx.experiencebt.mobile.core.pos.PosPendingSale
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.folio
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatTime

/**
 * El dinero que esta caja ya cobro y todavia no cuadra con el sistema: lo que espera la red, lo que el servidor no
 * acepto y lo que ya entro pero no tiene sus boletos en papel.
 */
@Composable
fun HojaVentasGuardadas(state: PosShiftUiState, shift: PosShiftViewModel, onCerrar: () -> Unit) {
    val hayPorEnviar = state.pending > 0
    EbtHoja(
        titulo = "Ventas guardadas",
        accion = if (hayPorEnviar) "Enviar ahora" else "Listo",
        activa = !hayPorEnviar || state.online,
        cargando = state.syncing,
        onAccion = {
            if (hayPorEnviar) shift.retrySync()
            else {
                shift.quitarRegistradas(state.registradas.map { it.orderId }.toSet())
                onCerrar()
            }
        },
        onCerrar = onCerrar,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
            if (!hayPorEnviar && state.registradas.isEmpty()) Texto("No queda ninguna venta por resolver.")
            state.pendingSales.filter { it.rejected }.forEach { Rechazada(it) { shift.descartarVenta(it.id) } }
            state.registradas.forEach { venta ->
                var aviso by remember(venta.orderId) { mutableStateOf<String?>(null) }
                var imprimiendo by remember(venta.orderId) { mutableStateOf(false) }
                EbtCard {
                    Titulo("Ya quedó registrada", EbtColors.Success)
                    Texto(listOfNotNull(venta.label, "Folio ${folio(venta.folio)}").joinToString(" · "))
                    aviso?.let { Texto(it, EbtColors.Danger) }
                    EbtSecondaryButton(
                        if (imprimiendo) "Imprimiendo…" else "Imprimir boletos",
                        onClick = {
                            imprimiendo = true
                            shift.printOrder(venta.orderId) { error ->
                                imprimiendo = false
                                aviso = error
                                if (error == null) shift.quitarRegistradas(setOf(venta.orderId))
                            }
                        },
                        modifier = Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall),
                        enabled = !imprimiendo,
                    )
                }
            }
            state.pendingSales.filterNot { it.rejected }.forEach { venta ->
                EbtCard {
                    Titulo("Por enviar", EbtColors.Warning)
                    Texto(descripcion(venta))
                }
            }
        }
    }
}

@Composable
private fun Rechazada(venta: PosPendingSale, onQuitar: () -> Unit) {
    var quitando by rememberSaveable(venta.id) { mutableStateOf(false) }
    val monto = venta.total?.takeIf { it > 0 }?.let(::formatMoneyCorto)
    EbtCard {
        Titulo("El sistema no la registró", EbtColors.Danger)
        Texto(descripcion(venta))
        venta.lastError?.let { Texto(it, EbtColors.Danger) }
        if (!quitando) {
            EbtSecondaryButton("Quitar de la lista", { quitando = true }, Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall))
        } else {
            // Quitarla borra el unico rastro de ese cobro: primero el dinero, luego la lista.
            Texto(if (monto != null) "Quítala solo si ya devolviste $monto al cliente." else "Se quita y no se emite ningún boleto.")
            Row(Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtSecondaryButton("Conservar", { quitando = false }, Modifier.weight(1f))
                EbtDangerButton(if (monto != null) "Ya devolví $monto" else "Quitar", onQuitar, Modifier.weight(1f))
            }
        }
    }
}

private fun descripcion(venta: PosPendingSale): String = listOfNotNull(
    venta.label,
    venta.total?.takeIf { it > 0 }?.let(::formatMoneyCorto),
    formatTime(venta.createdAt),
    "Ref. ${venta.reference}",
).joinToString(" · ")

@Composable
private fun Titulo(texto: String, color: androidx.compose.ui.graphics.Color) =
    Text(texto, style = MaterialTheme.typography.titleMedium, color = color)

@Composable
private fun Texto(texto: String, color: androidx.compose.ui.graphics.Color = EbtColors.Muted) =
    Text(texto, style = MaterialTheme.typography.bodyMedium, color = color)
