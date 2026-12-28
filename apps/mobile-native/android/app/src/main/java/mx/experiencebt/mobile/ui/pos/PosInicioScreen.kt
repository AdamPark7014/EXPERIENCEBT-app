package mx.experiencebt.mobile.ui.pos

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.modulos.BuscadorVidrio
import mx.experiencebt.mobile.ui.modulos.EncabezadoCompacto
import mx.experiencebt.mobile.ui.modulos.Ficha
import mx.experiencebt.mobile.ui.modulos.FilaModulo
import mx.experiencebt.mobile.ui.modulos.Fondo
import mx.experiencebt.mobile.ui.modulos.ParDeFichas
import mx.experiencebt.mobile.ui.modulos.PortadaModulos
import mx.experiencebt.mobile.ui.modulos.altoFicha
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatTime

/** La entrada del taquillero con el turno abierto: vender, su caja, entregar boletos y la impresora. */
@Composable
internal fun PosInicioScreen(
    shift: PosShiftViewModel,
    evento: EventCard?,
    sinLeer: Int,
    onVender: () -> Unit,
    onCaja: () -> Unit,
    onBoletos: () -> Unit,
    onBuscar: (String) -> Unit,
    onAjustes: () -> Unit,
    onMensajes: () -> Unit,
    onSalir: () -> Unit,
    padding: PaddingValues,
) {
    val state by shift.state.collectAsState()
    var folio by rememberSaveable { mutableStateOf("") }
    val lista = rememberLazyListState()
    val sobreFoto by remember { derivedStateOf { lista.firstVisibleItemIndex == 0 } }
    if (sobreFoto) EbtBarraDeEstadoClara()

    val nombre = state.terminal?.name?.takeIf { it.isNotBlank() } ?: "Taquilla"
    val desde = formatTime(state.shift?.startedAt ?: state.summary?.startedAt)
    val resumen = state.summary

    EbtScreen(isRefreshing = state.summaryLoading, onRefresh = shift::refreshSummary) {
        LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 20.dp)) {
            item(key = "portada") {
                PortadaModulos(nombre, evento, linea = if (desde != null) "Turno abierto desde las $desde" else state.eventTitle, onAtras = onSalir) {
                    BuscadorVidrio(folio, { folio = it }, "Folio, nombre o correo", onBuscar = { if (folio.isNotBlank()) onBuscar(folio.trim()) })
                }
            }
            item(key = "aviso") { PosShiftBar(state = state, onRetrySync = shift::retrySync) }
            item(key = "vender") {
                Ficha(
                    "Vender", "Efectivo o tarjeta, en tres toques", onVender, fondo = Fondo.Marca, grande = true,
                    modifier = Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth().height(altoFicha() * 1.25f),
                ) {
                    Image(
                        painterResource(R.drawable.mod_boletos), contentDescription = null,
                        modifier = Modifier.align(Alignment.CenterEnd).offset(x = 6.dp).size(136.dp).rotate(-6f),
                    )
                }
            }
            item(key = "caja") {
                ParDeFichas(
                    Modifier.padding(top = 10.dp),
                    izquierda = { m ->
                        val ventas = resumen?.transactions ?: 0
                        Ficha(
                            resumen?.let { formatMoneyCorto(it.expectedCash) } ?: "Caja",
                            when { resumen == null -> "Efectivo y corte"; ventas == 0 -> "En caja. Aún sin ventas"; ventas == 1 -> "En caja. 1 venta en este turno"; else -> "En caja. ${formatInt(ventas)} ventas en este turno" },
                            onCaja, m, Fondo.Negro, grande = resumen != null,
                        )
                    },
                    derecha = { m -> Ficha("Boletos", "Buscar, entregar y reimprimir", onBoletos, m, art = R.drawable.mod_accesos) },
                )
            }
            item(key = "resto") {
                Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    FilaModulo(R.drawable.mod_recibo, "Impresora", if (state.printerConnected) "Conectada y lista" else "Sin conectar. Toca para elegirla", onAjustes)
                    FilaModulo(R.drawable.mod_chat, "Mensajes", if (sinLeer > 0) "Tienes mensajes nuevos" else "Habla con tu encargado", onMensajes, sinLeer)
                }
            }
        }
        EncabezadoCompacto(!sobreFoto, nombre)
    }
}
