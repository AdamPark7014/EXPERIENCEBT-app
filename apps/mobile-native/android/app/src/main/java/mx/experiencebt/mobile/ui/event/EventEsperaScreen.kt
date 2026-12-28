package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.api.EventoExtraApi
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.platform.TituloSeccion
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDayShort
import mx.experiencebt.mobile.ui.util.formatInt
import java.util.UUID

private data class EnEspera(val id: String, val nombre: String, val boletos: Int, val estado: String, val desde: String)

private data class ListaEspera(val filas: List<EnEspera>, val porEstado: Map<String, Int>) {
    fun cuantos(estado: String) = porEstado[estado] ?: 0
    val total get() = porEstado.values.sum()
}

private const val LOTE = 50

/** Quien quiere entrar y no alcanzo boleto, en su orden, y el aviso por correo cuando se liberan lugares. */
@Composable
fun EventEsperaScreen(event: EventCard, padding: PaddingValues, puedeAvisar: Boolean) {
    val api = remember { ApiClient.service<EventoExtraApi>() }
    val scope = rememberCoroutineScope()
    var datos by remember(event.id) { mutableStateOf<ListaEspera?>(null) }
    var carga by remember(event.id) { mutableStateOf(LoadState()) }
    var hoja by rememberSaveable { mutableStateOf(false) }
    var lote by rememberSaveable { mutableStateOf("$LOTE") }
    // La misma llave mientras no se sepa si salio: un reintento no manda dos correos.
    var llave by rememberSaveable { mutableStateOf(UUID.randomUUID().toString()) }
    var enviando by remember { mutableStateOf(false) }
    var fallo by remember { mutableStateOf<String?>(null) }
    var hecho by rememberSaveable { mutableStateOf<String?>(null) }

    suspend fun pedir() {
        try {
            datos = withContext(Dispatchers.IO) {
                coroutineScope {
                    val filas = async { JsonMaps.toList(api.espera(event.id)) }
                    val cifras = async { JsonMaps.toMap(api.esperaCifras(event.id)) }
                    ListaEspera(
                        filas.await().map { f ->
                            EnEspera(
                                JsonMaps.str(f, "id"),
                                listOf(JsonMaps.str(f, "firstName"), JsonMaps.str(f, "lastName")).filter { it.isNotBlank() }.joinToString(" ").ifBlank { JsonMaps.str(f, "email") },
                                JsonMaps.int(f, "quantity") ?: 1, JsonMaps.str(f, "status"), JsonMaps.str(f, "createdAt"),
                            )
                        },
                        JsonMaps.list(cifras.await(), "byStatus").associate { JsonMaps.str(it, "status") to (JsonMaps.int(it, "_count") ?: 0) },
                    )
                }
            }
            carga = LoadState.Idle
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            carga = e.toLoadState()
        }
    }
    LaunchedEffect(event.id) { pedir() }
    val recargar: () -> Unit = {
        carga = LoadState(loading = datos == null, refreshing = datos != null)
        scope.launch { pedir() }
    }

    ConsoleStateHost(carga, datos != null, "la lista de espera", recargar, Modifier.padding(padding)) {
        val d = datos
        if (d != null) EbtScreen(isRefreshing = carga.refreshing, onRefresh = recargar) {
            LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(bottom = 32.dp)) {
                if (d.total == 0) {
                    item { EbtEmpty("Nadie en espera", "Cuando el evento se agote, la tienda ofrece apuntarse y aquí ves quién quiere entrar.", art = R.drawable.mod_reloj) }
                    return@LazyColumn
                }
                val esperan = d.cuantos("PENDING")
                item {
                    EbtCifraPrincipal(
                        label = "Esperan lugar", value = formatInt(esperan), modifier = Modifier.padding(EbtDimens.Gutter), oscura = puedeAvisar && esperan > 0,
                        datos = listOf("avisados" to formatInt(d.cuantos("NOTIFIED")), "ya compraron" to formatInt(d.cuantos("CONVERTED"))),
                    )
                }
                if (puedeAvisar && esperan > 0) item {
                    EbtPrimaryButton("Avisar que hay lugares", { hoja = true; fallo = null }, Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter))
                }
                hecho?.let { t -> item { ConsoleNote(t, Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall), EbtTone.Success) } }
                item { TituloSeccion("En su orden", Modifier.padding(top = 22.dp, bottom = 4.dp)) }
                items(d.filas, key = { it.id }) { f ->
                    EbtRow(
                        title = f.nombre, avatar = f.nombre,
                        subtitle = listOfNotNull(if (f.boletos == 1) "1 boleto" else "${f.boletos} boletos", formatDayShort(f.desde)?.let { "desde el $it" }).joinToString(", "),
                        trailing = {
                            when (f.estado) {
                                "NOTIFIED" -> EbtChip("Avisado", EbtTone.Info)
                                "CONVERTED" -> EbtChip("Compró", EbtTone.Success)
                                "EXPIRED", "CANCELLED" -> EbtChip("Salió", EbtTone.Neutral)
                                else -> EbtChip("Espera", EbtTone.Warning)
                            }
                        },
                    )
                }
                if (d.total > d.filas.size) item {
                    ConsoleNote("Se muestran los primeros ${formatInt(d.filas.size)} de ${formatInt(d.total)}.", Modifier.padding(EbtDimens.Gutter))
                }
            }
        }
    }

    if (hoja) {
        val esperan = datos?.cuantos("PENDING") ?: 0
        val cuantos = minOf(lote.toInt(), esperan)
        EbtHoja(
            titulo = "Avisar por correo", accion = if (cuantos == 1) "Avisar a 1 persona" else "Avisar a $cuantos personas",
            activa = cuantos > 0, cargando = enviando, onCerrar = { hoja = false },
            onAccion = {
                enviando = true
                fallo = null
                scope.launch {
                    try {
                        val r = withContext(Dispatchers.IO) { JsonMaps.toMap(api.avisarEspera(event.id, lote.toInt(), llave)) }
                        val n = JsonMaps.int(r, "notified") ?: 0
                        llave = UUID.randomUUID().toString()
                        hecho = if (n == 1) "Se avisó a 1 persona." else "Se avisó a ${formatInt(n)} personas."
                        hoja = false
                        pedir()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        fallo = e.toUserMessage()
                    } finally {
                        enviando = false
                    }
                }
            },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Text("Les llega un correo con el enlace para comprar. Va primero quien se apuntó antes.", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted)
                EbtSegmentos(listOf("10" to "10", "50" to "50", "200" to "200"), lote, { lote = it; llave = UUID.randomUUID().toString() }, enabled = !enviando)
                fallo?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger) }
            }
        }
    }
}
