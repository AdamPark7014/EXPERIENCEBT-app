package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.RespaldoEvento
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * Pestaña Comprar de un cliente con un solo evento: qué evento es, en compacto, y los mismos boletos que su pantalla. Elegir y pagar es igual en los dos lados.
 */
@Composable
fun PantallaBoletos(modelo: AppModelo, verBoleto: (String) -> Unit) {
    val carga by modelo.carga.collectAsStateWithLifecycle()
    when (val c = carga) {
        is Carga.Listo -> ConCompra(modelo, c, verBoleto) { flujo ->
            Column(Modifier.fillMaxSize()) {
                val cat = modelo.catalogo
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = Medidas.margen).padding(bottom = Medidas.xl),
                ) {
                    TituloGrande("Boletos")
                    QueEvento(c.evento, cat)
                    AvisosDeVenta(modelo, c)
                    FilasBoletos(flujo)
                    if (modelo.activoEsPrincipal && cat.beneficios.isNotEmpty()) Beneficios(cat.beneficios)
                }
                BarraEleccion(flujo, elegir = if (flujo.mapa != null) ({ flujo.abrirLugares(null) }) else null)
            }
        }
        is Carga.Error -> Column(Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = Medidas.margen)) {
            TituloGrande("Boletos")
            ErrorEvento(c, modelo::recargar)
        }
        Carga.Cargando -> Column(Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = Medidas.margen)) {
            TituloGrande("Boletos")
            EsqueletoBoletos()
        }
    }
}

/** Qué evento se compra: su foto, cuándo es y dónde. */
@Composable
private fun QueEvento(e: Evento, cat: EventoCatalogo) {
    val p = LocalPaleta.current
    val forma = Modifier.size(96.dp).clip(RoundedCornerShape(Medidas.radioTarjeta))
    val cuando = e.inicia?.let { i ->
        val varios = e.termina != null && Fechas.diaDe(e.termina, esFin = true) != Fechas.diaDe(i)
        if (varios) Fechas.rango(i, e.termina) else Fechas.larga(i)
    }
    val donde = listOfNotNull(e.extra.sede?.nombre, e.extra.sede?.ciudad).filter { it.isNotBlank() }.distinct().joinToString(", ")
    Row(
        Modifier.fillMaxWidth().padding(bottom = Medidas.l).semantics(mergeDescendants = true) { },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ImagenCliente(e.extra.banner ?: e.extra.imagen ?: cat.portada, null, forma) { RespaldoEvento(e.titulo, forma) }
        Spacer(Modifier.width(Medidas.l))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (cuando != null) Text(cuando, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            if (donde.isNotEmpty()) Text(donde, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** No cargó el evento: qué pasó y volver a intentar. */
@Composable
internal fun ErrorEvento(e: Carga.Error, reintentar: () -> Unit) {
    Franja(
        if (e.noEncontrado) Icons.Outlined.EventBusy else Icons.Outlined.WifiOff,
        when {
            e.noEncontrado -> "Este evento ya no está disponible"
            e.sinRed -> "Sin conexión"
            else -> "No pudimos cargar el evento"
        },
        texto = if (e.noEncontrado) "Puede que ya haya pasado o que el organizador lo haya retirado." else e.mensaje,
    )
    if (!e.noEncontrado) {
        Spacer(Modifier.height(Medidas.l))
        BotonTonal("Reintentar", onClick = reintentar, modifier = Modifier.fillMaxWidth())
    }
}

/** El hueco de las filas mientras llegan: mismas medidas, para que nada brinque. */
@Composable
internal fun EsqueletoBoletos() {
    val p = LocalPaleta.current
    Column {
        repeat(3) { i ->
            if (i > 0) Divisor()
            Row(Modifier.fillMaxWidth().height(72.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medidas.s)) {
                    Box(Modifier.width(110.dp).height(16.dp).clip(CircleShape).background(p.superficie2))
                    Box(Modifier.width(160.dp).height(12.dp).clip(CircleShape).background(p.superficie2))
                }
                Box(Modifier.size(40.dp).clip(CircleShape).background(p.superficie2))
            }
        }
    }
}

/** Qué incluye el boleto, según la ficha del cliente. */
@Composable
private fun Beneficios(beneficios: List<String>) {
    val p = LocalPaleta.current
    Column(Modifier.padding(top = Medidas.xl)) {
        TituloSeccion("Qué incluye", Modifier.padding(bottom = Medidas.xs))
        beneficios.forEach {
            Row(Modifier.padding(vertical = Medidas.xs), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.Check, null, tint = p.texto, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(Medidas.s))
                Text(it, style = MaterialTheme.typography.bodyMedium, color = p.texto)
            }
        }
    }
}
