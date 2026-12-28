package mx.experiencebt.mobile.ui.access

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.catalog.ModuleDef
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtIconos
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.modulos.AnilloFicha
import mx.experiencebt.mobile.ui.modulos.EncabezadoCompacto
import mx.experiencebt.mobile.ui.modulos.Ficha
import mx.experiencebt.mobile.ui.modulos.FilaModulo
import mx.experiencebt.mobile.ui.modulos.Fondo
import mx.experiencebt.mobile.ui.modulos.PortadaModulos
import mx.experiencebt.mobile.ui.modulos.RejillaModulos
import mx.experiencebt.mobile.ui.modulos.altoFicha
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent

private val ACCESOS = listOf(
    ModuleDef("zona", "Mi zona", EbtIconos.Lugar, art = R.drawable.mod_llegar),
    ModuleDef("actividad", "Actividad", EbtIconos.Historial, art = R.drawable.mod_reportes),
    ModuleDef("mensajes", "Mensajes", EbtIconos.Mensajes, art = R.drawable.mod_chat),
    ModuleDef("buscar", "Teclear código", EbtIconos.Boletos, art = R.drawable.mod_accesos),
)

/** La entrada de quien cuida una puerta: la camara primero, y cuanta gente hay. */
@Composable
internal fun AccessInicioScreen(
    vm: AccessViewModel,
    aforo: AforoViewModel,
    evento: EventCard,
    pendientes: Int,
    sinLeer: Int,
    onEscanear: () -> Unit,
    onTeclear: () -> Unit,
    /** Sin permiso para ver el aforo del recinto no hay a donde ir: la ficha cuenta lo de este telefono. */
    onAforo: (() -> Unit)?,
    onActividad: () -> Unit,
    onZona: () -> Unit,
    onMensajes: () -> Unit,
    onSalir: () -> Unit,
    padding: PaddingValues,
) {
    val state by vm.state.collectAsState()
    val vivo by aforo.state.collectAsState()
    val lista = rememberLazyListState()
    val sobreFoto by remember { derivedStateOf { lista.firstVisibleItemIndex == 0 } }
    if (sobreFoto) EbtBarraDeEstadoClara()
    val puerta = state.station.ifBlank { state.zoneName ?: "Tu puerta" }

    EbtScreen {
        LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 20.dp)) {
            item(key = "portada") { PortadaModulos(puerta, evento, linea = evento.title, onAtras = onSalir) }
            item(key = "escanear") {
                Ficha(
                    "Escanear", if (state.needsZone) "Primero elige tu zona" else "Abre la cámara al instante", if (state.needsZone) onZona else onEscanear,
                    fondo = Fondo.Escaner, grande = true,
                    modifier = Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth().height(altoFicha() * 1.6f),
                ) { Mira(Modifier.align(Alignment.TopEnd).padding(top = 26.dp, end = 28.dp).size(108.dp)) }
            }
            item(key = "aforo") {
                val zona = vivo.data?.zones?.firstOrNull { it.id != null && it.id == state.zoneId }
                val lugares = if (zona?.inside != null) zona.capacity else vivo.data?.zones?.mapNotNull { it.capacity }?.sum()
                val dentro = zona?.inside ?: vivo.data?.insideNow
                val lleno = if (dentro != null && lugares != null && lugares > 0) dentro.toDouble() / lugares else null
                val (titulo, linea) = aforoDePuerta(state, vivo.data)
                Ficha(
                    titulo, linea, onAforo, fondo = Fondo.Negro, grande = true,
                    modifier = Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = 10.dp).fillMaxWidth().height(altoFicha() * 0.86f),
                ) { if (lleno != null) AnilloFicha(lleno, formatPercent(lleno), Modifier.align(Alignment.CenterEnd).padding(end = 16.dp)) }
            }
            item(key = "accesos") {
                Column(Modifier.padding(top = 16.dp)) {
                    RejillaModulos(ACCESOS, mapOf("mensajes" to sinLeer)) {
                        when (it) { "zona" -> onZona(); "actividad" -> onActividad(); "mensajes" -> onMensajes(); else -> onTeclear() }
                    }
                }
            }
            item(key = "senal") {
                Column(Modifier.padding(top = 10.dp)) {
                    FilaModulo(
                        R.drawable.mod_escudo, "Sin señal también lee",
                        when (pendientes) { 0 -> "Lo que leas se guarda y se envía solo"; 1 -> "1 lectura guardada por enviar"; else -> "${formatInt(pendientes)} lecturas guardadas por enviar" },
                        onActividad,
                    )
                }
            }
        }
        EncabezadoCompacto(!sobreFoto, puerta)
    }
}

/** El marco de la camara, dibujado. */
@Composable
private fun Mira(modifier: Modifier) = Canvas(modifier) {
    val l = size.width
    val r = l * 0.18f
    val brazo = l * 0.32f
    val trazo = Stroke(5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
    for (dx in listOf(false, true)) for (dy in listOf(false, true)) {
        fun x(v: Float) = if (dx) l - v else v
        fun y(v: Float) = if (dy) l - v else v
        drawPath(Path().apply { moveTo(x(0f), y(brazo)); lineTo(x(0f), y(r)); quadraticTo(x(0f), y(0f), x(r), y(0f)); lineTo(x(brazo), y(0f)) }, Color.White, style = trazo)
    }
    drawLine(Color(0xFF5FF0C0), Offset(l * 0.1f, l / 2), Offset(l * 0.9f, l / 2), 3.dp.toPx(), StrokeCap.Round)
}
