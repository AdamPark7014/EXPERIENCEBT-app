package mx.experiencebt.boletos.ui.wallet

import mx.experiencebt.boletos.ui.components.linea
import mx.experiencebt.boletos.ui.components.Divisor
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Transferencia
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.cuantoFalta
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Instant

/** Fecha del evento de la orden: «sáb 20 mar 2027 · 20:00», o el rango si dura varios días. */
internal fun fechaEventoDe(o: OrdenGuardada, rango: String): String {
    val inicia = o.iniciaEn
    val variosDias = o.termina != null && rango.contains(" – ")
    return if (inicia != null && !variosDias) Fechas.diaYHora(inicia) else rango
}

/** Próximos / Pasados: dos opciones en una cápsula, la elegida sobre una placa. */
@Composable
internal fun SegmentosBoletos(proximos: Int, pasados: Int, seleccion: Int, cambiar: (Int) -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val etiquetas = listOf("Próximos" + if (proximos > 0) " · $proximos" else "", "Pasados" + if (pasados > 0) " · $pasados" else "")
    TopeLetra(1.3f) {
        Row(
            modifier.fillMaxWidth().clip(CircleShape).background(p.superficie2).padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            etiquetas.forEachIndexed { i, texto ->
                val activa = i == seleccion
                Box(
                    Modifier.weight(1f).heightIn(min = 44.dp).clip(CircleShape)
                        .then(if (activa) Modifier.background(p.fondo) else Modifier)
                        .then(if (activa && p.oscuro) Modifier.border(1.dp, p.linea, CircleShape) else Modifier)
                        .clickable(role = Role.Tab) { cambiar(i) }
                        .semantics { selected = activa },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        texto, style = MaterialTheme.typography.labelLarge, color = if (activa) p.texto else p.apagado,
                        maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 8.dp),
                    )
                }
            }
        }
    }
}

/** «Te enviaron 1 boleto»: uno por cada envío pendiente, con «Aceptar». Nunca inventa quién lo mandó. */
@Composable
internal fun AvisoRecibido(modelo: AppModelo, t: Transferencia, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val alcance = rememberCoroutineScope()
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val vence = t.vence?.let { cuantoFalta(Instant.ofEpochMilli(it)) }?.takeIf { it != "ahora" }
    val detalle = listOfNotNull(t.evento, t.lugar, vence?.let { "vence $it" }).joinToString(" · ")
    val aceptar: () -> Unit = {
        val codigo = t.codigo
        if (codigo != null && !trabajando) {
            alcance.launch {
                trabajando = true
                error = modelo.aceptarTransferencia(codigo)
                trabajando = false
                if (error == null) modelo.avisar("Boleto agregado a Mis boletos")
            }
        }
    }
    val grande = LocalDensity.current.fontScale >= 1.4f
    Column(modifier.fillMaxWidth().superficie(20.dp).padding(Medidas.m)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Modulo.Regalo.linea, null, tint = p.texto, modifier = Modifier.padding(start = Medidas.xs).size(24.dp))
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text("Te enviaron un boleto", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.semantics { heading() })
                Text(detalle, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
            if (!grande) {
                Spacer(Modifier.width(Medidas.s))
                BotonPrimario("Aceptar", onClick = aceptar, cargando = trabajando)
            }
        }
        if (grande) {
            Spacer(Modifier.height(Medidas.m))
            BotonPrimario("Aceptar", onClick = aceptar, cargando = trabajando, modifier = Modifier.fillMaxWidth())
        }
        error?.let {
            Text(
                it, style = MaterialTheme.typography.bodyMedium, color = p.error,
                modifier = Modifier.padding(top = Medidas.s).semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
    }
}

/** Un boleto en la lista: foto chica, nombre, fecha y cuántos, y el QR (o el estado si aún no hay). Plano. */
@Composable
internal fun FilaCompacta(o: OrdenGuardada, divisor: Boolean, modifier: Modifier = Modifier, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val boletos = if (o.pagada && o.accesos > 0) (if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos") else null
    TopeLetra(1.4f) {
        Column(modifier.fillMaxWidth()) {
            if (divisor) Divisor(sangria = 72.dp)
            Row(
                Modifier.fillMaxWidth().clickable(onClickLabel = "Abrir el boleto", onClick = abrir).padding(vertical = Medidas.m),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                FondoEvento(o, Modifier.size(60.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)))
                Spacer(Modifier.width(Medidas.m))
                Column(Modifier.weight(1f)) {
                    Text(o.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    // En dos renglones: juntos no caben y el punto separador quedaba suelto.
                    listOfNotNull(fechaEventoDe(o, fechasPase(o)).ifBlank { null }?.let(::fechaSinRomper), boletos)
                        .forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = p.apagado) }
                }
                Spacer(Modifier.width(Medidas.s))
                if (o.qrListo) {
                    Box(
                        Modifier.size(44.dp).clip(CircleShape).background(p.superficie2).clearAndSetSemantics { contentDescription = "Abrir el código QR" },
                        contentAlignment = Alignment.Center,
                    ) { Icon(Icons.Outlined.QrCode2, null, tint = p.texto, modifier = Modifier.size(24.dp)) }
                } else {
                    PastillaSituacion(o)
                }
            }
        }
    }
}
